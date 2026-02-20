import { query, pool } from './db.js';
import { cacheSet, cacheDel, cacheFlushPattern } from './cache.js';
import { EventEmitter } from 'events';
import sharp from 'sharp';

export const queueEvents = new EventEmitter();

const CONCURRENCY = parseInt(process.env.QUEUE_CONCURRENCY || '4');
let activeWorkers = 0;
let isRunning = false;

// In-memory queue for fast access
const inMemoryQueue = [];
let wsClients = new Set();

export function registerWSClient(ws) {
  wsClients.add(ws);
  ws.on('close', () => wsClients.delete(ws));
}

function broadcast(event, data) {
  const msg = JSON.stringify({ event, data, ts: Date.now() });
  for (const ws of wsClients) {
    try { ws.send(msg); } catch (e) {}
  }
}

export async function enqueueFrames(videoId, framesData) {
  // Batch insert frames into queue
  if (!framesData.length) return;

  const values = framesData.map((f, i) => 
    `($1, $${i * 2 + 2}, $${i * 2 + 3})`
  ).join(', ');

  const flat = [videoId];
  framesData.forEach(f => flat.push(f.frameNumber, f.priority || 0));

  await query(
    `INSERT INTO frame_queue (video_id, frame_number, priority)
     VALUES ${values}
     ON CONFLICT DO NOTHING`,
    flat
  );

  // Also push to in-memory for immediate processing
  framesData.forEach(f => {
    inMemoryQueue.push({ videoId, frameNumber: f.frameNumber, frameData: f.frameData, priority: f.priority || 0 });
  });
  inMemoryQueue.sort((a, b) => b.priority - a.priority);

  broadcast('queue_update', { added: framesData.length, videoId });
  processQueue();
}

async function processFrame(job) {
  const { videoId, frameNumber, frameData } = job;

  try {
    // Update queue status
    await query(
      `UPDATE frame_queue SET status='processing', attempts=attempts+1 WHERE video_id=$1 AND frame_number=$2`,
      [videoId, frameNumber]
    );

    // Generate thumbnail with sharp
    let thumbnailData = null;
    let width = 0, height = 0, fileSize = 0;

    if (frameData) {
      const imgBuffer = Buffer.isBuffer(frameData) ? frameData : Buffer.from(frameData, 'base64');
      const meta = await sharp(imgBuffer).metadata();
      width = meta.width || 0;
      height = meta.height || 0;
      fileSize = imgBuffer.length;

      // Create 200px wide thumbnail
      thumbnailData = await sharp(imgBuffer)
        .resize(200, null, { fit: 'inside' })
        .jpeg({ quality: 70 })
        .toBuffer();

      // Store frame in DB
      await query(
        `INSERT INTO video_frames 
         (video_id, frame_number, timestamp_ms, width, height, format, frame_data, thumbnail_data, file_size)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (video_id, frame_number) DO UPDATE SET
           frame_data = EXCLUDED.frame_data,
           thumbnail_data = EXCLUDED.thumbnail_data,
           updated_at = NOW()`,
        [videoId, frameNumber, frameNumber * 33, width, height, 'jpeg', imgBuffer, thumbnailData, fileSize]
      );
    }

    // Mark complete
    await query(
      `UPDATE frame_queue SET status='completed', processed_at=NOW() WHERE video_id=$1 AND frame_number=$2`,
      [videoId, frameNumber]
    );

    // Invalidate grid cache for this video
    await cacheFlushPattern(`frames:${videoId}:*`);

    broadcast('frame_processed', { videoId, frameNumber, width, height });
    queueEvents.emit('frame_processed', { videoId, frameNumber });

  } catch (err) {
    console.error(`Failed to process frame ${frameNumber}:`, err.message);
    await query(
      `UPDATE frame_queue SET status='failed', error_message=$3 WHERE video_id=$1 AND frame_number=$2`,
      [videoId, frameNumber, err.message]
    );
    broadcast('frame_failed', { videoId, frameNumber, error: err.message });
  }
}

async function processQueue() {
  if (!isRunning) return;
  
  while (activeWorkers < CONCURRENCY && inMemoryQueue.length > 0) {
    const job = inMemoryQueue.shift();
    activeWorkers++;
    
    processFrame(job).finally(() => {
      activeWorkers--;
      // Broadcast queue stats
      broadcast('queue_stats', getQueueStats());
      // Keep processing
      processQueue();
    });
  }

  // If memory queue is empty, check DB for pending jobs
  if (inMemoryQueue.length === 0 && activeWorkers < CONCURRENCY) {
    const pending = await query(
      `SELECT q.video_id, q.frame_number, f.frame_data
       FROM frame_queue q
       LEFT JOIN video_frames f ON f.video_id=q.video_id AND f.frame_number=q.frame_number
       WHERE q.status='pending' AND q.attempts < q.max_attempts
       ORDER BY q.priority DESC, q.created_at
       LIMIT $1`,
      [CONCURRENCY - activeWorkers]
    );

    for (const row of pending.rows) {
      inMemoryQueue.push({
        videoId: row.video_id,
        frameNumber: row.frame_number,
        frameData: row.frame_data,
      });
    }
    if (pending.rows.length > 0) processQueue();
  }
}

export function startQueue() {
  isRunning = true;
  console.log(`Queue started with concurrency: ${CONCURRENCY}`);
  processQueue();
}

export function stopQueue() {
  isRunning = false;
}

export function getQueueStats() {
  return {
    inMemory: inMemoryQueue.length,
    activeWorkers,
    concurrency: CONCURRENCY,
    isRunning,
  };
}

export async function getQueueStatsDB(videoId) {
  const result = await query(
    `SELECT status, COUNT(*) as count FROM frame_queue 
     WHERE video_id = $1 GROUP BY status`,
    [videoId]
  );
  const stats = {};
  result.rows.forEach(r => { stats[r.status] = parseInt(r.count); });
  return stats;
}

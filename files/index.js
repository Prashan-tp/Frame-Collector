import express from 'express';
import cors from 'cors';
import fileUpload from 'express-fileupload';
import { createServer } from 'http';
import { WebSocketServer } from 'ws';
import { v4 as uuidv4 } from 'uuid';
import dotenv from 'dotenv';
import { pool, query } from './db.js';
import { initRedis, cacheGet, cacheSet, cacheDel, getCacheStats } from './cache.js';
import { enqueueFrames, startQueue, getQueueStats, getQueueStatsDB, registerWSClient } from './queue.js';

dotenv.config();

const app = express();
const server = createServer(app);
const wss = new WebSocketServer({ server });

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(fileUpload({ limits: { fileSize: 500 * 1024 * 1024 } }));

// WebSocket connections
wss.on('connection', (ws) => {
  console.log('WebSocket client connected');
  registerWSClient(ws);
  ws.send(JSON.stringify({ event: 'connected', data: { queueStats: getQueueStats() } }));
});

// ─── VIDEO ROUTES ────────────────────────────────────────────────────────────

// Create a new video entry
app.post('/api/videos', async (req, res) => {
  try {
    const { filename, fps, totalFrames, durationMs, width, height } = req.body;
    const result = await query(
      `INSERT INTO videos (filename, fps, total_frames, duration_ms, width, height)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [filename, fps, totalFrames, durationMs, width, height]
    );
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// List all videos
app.get('/api/videos', async (req, res) => {
  try {
    const cacheKey = 'videos:list';
    const cached = await cacheGet(cacheKey);
    if (cached) return res.json({ ...cached, cached: true });

    const result = await query(
      `SELECT v.*, 
        (SELECT COUNT(*) FROM video_frames WHERE video_id=v.id) as frame_count,
        (SELECT COUNT(*) FROM frame_queue WHERE video_id=v.id AND status='pending') as pending_frames
       FROM videos v ORDER BY v.created_at DESC LIMIT 50`
    );
    const data = { videos: result.rows };
    await cacheSet(cacheKey, data, 10);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── FRAME UPLOAD ROUTES ─────────────────────────────────────────────────────

// Upload a single frame (base64)
app.post('/api/videos/:videoId/frames', async (req, res) => {
  try {
    const { videoId } = req.params;
    const { frameNumber, frameData, priority } = req.body;

    if (!frameData) return res.status(400).json({ error: 'frameData required' });

    await enqueueFrames(videoId, [{
      frameNumber: parseInt(frameNumber),
      frameData: Buffer.from(frameData, 'base64'),
      priority: priority || 0,
    }]);

    res.json({ queued: true, frameNumber, videoId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Upload multiple frames in batch
app.post('/api/videos/:videoId/frames/batch', async (req, res) => {
  try {
    const { videoId } = req.params;
    const { frames } = req.body; // [{ frameNumber, frameData (base64), priority }]

    if (!Array.isArray(frames) || frames.length === 0) {
      return res.status(400).json({ error: 'frames array required' });
    }

    const toQueue = frames.map(f => ({
      frameNumber: parseInt(f.frameNumber),
      frameData: Buffer.from(f.frameData, 'base64'),
      priority: f.priority || 0,
    }));

    await enqueueFrames(videoId, toQueue);
    res.json({ queued: frames.length, videoId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── GRID / PAGINATION ROUTES ─────────────────────────────────────────────────

// Cursor-based paginated grid of frames for a video
// cursor = last seen frame id (bigint)
app.get('/api/videos/:videoId/frames', async (req, res) => {
  try {
    const { videoId } = req.params;
    const { cursor, limit = 24, direction = 'next' } = req.query;
    const pageSize = Math.min(parseInt(limit), 100);

    const cacheKey = `frames:${videoId}:cursor:${cursor || 'start'}:${pageSize}:${direction}`;
    const cached = await cacheGet(cacheKey);
    if (cached) return res.json({ ...cached, cached: true });

    let rows;
    if (direction === 'prev' && cursor) {
      const result = await query(
        `SELECT id, video_id, frame_number, timestamp_ms, width, height, file_size, created_at
         FROM video_frames
         WHERE video_id=$1 AND id < $2
         ORDER BY id DESC LIMIT $3`,
        [videoId, cursor, pageSize]
      );
      rows = result.rows.reverse();
    } else if (cursor) {
      const result = await query(
        `SELECT id, video_id, frame_number, timestamp_ms, width, height, file_size, created_at
         FROM video_frames
         WHERE video_id=$1 AND id > $2
         ORDER BY id ASC LIMIT $3`,
        [videoId, cursor, pageSize]
      );
      rows = result.rows;
    } else {
      const result = await query(
        `SELECT id, video_id, frame_number, timestamp_ms, width, height, file_size, created_at
         FROM video_frames
         WHERE video_id=$1
         ORDER BY id ASC LIMIT $2`,
        [videoId, pageSize]
      );
      rows = result.rows;
    }

    // Check if there are more pages
    const nextCursor = rows.length === pageSize ? rows[rows.length - 1].id : null;
    const prevCursor = rows.length > 0 ? rows[0].id : null;

    const data = {
      frames: rows,
      nextCursor,
      prevCursor,
      hasMore: !!nextCursor,
      pageSize,
      count: rows.length,
    };

    await cacheSet(cacheKey, data, 30);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get thumbnail for a frame (cached)
app.get('/api/videos/:videoId/frames/:frameId/thumbnail', async (req, res) => {
  try {
    const { videoId, frameId } = req.params;
    const cacheKey = `thumb:${videoId}:${frameId}`;
    
    const cached = await cacheGet(cacheKey);
    if (cached) {
      const buf = Buffer.from(cached, 'base64');
      res.set('Content-Type', 'image/jpeg');
      res.set('Cache-Control', 'public, max-age=86400');
      return res.send(buf);
    }

    const result = await query(
      `SELECT thumbnail_data FROM video_frames WHERE id=$1 AND video_id=$2`,
      [frameId, videoId]
    );

    if (!result.rows[0]?.thumbnail_data) {
      return res.status(404).json({ error: 'Thumbnail not found' });
    }

    const thumbBuf = result.rows[0].thumbnail_data;
    await cacheSet(cacheKey, thumbBuf.toString('base64'), 3600);

    res.set('Content-Type', 'image/jpeg');
    res.set('Cache-Control', 'public, max-age=86400');
    res.send(thumbBuf);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get full frame image
app.get('/api/videos/:videoId/frames/:frameId/image', async (req, res) => {
  try {
    const { videoId, frameId } = req.params;
    const result = await query(
      `SELECT frame_data, format FROM video_frames WHERE id=$1 AND video_id=$2`,
      [frameId, videoId]
    );
    if (!result.rows[0]?.frame_data) {
      return res.status(404).json({ error: 'Frame not found' });
    }
    res.set('Content-Type', `image/${result.rows[0].format || 'jpeg'}`);
    res.set('Cache-Control', 'public, max-age=86400');
    res.send(result.rows[0].frame_data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── QUEUE STATUS ─────────────────────────────────────────────────────────────

app.get('/api/queue/stats', async (req, res) => {
  res.json({ ...getQueueStats(), cache: getCacheStats() });
});

app.get('/api/videos/:videoId/queue', async (req, res) => {
  try {
    const stats = await getQueueStatsDB(req.params.videoId);
    res.json(stats);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Health check
app.get('/health', (req, res) => res.json({ status: 'ok' }));

// ─── DEMO: Generate test frames ───────────────────────────────────────────────
app.post('/api/demo/generate', async (req, res) => {
  try {
    const { videoId, count = 50 } = req.body;

    // Create video entry if not exists
    await query(
      `INSERT INTO videos (id, filename, fps, total_frames, width, height)
       VALUES ($1, $2, 30, $3, 1280, 720)
       ON CONFLICT (id) DO NOTHING`,
      [videoId, `demo_video_${videoId.slice(0,8)}.mp4`, count]
    );

    // Generate synthetic frame data
    const sharp = (await import('sharp')).default;
    const frames = [];

    for (let i = 0; i < count; i++) {
      const hue = Math.floor((i / count) * 360);
      const r = Math.floor(128 + 127 * Math.sin(hue * Math.PI / 180));
      const g = Math.floor(128 + 127 * Math.sin((hue + 120) * Math.PI / 180));
      const b = Math.floor(128 + 127 * Math.sin((hue + 240) * Math.PI / 180));

      // Create a 100x56 colored image
      const pixels = Buffer.alloc(100 * 56 * 3);
      for (let p = 0; p < pixels.length; p += 3) {
        const t = p / pixels.length;
        pixels[p] = r;
        pixels[p + 1] = g;
        pixels[p + 2] = b;
      }
      const imgBuffer = await sharp(pixels, { raw: { width: 100, height: 56, channels: 3 } })
        .jpeg()
        .toBuffer();

      frames.push({
        frameNumber: i,
        frameData: imgBuffer,
        priority: count - i,
      });
    }

    await enqueueFrames(videoId, frames);
    res.json({ generated: count, videoId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── START ────────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 4000;

async function start() {
  await initRedis();
  startQueue();
  server.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
    console.log(`📡 WebSocket ready`);
  });
}

start().catch(console.error);

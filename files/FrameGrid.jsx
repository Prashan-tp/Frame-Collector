import React, { useState, useEffect, useCallback, useRef } from 'react';
import { fetchFrames, thumbnailUrl } from '../utils/api';
import { ChevronLeft, ChevronRight, RefreshCw, Loader } from 'lucide-react';

function FrameCard({ frame, videoId, onClick }) {
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);

  const ms = frame.timestamp_ms;
  const secs = Math.floor(ms / 1000);
  const mins = Math.floor(secs / 60);
  const ts = `${mins}:${String(secs % 60).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`;

  return (
    <div
      className="frame-card"
      onClick={() => onClick(frame)}
      style={{
        background: '#1a1d23',
        borderRadius: 8,
        overflow: 'hidden',
        cursor: 'pointer',
        border: '1px solid #2d3140',
        transition: 'transform 0.15s, border-color 0.15s',
      }}
      onMouseEnter={e => {
        e.currentTarget.style.transform = 'scale(1.03)';
        e.currentTarget.style.borderColor = '#5b6af0';
      }}
      onMouseLeave={e => {
        e.currentTarget.style.transform = 'scale(1)';
        e.currentTarget.style.borderColor = '#2d3140';
      }}
    >
      <div style={{ position: 'relative', paddingTop: '56.25%', background: '#111' }}>
        {!error ? (
          <img
            src={thumbnailUrl(videoId, frame.id)}
            alt={`Frame ${frame.frame_number}`}
            onLoad={() => setLoaded(true)}
            onError={() => setError(true)}
            style={{
              position: 'absolute', top: 0, left: 0,
              width: '100%', height: '100%',
              objectFit: 'cover',
              opacity: loaded ? 1 : 0,
              transition: 'opacity 0.3s',
            }}
          />
        ) : (
          <div style={{
            position: 'absolute', top: 0, left: 0,
            width: '100%', height: '100%',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: '#555', fontSize: 11,
          }}>No image</div>
        )}
        {!loaded && !error && (
          <div style={{
            position: 'absolute', top: 0, left: 0,
            width: '100%', height: '100%',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <Loader size={18} color="#5b6af0" style={{ animation: 'spin 1s linear infinite' }} />
          </div>
        )}
        <div style={{
          position: 'absolute', bottom: 4, right: 4,
          background: 'rgba(0,0,0,0.7)', borderRadius: 4,
          padding: '2px 6px', fontSize: 10, color: '#fff',
        }}>
          #{frame.frame_number}
        </div>
      </div>
      <div style={{ padding: '8px 10px' }}>
        <div style={{ color: '#8b92b5', fontSize: 11 }}>⏱ {ts}</div>
        {frame.width > 0 && (
          <div style={{ color: '#555', fontSize: 10, marginTop: 2 }}>
            {frame.width}×{frame.height} · {Math.round((frame.file_size || 0) / 1024)}KB
          </div>
        )}
      </div>
    </div>
  );
}

export default function FrameGrid({ videoId, liveUpdate, onFrameClick }) {
  const [frames, setFrames] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [prevCursor, setPrevCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [cached, setCached] = useState(false);
  const [limit] = useState(24);
  const [history, setHistory] = useState([]); // cursor history for back navigation

  const load = useCallback(async (cursor = null, direction = 'next', pushHistory = true) => {
    if (!videoId) return;
    setLoading(true);
    try {
      const data = await fetchFrames(videoId, { cursor, limit, direction });
      setFrames(data.frames || []);
      setNextCursor(data.nextCursor);
      setPrevCursor(data.prevCursor);
      setHasMore(data.hasMore);
      setCached(!!data.cached);

      if (pushHistory && cursor) {
        setHistory(h => [...h, cursor]);
      }
    } finally {
      setLoading(false);
    }
  }, [videoId, limit]);

  useEffect(() => {
    if (videoId) {
      setHistory([]);
      load(null, 'next', false);
    }
  }, [videoId, load]);

  // Live update on new frames
  useEffect(() => {
    if (!liveUpdate || !videoId) return;
    const timer = setInterval(() => {
      // Silently refresh first page
      load(null, 'next', false);
    }, 5000);
    return () => clearInterval(timer);
  }, [liveUpdate, videoId, load]);

  const goNext = () => {
    if (nextCursor) load(nextCursor, 'next', true);
  };

  const goPrev = () => {
    const prev = history[history.length - 2] || null;
    setHistory(h => h.slice(0, -1));
    load(prev, 'next', false);
  };

  const isFirstPage = history.length === 0;

  return (
    <div>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ color: '#c5cae0', fontWeight: 600 }}>
            {frames.length} frames
          </span>
          {cached && (
            <span style={{
              background: '#1e3a2f', color: '#4ade80', fontSize: 11,
              padding: '2px 8px', borderRadius: 20,
            }}>
              ⚡ Cached
            </span>
          )}
        </div>
        <button
          onClick={() => load(null, 'next', false)}
          style={{
            background: 'transparent', border: '1px solid #2d3140',
            borderRadius: 6, padding: '5px 10px', color: '#8b92b5',
            cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, fontSize: 13,
          }}
        >
          <RefreshCw size={13} style={loading ? { animation: 'spin 1s linear infinite' } : {}} />
          Refresh
        </button>
      </div>

      {/* Grid */}
      {frames.length === 0 && !loading ? (
        <div style={{
          textAlign: 'center', padding: '60px 20px', color: '#555',
          border: '1px dashed #2d3140', borderRadius: 10,
        }}>
          <div style={{ fontSize: 40, marginBottom: 10 }}>🎞️</div>
          <div>No frames yet. Upload a video or generate a demo.</div>
        </div>
      ) : (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
          gap: 12,
        }}>
          {frames.map(frame => (
            <FrameCard
              key={frame.id}
              frame={frame}
              videoId={videoId}
              onClick={onFrameClick}
            />
          ))}
        </div>
      )}

      {/* Pagination */}
      <div style={{
        display: 'flex', justifyContent: 'center', alignItems: 'center',
        gap: 12, marginTop: 20,
      }}>
        <button
          onClick={goPrev}
          disabled={isFirstPage || loading}
          style={{
            background: isFirstPage ? '#1a1d23' : '#252836',
            border: '1px solid #2d3140',
            borderRadius: 8, padding: '8px 18px', color: isFirstPage ? '#444' : '#c5cae0',
            cursor: isFirstPage ? 'default' : 'pointer',
            display: 'flex', alignItems: 'center', gap: 6, fontWeight: 500,
          }}
        >
          <ChevronLeft size={16} /> Prev
        </button>

        <span style={{ color: '#555', fontSize: 13 }}>
          {loading ? (
            <Loader size={14} style={{ animation: 'spin 1s linear infinite' }} />
          ) : (
            `Page ${history.length + 1}`
          )}
        </span>

        <button
          onClick={goNext}
          disabled={!hasMore || loading}
          style={{
            background: !hasMore ? '#1a1d23' : '#252836',
            border: '1px solid #2d3140',
            borderRadius: 8, padding: '8px 18px', color: !hasMore ? '#444' : '#c5cae0',
            cursor: !hasMore ? 'default' : 'pointer',
            display: 'flex', alignItems: 'center', gap: 6, fontWeight: 500,
          }}
        >
          Next <ChevronRight size={16} />
        </button>
      </div>

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}

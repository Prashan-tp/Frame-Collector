import React, { useState, useEffect } from 'react';
import { Film, Wifi, WifiOff, ChevronDown } from 'lucide-react';
import { useWebSocket } from './hooks/useWebSocket';
import FrameGrid from './components/FrameGrid';
import QueueMonitor from './components/QueueMonitor';
import VideoUploader from './components/VideoUploader';
import { fetchVideos } from './utils/api';

const WS_URL = `ws://${window.location.host}`;

export default function App() {
  const { connected, on } = useWebSocket(WS_URL);
  const [videos, setVideos] = useState([]);
  const [selectedVideo, setSelectedVideo] = useState(null);
  const [selectedFrame, setSelectedFrame] = useState(null);
  const [liveUpdate, setLiveUpdate] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [frameKey, setFrameKey] = useState(0);

  const loadVideos = async () => {
    try {
      const data = await fetchVideos();
      setVideos(data.videos || []);
    } catch (e) {}
  };

  useEffect(() => {
    loadVideos();
    const t = setInterval(loadVideos, 10000);
    return () => clearInterval(t);
  }, []);

  // Refresh grid when new frames arrive for selected video
  useEffect(() => {
    if (!on || !selectedVideo) return;
    const off = on('frame_processed', (data) => {
      if (data.videoId === selectedVideo.id) {
        if (liveUpdate) setFrameKey(k => k + 1);
      }
    });
    return off;
  }, [on, selectedVideo, liveUpdate]);

  const handleVideoCreated = (videoId, filename) => {
    loadVideos();
    setSelectedVideo({ id: videoId, filename });
    setFrameKey(k => k + 1);
  };

  const handleVideoSelect = (video) => {
    setSelectedVideo(video);
    setFrameKey(k => k + 1);
  };

  return (
    <div style={{
      minHeight: '100vh',
      background: '#0e1018',
      color: '#c5cae0',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      display: 'flex',
      flexDirection: 'column',
    }}>
      {/* Top Bar */}
      <header style={{
        background: '#13151c',
        borderBottom: '1px solid #1e2130',
        padding: '0 24px',
        height: 56,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexShrink: 0,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Film size={22} color="#5b6af0" />
          <span style={{ fontSize: 17, fontWeight: 700, letterSpacing: -0.3 }}>
            VideoFrame<span style={{ color: '#5b6af0' }}>DB</span>
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 13 }}>
            <span style={{ color: '#555' }}>Live updates</span>
            <div
              onClick={() => setLiveUpdate(v => !v)}
              style={{
                width: 36, height: 20, borderRadius: 10,
                background: liveUpdate ? '#5b6af0' : '#2d3140',
                position: 'relative', cursor: 'pointer', transition: 'background 0.2s',
              }}
            >
              <div style={{
                position: 'absolute', top: 2, left: liveUpdate ? 18 : 2,
                width: 16, height: 16, borderRadius: '50%',
                background: '#fff', transition: 'left 0.2s',
              }} />
            </div>
          </label>

          <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
            {connected
              ? <><Wifi size={14} color="#4ade80" /> <span style={{ color: '#4ade80' }}>Live</span></>
              : <><WifiOff size={14} color="#f87171" /> <span style={{ color: '#f87171' }}>Offline</span></>
            }
          </div>
        </div>
      </header>

      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        {/* Sidebar */}
        <aside style={{
          width: sidebarOpen ? 280 : 0,
          background: '#13151c',
          borderRight: '1px solid #1e2130',
          overflow: 'hidden',
          transition: 'width 0.25s',
          display: 'flex',
          flexDirection: 'column',
          flexShrink: 0,
        }}>
          <div style={{ padding: '16px', overflowY: 'auto', flex: 1 }}>
            {/* Upload Section */}
            <div style={{ marginBottom: 20 }}>
              <div style={{ color: '#555', fontSize: 11, fontWeight: 600, letterSpacing: 1, marginBottom: 10 }}>
                ADD VIDEO
              </div>
              <VideoUploader onVideoCreated={handleVideoCreated} />
            </div>

            {/* Video List */}
            <div>
              <div style={{ color: '#555', fontSize: 11, fontWeight: 600, letterSpacing: 1, marginBottom: 10 }}>
                VIDEOS ({videos.length})
              </div>
              {videos.map(v => (
                <div
                  key={v.id}
                  onClick={() => handleVideoSelect(v)}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 7,
                    cursor: 'pointer',
                    marginBottom: 4,
                    background: selectedVideo?.id === v.id ? '#1e2130' : 'transparent',
                    border: `1px solid ${selectedVideo?.id === v.id ? '#5b6af0' : 'transparent'}`,
                    transition: 'all 0.15s',
                  }}
                  onMouseEnter={e => {
                    if (selectedVideo?.id !== v.id) e.currentTarget.style.background = '#1a1d23';
                  }}
                  onMouseLeave={e => {
                    if (selectedVideo?.id !== v.id) e.currentTarget.style.background = 'transparent';
                  }}
                >
                  <div style={{ fontSize: 13, fontWeight: 500, marginBottom: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {v.filename}
                  </div>
                  <div style={{ display: 'flex', gap: 8, fontSize: 11, color: '#555' }}>
                    <span style={{ color: '#4ade80' }}>🎞 {v.frame_count || 0}</span>
                    {v.pending_frames > 0 && <span style={{ color: '#f0a050' }}>⏳ {v.pending_frames}</span>}
                  </div>
                </div>
              ))}
              {videos.length === 0 && (
                <div style={{ color: '#3a3f55', fontSize: 12, padding: '10px 0' }}>
                  No videos yet
                </div>
              )}
            </div>
          </div>

          {/* Queue Monitor */}
          <div style={{ padding: '0 16px 16px', borderTop: '1px solid #1e2130', paddingTop: 16 }}>
            <QueueMonitor videoId={selectedVideo?.id} on={on} />
          </div>
        </aside>

        {/* Main Content */}
        <main style={{ flex: 1, overflow: 'auto', padding: 24 }}>
          {/* Toggle sidebar */}
          <button
            onClick={() => setSidebarOpen(v => !v)}
            style={{
              position: 'fixed', left: sidebarOpen ? 264 : 8, top: '50%',
              transform: 'translateY(-50%)',
              background: '#1e2130', border: '1px solid #2d3140',
              borderRadius: '50%', width: 24, height: 24,
              color: '#555', cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              transition: 'left 0.25s', zIndex: 10,
            }}
          >
            <ChevronDown size={13} style={{ transform: `rotate(${sidebarOpen ? 90 : -90}deg)` }} />
          </button>

          {selectedVideo ? (
            <>
              {/* Video header */}
              <div style={{ marginBottom: 20 }}>
                <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0, marginBottom: 4 }}>
                  {selectedVideo.filename}
                </h1>
                <div style={{ color: '#555', fontSize: 12 }}>
                  ID: {selectedVideo.id}
                </div>
              </div>

              <FrameGrid
                key={frameKey}
                videoId={selectedVideo.id}
                liveUpdate={liveUpdate}
                onFrameClick={setSelectedFrame}
              />
            </>
          ) : (
            <div style={{
              display: 'flex', flexDirection: 'column', alignItems: 'center',
              justifyContent: 'center', height: '60vh', gap: 16,
            }}>
              <Film size={60} color="#2d3140" />
              <div style={{ color: '#3a3f55', fontSize: 18, fontWeight: 600 }}>
                Select or upload a video to get started
              </div>
              <div style={{ color: '#2a2f45', fontSize: 14 }}>
                Upload a video file or generate demo frames from the sidebar
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Frame Modal */}
      {selectedFrame && (
        <div
          onClick={() => setSelectedFrame(null)}
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 100,
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              background: '#13151c', borderRadius: 12, overflow: 'hidden',
              maxWidth: '90vw', maxHeight: '90vh',
              border: '1px solid #2d3140',
            }}
          >
            <img
              src={`/api/videos/${selectedVideo?.id}/frames/${selectedFrame.id}/image`}
              alt={`Frame ${selectedFrame.frame_number}`}
              style={{ maxWidth: '80vw', maxHeight: '75vh', display: 'block' }}
              onError={e => { e.target.src = `/api/videos/${selectedVideo?.id}/frames/${selectedFrame.id}/thumbnail`; }}
            />
            <div style={{ padding: '12px 16px', display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: '#8b92b5', fontSize: 13 }}>
                Frame #{selectedFrame.frame_number} · {selectedFrame.width}×{selectedFrame.height}
              </span>
              <button
                onClick={() => setSelectedFrame(null)}
                style={{ background: 'none', border: 'none', color: '#555', cursor: 'pointer', fontSize: 13 }}
              >
                ✕ Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

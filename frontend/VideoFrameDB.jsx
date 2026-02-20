import { useState, useEffect, useCallback, useRef } from "react";

// ── Simulated API (swap these out for real fetch calls) ──────────────────────
const API = {
  async getVideos() {
    return MOCK_VIDEOS;
  },
  async getFrames(videoId, { cursor, limit = 24 } = {}) {
    await delay(400);
    const all = MOCK_FRAMES[videoId] || [];
    const startIdx = cursor ? all.findIndex((f) => f.id === cursor) + 1 : 0;
    const page = all.slice(startIdx, startIdx + limit);
    return {
      frames: page,
      nextCursor: page.length === limit ? page[page.length - 1].id : null,
      hasMore: page.length === limit,
      count: page.length,
      cached: Math.random() > 0.5,
    };
  },
  async generateDemo(videoId, count = 60) {
    await delay(1200);
    return { generated: count, videoId };
  },
  thumbnailUrl: (videoId, frameId) => `https://picsum.photos/seed/${frameId}/320/180`,
};

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

// ── Mock Data ────────────────────────────────────────────────────────────────
const MOCK_VIDEOS = [
  { id: "v1", filename: "cityscape_timelapse.mp4", frame_count: 143, pending_frames: 12, fps: 30, width: 1920, height: 1080 },
  { id: "v2", filename: "ocean_drone_4k.mp4", frame_count: 87, pending_frames: 0, fps: 24, width: 3840, height: 2160 },
  { id: "v3", filename: "abstract_motion.mov", frame_count: 210, pending_frames: 34, fps: 60, width: 1280, height: 720 },
];

const MOCK_FRAMES = {
  v1: Array.from({ length: 143 }, (_, i) => ({
    id: `f1-${i}`,
    frame_number: i,
    timestamp_ms: i * 33,
    width: 1920,
    height: 1080,
    file_size: 48000 + Math.floor(Math.random() * 20000),
  })),
  v2: Array.from({ length: 87 }, (_, i) => ({
    id: `f2-${i}`,
    frame_number: i,
    timestamp_ms: i * 41,
    width: 3840,
    height: 2160,
    file_size: 120000 + Math.floor(Math.random() * 40000),
  })),
  v3: Array.from({ length: 210 }, (_, i) => ({
    id: `f3-${i}`,
    frame_number: i,
    timestamp_ms: i * 16,
    width: 1280,
    height: 720,
    file_size: 32000 + Math.floor(Math.random() * 12000),
  })),
};

// ── Icons ─────────────────────────────────────────────────────────────────────
const Icon = ({ d, size = 16, stroke = "currentColor", fill = "none" }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={stroke} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);
const Icons = {
  Film: () => <Icon d="M2 8h20M2 16h20M7 2v20M17 2v20M3 2h18a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z" />,
  ChevLeft: () => <Icon d="M15 18l-6-6 6-6" />,
  ChevRight: () => <Icon d="M9 18l6-6-6-6" />,
  Zap: () => <Icon d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" fill="currentColor" stroke="none" />,
  Wifi: () => <Icon d="M5 12.55a11 11 0 0 1 14.08 0M1.42 9a16 16 0 0 1 21.16 0M8.53 16.11a6 6 0 0 1 6.95 0M12 20h.01" />,
  WifiOff: () => <Icon d="M1 1l22 22M16.72 11.06A10.94 10.94 0 0 1 19 12.55M5 12.55a10.94 10.94 0 0 1 5.17-2.39M10.71 5.05A16 16 0 0 1 22.56 9M1.42 9a15.91 15.91 0 0 1 4.7-2.88M8.53 16.11a6 6 0 0 1 6.95 0M12 20h.01" />,
  Refresh: () => <Icon d="M23 4v6h-6M1 20v-6h6M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />,
  Upload: () => <Icon d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12" />,
  Play: () => <Icon d="M5 3l14 9-14 9V3z" fill="currentColor" stroke="none" />,
  X: () => <Icon d="M18 6L6 18M6 6l12 12" />,
  Grid: () => <Icon d="M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z" />,
  Clock: () => <Icon d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM12 6v6l4 2" />,
  Check: () => <Icon d="M20 6L9 17l-5-5" stroke="#4ade80" />,
  Cpu: () => <Icon d="M9 3H5a2 2 0 0 0-2 2v4m6-6h10a2 2 0 0 1 2 2v4M9 3v18m0 0h10a2 2 0 0 0 2-2V9M9 21H5a2 2 0 0 1-2-2V9m0 0h18" />,
};

// ── Helpers ───────────────────────────────────────────────────────────────────
function fmtTime(ms) {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}
function fmtSize(bytes) {
  if (bytes > 1e6) return `${(bytes / 1e6).toFixed(1)}MB`;
  return `${Math.round(bytes / 1024)}KB`;
}

// ── Styles (CSS-in-JS via style tags) ─────────────────────────────────────────
const css = `
  @import url('https://fonts.googleapis.com/css2?family=Syne:wght@400;600;700;800&family=DM+Mono:wght@300;400;500&display=swap');

  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  :root {
    --bg:        #090b10;
    --bg1:       #0d1018;
    --bg2:       #111520;
    --bg3:       #161b28;
    --border:    rgba(255,255,255,0.07);
    --border-hi: rgba(255,255,255,0.14);
    --accent:    #e8ff47;
    --accent2:   #ff6b35;
    --text:      #dce3f5;
    --muted:     #5a6280;
    --dim:       #2d3450;
    --success:   #4ade80;
    --warn:      #fbbf24;
    --danger:    #f87171;
    --font-head: 'Syne', sans-serif;
    --font-mono: 'DM Mono', monospace;
  }

  body { background: var(--bg); color: var(--text); font-family: var(--font-head); }

  ::-webkit-scrollbar { width: 4px; }
  ::-webkit-scrollbar-track { background: transparent; }
  ::-webkit-scrollbar-thumb { background: var(--dim); border-radius: 2px; }

  .app {
    display: flex;
    flex-direction: column;
    height: 100vh;
    overflow: hidden;
  }

  /* HEADER */
  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 28px;
    height: 58px;
    background: var(--bg1);
    border-bottom: 1px solid var(--border);
    flex-shrink: 0;
    position: relative;
    z-index: 10;
  }
  .header-logo {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 18px;
    font-weight: 800;
    letter-spacing: -0.5px;
  }
  .logo-mark {
    width: 32px; height: 32px;
    background: var(--accent);
    border-radius: 6px;
    display: flex; align-items: center; justify-content: center;
    color: var(--bg);
    font-size: 14px;
  }
  .logo-text { color: var(--text); }
  .logo-sub { color: var(--muted); font-weight: 600; }

  .header-right {
    display: flex;
    align-items: center;
    gap: 16px;
  }

  .ws-badge {
    display: flex;
    align-items: center;
    gap: 6px;
    font-family: var(--font-mono);
    font-size: 11px;
    padding: 4px 10px;
    border-radius: 20px;
    border: 1px solid;
  }
  .ws-badge.on  { color: var(--success); border-color: rgba(74,222,128,0.2); background: rgba(74,222,128,0.06); }
  .ws-badge.off { color: var(--danger);  border-color: rgba(248,113,113,0.2); background: rgba(248,113,113,0.06); }

  .dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
  .dot.pulse { animation: pulse 2s infinite; }
  @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.3} }

  /* LAYOUT */
  .layout {
    display: flex;
    flex: 1;
    overflow: hidden;
  }

  /* SIDEBAR */
  .sidebar {
    width: 288px;
    flex-shrink: 0;
    background: var(--bg1);
    border-right: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    transition: width 0.3s cubic-bezier(0.4,0,0.2,1);
  }
  .sidebar.collapsed { width: 0; }

  .sidebar-inner {
    display: flex;
    flex-direction: column;
    height: 100%;
    width: 288px;
    overflow: hidden;
  }

  .sidebar-section {
    padding: 20px;
    border-bottom: 1px solid var(--border);
  }
  .section-label {
    font-family: var(--font-mono);
    font-size: 10px;
    letter-spacing: 2px;
    color: var(--muted);
    margin-bottom: 14px;
    text-transform: uppercase;
  }

  /* Upload Zone */
  .upload-zone {
    border: 1px dashed var(--dim);
    border-radius: 8px;
    padding: 24px 16px;
    text-align: center;
    cursor: pointer;
    transition: all 0.2s;
    background: transparent;
  }
  .upload-zone:hover, .upload-zone.drag { border-color: var(--accent); background: rgba(232,255,71,0.04); }
  .upload-zone-icon { color: var(--dim); margin: 0 auto 8px; display: block; }
  .upload-zone:hover .upload-zone-icon { color: var(--accent); }
  .upload-title { font-size: 13px; font-weight: 600; color: var(--text); margin-bottom: 3px; }
  .upload-sub   { font-size: 11px; color: var(--muted); }

  .btn-demo {
    width: 100%;
    margin-top: 10px;
    padding: 9px 14px;
    background: var(--accent);
    color: var(--bg);
    border: none;
    border-radius: 7px;
    font-family: var(--font-head);
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
    display: flex; align-items: center; justify-content: center; gap: 7px;
    transition: opacity 0.15s, transform 0.1s;
  }
  .btn-demo:hover { opacity: 0.9; transform: translateY(-1px); }
  .btn-demo:active { transform: translateY(0); }
  .btn-demo:disabled { opacity: 0.4; cursor: default; transform: none; }

  /* Video list */
  .video-list { overflow-y: auto; flex: 1; padding: 12px; }
  .video-item {
    padding: 11px 12px;
    border-radius: 8px;
    cursor: pointer;
    margin-bottom: 2px;
    border: 1px solid transparent;
    transition: all 0.15s;
    position: relative;
  }
  .video-item:hover { background: var(--bg2); border-color: var(--border); }
  .video-item.active { background: var(--bg3); border-color: var(--accent); }
  .video-item.active::before {
    content: '';
    position: absolute;
    left: 0; top: 4px; bottom: 4px;
    width: 3px;
    background: var(--accent);
    border-radius: 0 2px 2px 0;
  }
  .video-name {
    font-size: 13px;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    margin-bottom: 5px;
  }
  .video-meta {
    display: flex;
    gap: 8px;
    font-family: var(--font-mono);
    font-size: 10px;
    color: var(--muted);
  }
  .tag {
    display: inline-flex; align-items: center; gap: 3px;
    padding: 1px 6px;
    border-radius: 3px;
    font-family: var(--font-mono);
    font-size: 10px;
    font-weight: 500;
  }
  .tag.green  { background: rgba(74,222,128,0.1);  color: var(--success); }
  .tag.yellow { background: rgba(251,191,36,0.1);  color: var(--warn); }
  .tag.red    { background: rgba(248,113,113,0.1); color: var(--danger); }
  .tag.blue   { background: rgba(100,160,255,0.1); color: #64a0ff; }

  /* Queue monitor */
  .queue-panel {
    padding: 16px 20px;
    border-top: 1px solid var(--border);
    background: var(--bg);
    flex-shrink: 0;
  }
  .queue-stats {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
    margin-bottom: 12px;
  }
  .q-stat {
    background: var(--bg2);
    border-radius: 6px;
    padding: 8px 10px;
  }
  .q-stat-val { font-size: 18px; font-weight: 800; line-height: 1; margin-bottom: 2px; }
  .q-stat-lbl { font-family: var(--font-mono); font-size: 9px; letter-spacing: 1px; color: var(--muted); text-transform: uppercase; }

  .progress-bar-wrap { margin-bottom: 10px; }
  .progress-bar-labels {
    display: flex; justify-content: space-between;
    font-family: var(--font-mono); font-size: 10px; color: var(--muted); margin-bottom: 4px;
  }
  .progress-track {
    height: 4px; background: var(--bg3); border-radius: 2px; overflow: hidden;
  }
  .progress-fill {
    height: 100%;
    background: linear-gradient(90deg, var(--accent), var(--accent2));
    border-radius: 2px;
    transition: width 0.6s ease;
  }

  .event-log {
    max-height: 100px;
    overflow-y: auto;
  }
  .event-item {
    display: flex; gap: 6px; align-items: baseline;
    font-family: var(--font-mono); font-size: 10px;
    padding: 3px 0;
    border-bottom: 1px solid rgba(255,255,255,0.03);
    color: var(--muted);
  }
  .event-dot { width: 5px; height: 5px; border-radius: 50%; background: currentColor; flex-shrink: 0; margin-top: 4px; }
  .event-item.ok  { color: #4ade80; }
  .event-item.err { color: #f87171; }
  .event-item.inf { color: #64a0ff; }
  .event-msg { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); }
  .event-time { color: var(--dim); flex-shrink: 0; }

  /* MAIN */
  .main {
    flex: 1;
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }

  .main-header {
    padding: 20px 28px 0;
    flex-shrink: 0;
  }
  .video-title {
    font-size: 22px;
    font-weight: 800;
    letter-spacing: -0.5px;
    margin-bottom: 6px;
  }
  .video-id {
    font-family: var(--font-mono);
    font-size: 11px;
    color: var(--muted);
    margin-bottom: 16px;
  }
  .main-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 28px 14px;
    border-bottom: 1px solid var(--border);
    flex-shrink: 0;
    gap: 12px;
    flex-wrap: wrap;
  }
  .toolbar-left  { display: flex; align-items: center; gap: 10px; }
  .toolbar-right { display: flex; align-items: center; gap: 8px; }

  .cache-badge {
    display: flex; align-items: center; gap: 5px;
    padding: 4px 10px; border-radius: 20px;
    font-family: var(--font-mono); font-size: 10px;
    background: rgba(232,255,71,0.08); color: var(--accent);
    border: 1px solid rgba(232,255,71,0.2);
    animation: fadeIn 0.3s ease;
  }
  @keyframes fadeIn { from { opacity: 0; transform: scale(0.95); } to { opacity: 1; transform: scale(1); } }

  .btn-ghost {
    display: flex; align-items: center; gap: 6px;
    padding: 6px 12px;
    background: transparent;
    border: 1px solid var(--border);
    border-radius: 6px;
    color: var(--muted);
    font-family: var(--font-head);
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.15s;
  }
  .btn-ghost:hover { border-color: var(--border-hi); color: var(--text); }

  /* GRID */
  .grid-container {
    flex: 1;
    overflow-y: auto;
    padding: 20px 28px;
  }

  .frames-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
    gap: 14px;
  }

  .frame-card {
    background: var(--bg2);
    border: 1px solid var(--border);
    border-radius: 10px;
    overflow: hidden;
    cursor: pointer;
    transition: transform 0.18s cubic-bezier(0.4,0,0.2,1), border-color 0.15s, box-shadow 0.2s;
  }
  .frame-card:hover {
    transform: translateY(-3px) scale(1.01);
    border-color: rgba(232,255,71,0.3);
    box-shadow: 0 12px 40px rgba(0,0,0,0.5), 0 0 0 1px rgba(232,255,71,0.1);
  }

  .frame-thumb {
    position: relative;
    padding-top: 56.25%;
    background: var(--bg3);
    overflow: hidden;
  }
  .frame-thumb img {
    position: absolute; inset: 0;
    width: 100%; height: 100%;
    object-fit: cover;
    transition: opacity 0.3s, transform 0.4s;
  }
  .frame-card:hover .frame-thumb img { transform: scale(1.04); }
  .frame-thumb img.loading { opacity: 0; }
  .frame-thumb img.loaded  { opacity: 1; }

  .frame-num-badge {
    position: absolute; bottom: 6px; right: 8px;
    background: rgba(0,0,0,0.75);
    backdrop-filter: blur(4px);
    border-radius: 4px;
    padding: 2px 7px;
    font-family: var(--font-mono);
    font-size: 10px;
    color: var(--accent);
    font-weight: 500;
  }

  .play-overlay {
    position: absolute; inset: 0;
    display: flex; align-items: center; justify-content: center;
    background: rgba(0,0,0,0);
    transition: background 0.2s;
  }
  .frame-card:hover .play-overlay { background: rgba(0,0,0,0.3); }
  .play-icon {
    width: 36px; height: 36px;
    background: rgba(232,255,71,0.9);
    border-radius: 50%;
    display: flex; align-items: center; justify-content: center;
    color: var(--bg);
    transform: scale(0);
    transition: transform 0.2s cubic-bezier(0.4,0,0.2,1);
  }
  .frame-card:hover .play-icon { transform: scale(1); }

  .frame-info {
    padding: 10px 12px;
  }
  .frame-ts {
    font-family: var(--font-mono);
    font-size: 11px;
    color: var(--text);
    margin-bottom: 3px;
  }
  .frame-dims {
    font-family: var(--font-mono);
    font-size: 10px;
    color: var(--muted);
  }

  /* Skeleton */
  .skeleton {
    background: linear-gradient(90deg, var(--bg2) 25%, var(--bg3) 50%, var(--bg2) 75%);
    background-size: 200% 100%;
    animation: shimmer 1.4s infinite;
    border-radius: 10px;
  }
  @keyframes shimmer { to { background-position: -200% 0; } }
  .skeleton-card { aspect-ratio: 16/10; }

  /* Pagination */
  .pagination {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    padding: 20px;
    flex-shrink: 0;
    border-top: 1px solid var(--border);
  }
  .btn-page {
    display: flex; align-items: center; gap: 6px;
    padding: 8px 20px;
    background: var(--bg2);
    border: 1px solid var(--border);
    border-radius: 8px;
    color: var(--text);
    font-family: var(--font-head);
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
    transition: all 0.15s;
  }
  .btn-page:hover:not(:disabled) {
    background: var(--bg3);
    border-color: var(--accent);
    color: var(--accent);
  }
  .btn-page:disabled { opacity: 0.3; cursor: default; }
  .page-info {
    font-family: var(--font-mono);
    font-size: 12px;
    color: var(--muted);
    padding: 0 8px;
  }

  /* Empty state */
  .empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    height: 100%;
    gap: 14px;
    text-align: center;
    padding: 40px;
  }
  .empty-icon {
    width: 72px; height: 72px;
    border: 1px dashed var(--dim);
    border-radius: 16px;
    display: flex; align-items: center; justify-content: center;
    color: var(--dim);
    margin-bottom: 6px;
  }
  .empty-title { font-size: 20px; font-weight: 800; color: var(--text); }
  .empty-sub   { font-size: 14px; color: var(--muted); max-width: 300px; line-height: 1.5; }

  /* Modal */
  .modal-overlay {
    position: fixed; inset: 0;
    background: rgba(0,0,0,0.88);
    display: flex; align-items: center; justify-content: center;
    z-index: 100;
    animation: fadeIn 0.2s ease;
    backdrop-filter: blur(6px);
  }
  .modal {
    background: var(--bg1);
    border: 1px solid var(--border-hi);
    border-radius: 14px;
    overflow: hidden;
    max-width: 90vw;
    max-height: 90vh;
    animation: slideUp 0.25s cubic-bezier(0.4,0,0.2,1);
  }
  @keyframes slideUp { from { transform: translateY(20px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
  .modal img {
    display: block;
    max-width: 80vw;
    max-height: 75vh;
    width: auto;
  }
  .modal-footer {
    display: flex; align-items: center; justify-content: space-between;
    padding: 12px 18px;
    border-top: 1px solid var(--border);
  }
  .modal-meta { font-family: var(--font-mono); font-size: 12px; color: var(--muted); }
  .btn-close {
    padding: 6px 14px;
    background: transparent;
    border: 1px solid var(--border);
    border-radius: 6px;
    color: var(--muted);
    font-family: var(--font-head); font-size: 12px; font-weight: 600;
    cursor: pointer;
    display: flex; align-items: center; gap: 5px;
    transition: all 0.15s;
  }
  .btn-close:hover { border-color: var(--danger); color: var(--danger); }

  /* Spinner */
  .spin { animation: spin 0.8s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }

  /* Sidebar toggle */
  .sidebar-toggle {
    position: absolute;
    left: 0; top: 50%;
    transform: translateY(-50%);
    background: var(--bg2);
    border: 1px solid var(--border);
    border-left: none;
    border-radius: 0 6px 6px 0;
    width: 16px; height: 40px;
    cursor: pointer;
    color: var(--muted);
    display: flex; align-items: center; justify-content: center;
    transition: color 0.15s;
    z-index: 5;
  }
  .sidebar-toggle:hover { color: var(--accent); }

  /* Progress toast */
  .toast {
    position: fixed; bottom: 20px; right: 20px;
    background: var(--bg2);
    border: 1px solid var(--border-hi);
    border-radius: 10px;
    padding: 12px 16px;
    font-family: var(--font-mono);
    font-size: 12px;
    color: var(--text);
    z-index: 50;
    max-width: 280px;
    animation: slideUp 0.3s ease;
    box-shadow: 0 20px 60px rgba(0,0,0,0.5);
  }
  .toast-title { font-weight: 500; margin-bottom: 4px; color: var(--accent); }
`;

// ── Components ─────────────────────────────────────────────────────────────────

function FrameCard({ frame, videoId, onClick }) {
  const [imgState, setImgState] = useState("loading");
  const src = API.thumbnailUrl(videoId, frame.id);

  return (
    <div className="frame-card" onClick={() => onClick(frame)}>
      <div className="frame-thumb">
        <img
          src={src}
          alt={`Frame ${frame.frame_number}`}
          className={imgState}
          onLoad={() => setImgState("loaded")}
          onError={() => setImgState("error")}
        />
        <div className="play-overlay">
          <div className="play-icon"><Icons.Play /></div>
        </div>
        <div className="frame-num-badge">#{frame.frame_number}</div>
      </div>
      <div className="frame-info">
        <div className="frame-ts">⏱ {fmtTime(frame.timestamp_ms)}</div>
        <div className="frame-dims">
          {frame.width}×{frame.height} · {fmtSize(frame.file_size)}
        </div>
      </div>
    </div>
  );
}

function FrameGrid({ video, onFrameClick }) {
  const [frames, setFrames] = useState([]);
  const [loading, setLoading] = useState(false);
  const [nextCursor, setNextCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [cursorHistory, setCursorHistory] = useState([]);
  const [cached, setCached] = useState(false);
  const [pageNum, setPageNum] = useState(1);

  const loadPage = useCallback(async (cursor = null, pageN = 1) => {
    setLoading(true);
    try {
      const data = await API.getFrames(video.id, { cursor, limit: 24 });
      setFrames(data.frames);
      setNextCursor(data.nextCursor);
      setHasMore(data.hasMore);
      setCached(!!data.cached);
      setPageNum(pageN);
    } finally {
      setLoading(false);
    }
  }, [video.id]);

  useEffect(() => {
    setCursorHistory([]);
    loadPage(null, 1);
  }, [video.id, loadPage]);

  const goNext = () => {
    if (!nextCursor) return;
    const currentCursor = frames[0]?.id || null;
    setCursorHistory((h) => [...h, currentCursor]);
    loadPage(nextCursor, pageNum + 1);
  };

  const goPrev = () => {
    if (cursorHistory.length === 0) return;
    const prev = cursorHistory[cursorHistory.length - 1];
    setCursorHistory((h) => h.slice(0, -1));
    loadPage(prev, pageNum - 1);
  };

  const isFirstPage = cursorHistory.length === 0;

  return (
    <>
      <div className="main-toolbar">
        <div className="toolbar-left">
          <span style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--muted)" }}>
            {video.frame_count} frames total
          </span>
          {cached && (
            <div className="cache-badge">
              <Icons.Zap /> cached response
            </div>
          )}
          {video.pending_frames > 0 && (
            <span className="tag yellow">⏳ {video.pending_frames} pending</span>
          )}
        </div>
        <div className="toolbar-right">
          <button className="btn-ghost" onClick={() => loadPage(null, 1)}>
            <span className={loading ? "spin" : ""}><Icons.Refresh /></span>
            Refresh
          </button>
        </div>
      </div>

      <div className="grid-container">
        {loading ? (
          <div className="frames-grid">
            {Array.from({ length: 24 }).map((_, i) => (
              <div key={i} className="skeleton skeleton-card" />
            ))}
          </div>
        ) : frames.length === 0 ? (
          <div className="empty" style={{ height: 300 }}>
            <div className="empty-icon"><Icons.Film /></div>
            <div className="empty-title">No frames yet</div>
            <div className="empty-sub">Queue frames using the API or generate a demo batch.</div>
          </div>
        ) : (
          <div className="frames-grid">
            {frames.map((frame) => (
              <FrameCard
                key={frame.id}
                frame={frame}
                videoId={video.id}
                onClick={onFrameClick}
              />
            ))}
          </div>
        )}
      </div>

      <div className="pagination">
        <button className="btn-page" onClick={goPrev} disabled={isFirstPage || loading}>
          <Icons.ChevLeft /> Prev
        </button>
        <span className="page-info">Page {pageNum}</span>
        <button className="btn-page" onClick={goNext} disabled={!hasMore || loading}>
          Next <Icons.ChevRight />
        </button>
      </div>
    </>
  );
}

function QueuePanel({ videoId, events }) {
  const [dbStats, setDbStats] = useState({ pending: 0, processing: 0, completed: 0, failed: 0 });

  useEffect(() => {
    // Simulate fetching queue stats
    const t = setInterval(() => {
      setDbStats({
        pending: Math.max(0, Math.floor(Math.random() * 20)),
        processing: Math.floor(Math.random() * 4),
        completed: 80 + Math.floor(Math.random() * 60),
        failed: Math.floor(Math.random() * 3),
      });
    }, 2500);
    return () => clearInterval(t);
  }, [videoId]);

  const total = dbStats.pending + dbStats.processing + dbStats.completed + dbStats.failed;
  const progress = total > 0 ? Math.round((dbStats.completed / total) * 100) : 0;

  return (
    <div className="queue-panel">
      <div className="section-label">Queue</div>
      <div className="queue-stats">
        <div className="q-stat">
          <div className="q-stat-val" style={{ color: "var(--warn)" }}>{dbStats.pending}</div>
          <div className="q-stat-lbl">pending</div>
        </div>
        <div className="q-stat">
          <div className="q-stat-val" style={{ color: "#64a0ff" }}>{dbStats.processing}</div>
          <div className="q-stat-lbl">running</div>
        </div>
        <div className="q-stat">
          <div className="q-stat-val" style={{ color: "var(--success)" }}>{dbStats.completed}</div>
          <div className="q-stat-lbl">done</div>
        </div>
        <div className="q-stat">
          <div className="q-stat-val" style={{ color: "var(--danger)" }}>{dbStats.failed}</div>
          <div className="q-stat-lbl">failed</div>
        </div>
      </div>

      <div className="progress-bar-wrap">
        <div className="progress-bar-labels">
          <span>Progress</span>
          <span>{progress}%</span>
        </div>
        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${progress}%` }} />
        </div>
      </div>

      <div className="event-log">
        {events.length === 0 ? (
          <div style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--dim)", padding: "4px 0" }}>
            Waiting for events…
          </div>
        ) : (
          events.slice(0, 8).map((ev, i) => (
            <div key={i} className={`event-item ${ev.type}`}>
              <div className="event-dot" />
              <span className="event-msg">{ev.msg}</span>
              <span className="event-time">{ev.ts}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function FrameModal({ frame, videoId, onClose }) {
  useEffect(() => {
    const handler = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <img
          src={API.thumbnailUrl(videoId, frame.id)}
          alt={`Frame ${frame.frame_number}`}
        />
        <div className="modal-footer">
          <div className="modal-meta">
            Frame #{frame.frame_number} · {fmtTime(frame.timestamp_ms)} · {frame.width}×{frame.height} · {fmtSize(frame.file_size)}
          </div>
          <button className="btn-close" onClick={onClose}>
            <Icons.X /> Close
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main App ──────────────────────────────────────────────────────────────────
export default function App() {
  const [videos, setVideos] = useState(MOCK_VIDEOS);
  const [selectedVideo, setSelectedVideo] = useState(MOCK_VIDEOS[0]);
  const [selectedFrame, setSelectedFrame] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [wsConnected, setWsConnected] = useState(true);
  const [events, setEvents] = useState([]);
  const [toast, setToast] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef(null);

  // Simulate WS events
  useEffect(() => {
    const t = setInterval(() => {
      const types = ["ok", "inf", "ok", "err"];
      const msgs = [
        "Frame #" + Math.floor(Math.random() * 200) + " processed",
        Math.floor(Math.random() * 10) + " frames queued",
        "Frame #" + Math.floor(Math.random() * 200) + " processed",
        "Worker timeout — retrying",
      ];
      const i = Math.floor(Math.random() * 4);
      setEvents((e) => [
        { type: types[i], msg: msgs[i], ts: new Date().toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) },
        ...e,
      ].slice(0, 20));
    }, 2200);
    return () => clearInterval(t);
  }, []);

  const handleDemo = async () => {
    if (generating) return;
    setGenerating(true);
    setToast({ title: "Generating demo…", msg: "Creating 60 synthetic frames" });
    try {
      const id = `v-demo-${Date.now()}`;
      await API.generateDemo(id, 60);
      const newVideo = {
        id,
        filename: `demo_${new Date().toLocaleTimeString()}.mp4`,
        frame_count: 60,
        pending_frames: 60,
        fps: 30,
        width: 1280,
        height: 720,
      };
      setVideos((v) => [newVideo, ...v]);
      setSelectedVideo(newVideo);
      setToast({ title: "Done!", msg: "60 frames queued for processing" });
      setTimeout(() => setToast(null), 3000);
    } finally {
      setGenerating(false);
    }
  };

  return (
    <>
      <style>{css}</style>
      <div className="app">
        {/* Header */}
        <header className="header">
          <div className="header-logo">
            <div className="logo-mark">
              <Icons.Film />
            </div>
            <span>
              <span className="logo-text">VideoFrame</span>
              <span className="logo-sub">DB</span>
            </span>
          </div>

          <div className="header-right">
            <div style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--muted)" }}>
              {videos.length} videos · {videos.reduce((a, v) => a + v.frame_count, 0).toLocaleString()} frames
            </div>
            <div className={`ws-badge ${wsConnected ? "on" : "off"}`} onClick={() => setWsConnected(v => !v)} style={{ cursor: "pointer" }}>
              <div className={`dot ${wsConnected ? "pulse" : ""}`} />
              {wsConnected ? "Live" : "Offline"}
            </div>
          </div>
        </header>

        <div className="layout" style={{ position: "relative" }}>
          {/* Sidebar */}
          <div className={`sidebar ${sidebarOpen ? "" : "collapsed"}`}>
            <div className="sidebar-inner">
              {/* Upload */}
              <div className="sidebar-section">
                <div className="section-label">Add Video</div>
                <div
                  className={`upload-zone ${dragOver ? "drag" : ""}`}
                  onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(e) => { e.preventDefault(); setDragOver(false); }}
                  onClick={() => fileRef.current?.click()}
                >
                  <div className="upload-zone-icon"><Icons.Upload /></div>
                  <div className="upload-title">Drop video file</div>
                  <div className="upload-sub">MP4, WebM, MOV</div>
                  <input ref={fileRef} type="file" accept="video/*" style={{ display: "none" }} />
                </div>
                <button className="btn-demo" onClick={handleDemo} disabled={generating}>
                  {generating ? <span className="spin"><Icons.Zap /></span> : <Icons.Zap />}
                  {generating ? "Generating…" : "Generate 60 Demo Frames"}
                </button>
              </div>

              {/* Video List */}
              <div className="sidebar-section" style={{ borderBottom: "none", flex: 1, overflow: "hidden", display: "flex", flexDirection: "column" }}>
                <div className="section-label">Videos ({videos.length})</div>
                <div className="video-list">
                  {videos.map((v) => (
                    <div
                      key={v.id}
                      className={`video-item ${selectedVideo?.id === v.id ? "active" : ""}`}
                      onClick={() => setSelectedVideo(v)}
                    >
                      <div className="video-name">{v.filename}</div>
                      <div className="video-meta">
                        <span className="tag green">🎞 {v.frame_count}</span>
                        {v.pending_frames > 0 && <span className="tag yellow">⏳ {v.pending_frames}</span>}
                        <span className="tag blue">{v.fps}fps</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Queue */}
              <QueuePanel videoId={selectedVideo?.id} events={events} />
            </div>
          </div>

          {/* Sidebar toggle */}
          <button className="sidebar-toggle" onClick={() => setSidebarOpen((v) => !v)} style={{ left: sidebarOpen ? 288 : 0 }}>
            <svg width="8" height="12" viewBox="0 0 8 12" fill="none">
              <path d={sidebarOpen ? "M6 1L1 6L6 11" : "M2 1L7 6L2 11"} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>

          {/* Main */}
          <main className="main">
            {selectedVideo ? (
              <>
                <div className="main-header">
                  <div className="video-title">{selectedVideo.filename}</div>
                  <div className="video-id">
                    {selectedVideo.id} · {selectedVideo.width}×{selectedVideo.height} · {selectedVideo.fps}fps
                  </div>
                </div>
                <FrameGrid
                  key={selectedVideo.id}
                  video={selectedVideo}
                  onFrameClick={setSelectedFrame}
                />
              </>
            ) : (
              <div className="empty">
                <div className="empty-icon" style={{ width: 90, height: 90 }}>
                  <Icons.Film />
                </div>
                <div className="empty-title">Select a video</div>
                <div className="empty-sub">
                  Choose a video from the sidebar, upload a new one, or generate demo frames to get started.
                </div>
              </div>
            )}
          </main>
        </div>

        {/* Frame Modal */}
        {selectedFrame && selectedVideo && (
          <FrameModal
            frame={selectedFrame}
            videoId={selectedVideo.id}
            onClose={() => setSelectedFrame(null)}
          />
        )}

        {/* Toast */}
        {toast && (
          <div className="toast">
            <div className="toast-title">{toast.title}</div>
            <div style={{ color: "var(--muted)" }}>{toast.msg}</div>
          </div>
        )}
      </div>
    </>
  );
}

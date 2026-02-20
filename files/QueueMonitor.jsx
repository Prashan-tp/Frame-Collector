import React, { useState, useEffect } from 'react';
import { Activity, CheckCircle, XCircle, Clock, Cpu } from 'lucide-react';

export default function QueueMonitor({ videoId, wsEvents, on }) {
  const [stats, setStats] = useState({});
  const [liveStats, setLiveStats] = useState({});
  const [recentEvents, setRecentEvents] = useState([]);

  useEffect(() => {
    if (!on) return;

    const off1 = on('queue_stats', (data) => setLiveStats(data));
    const off2 = on('frame_processed', (data) => {
      if (!videoId || data.videoId === videoId) {
        setRecentEvents(e => [{
          type: 'success',
          msg: `Frame #${data.frameNumber} processed`,
          ts: new Date().toLocaleTimeString()
        }, ...e].slice(0, 10));
      }
    });
    const off3 = on('frame_failed', (data) => {
      if (!videoId || data.videoId === videoId) {
        setRecentEvents(e => [{
          type: 'error',
          msg: `Frame #${data.frameNumber} failed: ${data.error}`,
          ts: new Date().toLocaleTimeString()
        }, ...e].slice(0, 10));
      }
    });
    const off4 = on('queue_update', (data) => {
      setRecentEvents(e => [{
        type: 'info',
        msg: `${data.added} frames queued`,
        ts: new Date().toLocaleTimeString()
      }, ...e].slice(0, 10));
    });

    return () => { off1(); off2(); off3(); off4(); };
  }, [on, videoId]);

  useEffect(() => {
    if (!videoId) return;
    const fetchStats = async () => {
      try {
        const r = await fetch(`/api/videos/${videoId}/queue`);
        const d = await r.json();
        setStats(d);
      } catch (e) {}
    };
    fetchStats();
    const t = setInterval(fetchStats, 3000);
    return () => clearInterval(t);
  }, [videoId]);

  const total = (stats.pending || 0) + (stats.processing || 0) + (stats.completed || 0) + (stats.failed || 0);
  const progress = total > 0 ? Math.round(((stats.completed || 0) / total) * 100) : 0;

  return (
    <div style={{
      background: '#13151c', border: '1px solid #1e2130',
      borderRadius: 10, padding: '16px 20px',
    }}>
      <div style={{ color: '#8b92b5', fontSize: 12, fontWeight: 600, marginBottom: 14, letterSpacing: 1 }}>
        QUEUE MONITOR
      </div>

      {/* Live worker stats */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
        <Stat icon={<Cpu size={14} />} label="Workers" value={`${liveStats.activeWorkers || 0}/${liveStats.concurrency || 4}`} color="#5b6af0" />
        <Stat icon={<Clock size={14} />} label="Pending" value={stats.pending || 0} color="#f0a050" />
        <Stat icon={<Activity size={14} />} label="Processing" value={stats.processing || 0} color="#5be0e0" />
        <Stat icon={<CheckCircle size={14} />} label="Done" value={stats.completed || 0} color="#4ade80" />
        <Stat icon={<XCircle size={14} />} label="Failed" value={stats.failed || 0} color="#f87171" />
      </div>

      {/* Progress bar */}
      {total > 0 && (
        <div style={{ marginBottom: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#555', marginBottom: 4 }}>
            <span>Progress</span>
            <span>{stats.completed || 0} / {total} frames ({progress}%)</span>
          </div>
          <div style={{ height: 6, background: '#1e2130', borderRadius: 3 }}>
            <div style={{
              height: '100%', width: `${progress}%`,
              background: 'linear-gradient(90deg, #5b6af0, #4ade80)',
              borderRadius: 3, transition: 'width 0.5s',
            }} />
          </div>
        </div>
      )}

      {/* Recent events */}
      <div style={{ maxHeight: 140, overflowY: 'auto' }}>
        {recentEvents.map((ev, i) => (
          <div key={i} style={{
            display: 'flex', gap: 8, alignItems: 'flex-start',
            padding: '3px 0', borderBottom: '1px solid #1a1d23',
            fontSize: 11,
          }}>
            <span style={{
              color: ev.type === 'success' ? '#4ade80' : ev.type === 'error' ? '#f87171' : '#5b6af0',
              flexShrink: 0, marginTop: 1,
            }}>
              {ev.type === 'success' ? '✓' : ev.type === 'error' ? '✗' : '→'}
            </span>
            <span style={{ color: '#8b92b5', flex: 1 }}>{ev.msg}</span>
            <span style={{ color: '#3a3f55', flexShrink: 0 }}>{ev.ts}</span>
          </div>
        ))}
        {recentEvents.length === 0 && (
          <div style={{ color: '#3a3f55', fontSize: 11, padding: '4px 0' }}>
            No recent events
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({ icon, label, value, color }) {
  return (
    <div style={{
      background: '#1a1d23', borderRadius: 8, padding: '8px 12px',
      display: 'flex', flexDirection: 'column', gap: 3, minWidth: 70,
    }}>
      <div style={{ color, display: 'flex', alignItems: 'center', gap: 4 }}>
        {icon}
        <span style={{ fontSize: 10, fontWeight: 600, color: '#555' }}>{label}</span>
      </div>
      <div style={{ fontSize: 18, fontWeight: 700, color }}>{value}</div>
    </div>
  );
}

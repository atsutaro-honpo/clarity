import React, { useEffect, useState } from 'react';
import type { FrameProfileStats, GameEngine, RenderStats } from '../engine';

export const PerfStatsPill: React.FC<{ engineRef: React.MutableRefObject<GameEngine | null> }> =
  React.memo(({ engineRef }) => {
    const [stats, setStats] = useState<RenderStats>({
      fps: 60,
      drawCalls: 0,
      triangles: 0,
      geometries: 0,
    });

    useEffect(() => {
      const timer = window.setInterval(() => {
        if (engineRef.current) {
          setStats(engineRef.current.getRenderStats());
        }
      }, 500);
      return () => window.clearInterval(timer);
    }, [engineRef]);

    return (
      <span style={{ color: '#cbd5e1', fontWeight: 500 }}>
        {stats.fps} FPS · {stats.drawCalls} DC · {stats.triangles} tris
      </span>
    );
  });

PerfStatsPill.displayName = 'PerfStatsPill';

export const FrameProfilerCard: React.FC<{
  engineRef: React.MutableRefObject<GameEngine | null>;
  isPlaying: boolean;
  timeScale: number;
  isPaused: boolean;
  embedded?: boolean;
}> = React.memo(({ engineRef, isPlaying, timeScale, isPaused, embedded = false }) => {
  const [profile, setProfile] = useState<FrameProfileStats>({
    physicsMs: 0,
    logicMs: 0,
    renderMs: 0,
    totalMs: 0,
  });

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    return engine.onProfileChange(setProfile);
  }, [engineRef]);

  const sum = Math.max(0.01, profile.physicsMs + profile.logicMs + profile.renderMs);
  const pPct = (profile.physicsMs / sum) * 100;
  const lPct = (profile.logicMs / sum) * 100;
  const rPct = (profile.renderMs / sum) * 100;

  return (
    <div
      style={{
        ...(embedded
          ? {}
          : {
              position: 'absolute' as const,
              left: 12,
              top: 64,
              zIndex: 7,
            }),
        width: 286,
        maxWidth: '100%',
        padding: '8px 10px',
        borderRadius: 8,
        background: 'rgba(15, 23, 42, 0.88)',
        border: '1px solid rgba(56, 189, 248, 0.45)',
        backdropFilter: 'blur(6px)',
        color: '#e2e8f0',
        fontSize: 11,
        fontFamily: 'ui-monospace, Menlo, Consolas, monospace',
        pointerEvents: 'none',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
        <strong style={{ color: '#38bdf8' }}>⏱ Frame Profiler (10Hz)</strong>
        <span style={{ color: profile.totalMs > 16.6 ? '#fca5a5' : '#86efac' }}>
          {profile.totalMs.toFixed(2)} ms / 16.6ms
        </span>
      </div>
      <div
        style={{
          display: 'flex',
          width: '100%',
          height: 8,
          borderRadius: 4,
          overflow: 'hidden',
          background: '#1e293b',
          marginBottom: 5,
        }}
      >
        <div style={{ width: `${pPct}%`, background: '#22d3ee' }} />
        <div style={{ width: `${lPct}%`, background: '#f59e0b' }} />
        <div style={{ width: `${rPct}%`, background: '#10b981' }} />
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, marginBottom: 6 }}>
        <span style={{ color: '#67e8f9' }}>■ Phys {profile.physicsMs.toFixed(2)}</span>
        <span style={{ color: '#fcd34d' }}>■ Logic/Py {profile.logicMs.toFixed(2)}</span>
        <span style={{ color: '#6ee7b7' }}>■ Render {profile.renderMs.toFixed(2)}</span>
      </div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 3,
          fontSize: 9.5,
          color: '#cbd5e1',
          borderTop: '1px solid #1e293b',
          paddingTop: 4,
        }}
      >
        <span style={{ color: '#94a3b8' }}>Input</span>
        <span>→</span>
        <span style={{ color: '#67e8f9' }}>Physics</span>
        <span>→</span>
        <span style={{ color: '#fcd34d' }}>4-Phase</span>
        <span>→</span>
        <span style={{ color: '#6ee7b7' }}>Render</span>
        <span style={{ marginLeft: 'auto', color: '#7dd3fc' }}>
          {isPlaying ? (isPaused ? 'PAUSED' : `${timeScale}x`) : 'EDIT'}
        </span>
      </div>
    </div>
  );
});

FrameProfilerCard.displayName = 'FrameProfilerCard';

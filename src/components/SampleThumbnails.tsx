import React, { useState } from 'react';

export const FEATURED_THUMBNAIL_PATHS: Readonly<Record<string, string>> = {
  'native-blockacraft': './thumbnails/native-blockacraft.jpg',
  'br-battle-royale': './thumbnails/br-battle-royale.jpg',
  'kart-grand-prix': './thumbnails/kart-grand-prix.jpg',
  'open-world-first-game': './thumbnails/open-world-first-game.jpg',
};

export interface SampleThumbTheme {
  bg: string;
  bg2: string;
  accent: string;
  floor: string;
  icon: string;
  motif: string;
}

const SAMPLE_THEMES: Readonly<Record<string, SampleThumbTheme>> = {
  'open-world-first-game': { bg: '#0284c7', bg2: '#38bdf8', accent: '#facc15', floor: '#22c55e', icon: '🏔️', motif: 'openworld' },
  'open-world-highlands-quest': { bg: '#0369a1', bg2: '#10b981', accent: '#facc15', floor: '#15803d', icon: '⛰️', motif: 'openworld_quest' },
  'native-blockacraft': { bg: '#15803d', bg2: '#0ea5e9', accent: '#4ade80', floor: '#65a30d', icon: '⛏️', motif: 'voxel' },
  'kart-grand-prix': { bg: '#0284c7', bg2: '#f59e0b', accent: '#facc15', floor: '#334155', icon: '🏎️', motif: 'kart' },
  'br-battle-royale': { bg: '#4c1d95', bg2: '#0284c7', accent: '#a855f7', floor: '#4ea832', icon: '🎯', motif: 'royale' },

  'first-build': { bg: '#0f172a', bg2: '#1e3a8a', accent: '#38bdf8', floor: '#334155', icon: '🧱', motif: 'blocks' },
  '3d-adventure': { bg: '#0369a1', bg2: '#38bdf8', accent: '#fbbf24', floor: '#15803d', icon: '🌉', motif: 'bridge' },
  'switch-puzzle': { bg: '#1e1b4b', bg2: '#4338ca', accent: '#34d399', floor: '#312e81', icon: '🔘', motif: 'puzzle' },
  '2d-3d-perspective': { bg: '#0c4a6e', bg2: '#0891b2', accent: '#f472b6', floor: '#164e63', icon: '👁️', motif: 'perspective' },
  'neon-night-maze': { bg: '#09090b', bg2: '#312e81', accent: '#22d3ee', floor: '#18181b', icon: '🔦', motif: 'maze' },
  'asset-import-lab': { bg: '#1f2937', bg2: '#0f766e', accent: '#f59e0b', floor: '#374151', icon: '🎨', motif: 'sprite' },
  'shooter-arena': { bg: '#450a0a', bg2: '#b91c1c', accent: '#facc15', floor: '#1f2937', icon: '💥', motif: 'shooter' },
  'rapier-physics-lab': { bg: '#1e293b', bg2: '#0284c7', accent: '#fb923c', floor: '#475569', icon: '🏗️', motif: 'physics' },
  'blueprint-key-quest': { bg: '#172554', bg2: '#6d28d9', accent: '#facc15', floor: '#1e293b', icon: '🗝️', motif: 'keyquest' },
  'multi-stage-adventure': { bg: '#064e3b', bg2: '#0284c7', accent: '#a3e635', floor: '#065f46', icon: '🚪', motif: 'multistage' },
  'grand-temple-showcase': { bg: '#451a03', bg2: '#b45309', accent: '#fde047', floor: '#78350f', icon: '🏛️', motif: 'temple' },
  'custom-igamelogic-breakout': { bg: '#0f172a', bg2: '#7e22ce', accent: '#38bdf8', floor: '#1e1b4b', icon: '🏓', motif: 'breakout' },
  'custom-script-lab': { bg: '#0f172a', bg2: '#0369a1', accent: '#22d3ee', floor: '#1e293b', icon: '🚗', motif: 'car' },
  'br-shooting-range': { bg: '#1e293b', bg2: '#0f766e', accent: '#f97316', floor: '#3f6212', icon: '🎯', motif: 'range' },
  'br-lesson-1': { bg: '#0c4a6e', bg2: '#1d4ed8', accent: '#38bdf8', floor: '#1e293b', icon: '📡', motif: 'raycast' },
  'br-lesson-2': { bg: '#450a0a', bg2: '#7c2d12', accent: '#ef4444', floor: '#3f6212', icon: '❤️', motif: 'damage' },
  'br-lesson-3': { bg: '#0f172a', bg2: '#0284c7', accent: '#38bdf8', floor: '#3f6212', icon: '🪵', motif: 'build' },
  'br-lesson-4': { bg: '#422006', bg2: '#854d0e', accent: '#fbbf24', floor: '#3f6212', icon: '📦', motif: 'cost' },
  'br-lesson-5': { bg: '#1e1b4b', bg2: '#991b1b', accent: '#f43f5e', floor: '#3f6212', icon: '🤖', motif: 'bot' },
  'br-lesson-6': { bg: '#3b0764', bg2: '#6b21a8', accent: '#e879f9', floor: '#3f6212', icon: '⚡', motif: 'storm' },
};

const DEFAULT_THEME: SampleThumbTheme = {
  bg: '#0f172a',
  bg2: '#1e3a8a',
  accent: '#38bdf8',
  floor: '#1e293b',
  icon: '🎮',
  motif: 'default',
};

export function getSampleThumbTheme(id: string): SampleThumbTheme {
  return SAMPLE_THEMES[id] ?? DEFAULT_THEME;
}

function renderMotifShapes(theme: SampleThumbTheme): React.ReactNode {
  const { motif, accent } = theme;
  switch (motif) {
    case 'blocks':
      return (
        <>
          <rect x="65" y="102" width="38" height="32" rx="4" fill="#38bdf8" opacity="0.95" />
          <rect x="115" y="84" width="38" height="50" rx="4" fill="#10b981" opacity="0.95" />
          <rect x="165" y="64" width="38" height="70" rx="4" fill="#f59e0b" opacity="0.95" />
          <circle cx="235" cy="70" r="14" fill="#facc15" />
          <polygon points="235,44 245,58 225,58" fill="#fef08a" />
        </>
      );
    case 'bridge':
      return (
        <>
          <rect x="30" y="96" width="66" height="46" rx="4" fill="#16a34a" />
          <rect x="224" y="86" width="66" height="56" rx="4" fill="#15803d" />
          <rect x="92" y="98" width="136" height="14" rx="3" fill="#f59e0b" />
          <rect x="108" y="80" width="8" height="22" fill="#fde68a" />
          <rect x="204" y="80" width="8" height="22" fill="#fde68a" />
          <circle cx="160" cy="70" r="10" fill="#ef4444" />
          <rect x="150" y="80" width="20" height="18" rx="4" fill="#38bdf8" />
        </>
      );
    case 'puzzle':
      return (
        <>
          <circle cx="98" cy="112" r="24" fill="#22c55e" stroke="#bbf7d0" strokeWidth="4" />
          <line x1="122" y1="112" x2="188" y2="86" stroke={accent} strokeWidth="4" strokeDasharray="7 5" />
          <rect x="190" y="54" width="54" height="78" rx="5" fill="#475569" stroke="#e2e8f0" strokeWidth="3" />
          <rect x="203" y="68" width="28" height="50" rx="3" fill="#0f172a" />
          <circle cx="233" cy="96" r="4" fill="#facc15" />
        </>
      );
    case 'perspective':
      return (
        <>
          <rect x="52" y="48" width="90" height="86" rx="6" fill="none" stroke="#38bdf8" strokeWidth="4" />
          <rect x="116" y="62" width="108" height="72" rx="6" fill="none" stroke="#f472b6" strokeWidth="4" />
          <line x1="52" y1="48" x2="116" y2="62" stroke="#bae6fd" strokeWidth="2.5" />
          <line x1="142" y1="134" x2="224" y2="134" stroke="#fbcfe8" strokeWidth="2.5" />
          <circle cx="168" cy="98" r="14" fill="#facc15" />
        </>
      );
    case 'maze':
      return (
        <>
          <polygon points="105,134 195,48 270,134" fill="#fef08a" opacity="0.2" />
          <rect x="38" y="42" width="22" height="98" fill="#1e293b" stroke="#22d3ee" strokeWidth="2" />
          <rect x="108" y="52" width="92" height="18" fill="#1e293b" stroke="#818cf8" strokeWidth="2" />
          <rect x="242" y="42" width="28" height="98" fill="#1e293b" stroke="#22d3ee" strokeWidth="2" />
          <circle cx="96" cy="116" r="10" fill="#fde047" />
        </>
      );
    case 'sprite':
      return (
        <>
          <g transform="translate(68,52)">
            {[0, 1, 2, 3].map((r) =>
              [0, 1, 2, 3].map((c) => (
                <rect
                  key={`${r}-${c}`}
                  x={c * 14}
                  y={r * 14}
                  width="13"
                  height="13"
                  fill={(r + c) % 2 === 0 ? '#f59e0b' : '#38bdf8'}
                  opacity={r === 0 && (c === 0 || c === 3) ? 0.2 : 0.95}
                />
              ))
            )}
          </g>
          <polygon points="210,50 258,76 258,124 210,144 162,124 162,76" fill="#0d9488" stroke="#99f6e4" strokeWidth="3" />
          <line x1="210" y1="50" x2="210" y2="144" stroke="#99f6e4" strokeWidth="2" opacity="0.7" />
        </>
      );
    case 'shooter':
    case 'range':
      return (
        <>
          <circle cx="110" cy="86" r="28" fill="#ef4444" stroke="#ffffff" strokeWidth="5" />
          <circle cx="110" cy="86" r="12" fill="#facc15" />
          <circle cx="215" cy="78" r="22" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="4" />
          <circle cx="215" cy="78" r="9" fill="#0f172a" />
          <line x1="160" y1="15" x2="160" y2="165" stroke="#ffffff" strokeWidth="1" opacity="0.2" />
          <circle cx="160" cy="90" r="10" fill="none" stroke={accent} strokeWidth="2.5" />
        </>
      );
    case 'physics':
      return (
        <>
          <rect x="135" y="108" width="46" height="26" rx="3" fill="#f97316" />
          <rect x="184" y="108" width="46" height="26" rx="3" fill="#fb923c" />
          <rect x="150" y="80" width="46" height="26" rx="3" fill="#facc15" transform="rotate(-9 173 93)" />
          <rect x="172" y="50" width="42" height="26" rx="3" fill="#ef4444" transform="rotate(14 193 63)" />
          <circle cx="88" cy="88" r="18" fill="#38bdf8" />
          <line x1="60" y1="88" x2="122" y2="88" stroke="#bae6fd" strokeWidth="3" strokeDasharray="5 4" />
        </>
      );
    case 'keyquest':
      return (
        <>
          <circle cx="106" cy="88" r="20" fill="none" stroke="#facc15" strokeWidth="8" />
          <rect x="124" y="84" width="60" height="9" rx="3" fill="#facc15" />
          <rect x="166" y="92" width="8" height="16" fill="#facc15" />
          <rect x="150" y="92" width="8" height="12" fill="#facc15" />
          <rect x="214" y="56" width="50" height="78" rx="6" fill="#7c3aed" stroke="#ddd6fe" strokeWidth="3" />
        </>
      );
    case 'multistage':
      return (
        <>
          <rect x="50" y="64" width="66" height="72" rx="8" fill="#065f46" stroke="#86efac" strokeWidth="3" />
          <polygon points="145,92 175,92 175,80 198,100 175,120 175,108 145,108" fill={accent} />
          <rect x="210" y="52" width="66" height="84" rx="8" fill="#0369a1" stroke="#bae6fd" strokeWidth="3" />
          <circle cx="243" cy="94" r="16" fill="#22d3ee" opacity="0.85" />
        </>
      );
    case 'temple':
      return (
        <>
          <polygon points="160,34 62,74 258,74" fill="#d97706" stroke="#fef08a" strokeWidth="3" />
          {[82, 126, 174, 218].map((x) => (
            <rect key={x} x={x} y="74" width="20" height="64" fill="#f59e0b" />
          ))}
          <rect x="54" y="136" width="212" height="14" rx="3" fill="#fde68a" />
          <circle cx="160" cy="108" r="14" fill="#fef08a" opacity="0.85" />
        </>
      );
    case 'breakout':
      return (
        <>
          {[0, 1, 2].map((r) =>
            [0, 1, 2, 3, 4].map((c) => (
              <rect
                key={`${r}-${c}`}
                x={46 + c * 46}
                y={34 + r * 18}
                width="41"
                height="13"
                rx="3"
                fill={['#ef4444', '#f59e0b', '#38bdf8'][r]}
              />
            ))
          )}
          <circle cx="176" cy="106" r="8" fill="#ffffff" />
          <rect x="116" y="138" width="88" height="11" rx="5" fill="#22d3ee" />
        </>
      );
    case 'car':
      return (
        <>
          <rect x="74" y="88" width="120" height="30" rx="8" fill="#ef4444" />
          <rect x="100" y="68" width="66" height="24" rx="6" fill="#38bdf8" />
          <circle cx="102" cy="122" r="15" fill="#0f172a" stroke="#94a3b8" strokeWidth="4" />
          <circle cx="168" cy="122" r="15" fill="#0f172a" stroke="#94a3b8" strokeWidth="4" />
          <line x1="210" y1="84" x2="262" y2="62" stroke={accent} strokeWidth="4" strokeDasharray="6 4" />
          <circle cx="242" cy="96" r="14" fill="#facc15" />
        </>
      );
    case 'raycast':
      return (
        <>
          <circle cx="62" cy="104" r="16" fill="#38bdf8" />
          <line x1="78" y1="100" x2="220" y2="74" stroke="#facc15" strokeWidth="4" />
          <rect x="218" y="48" width="46" height="58" rx="6" fill="#ef4444" stroke="#fef08a" strokeWidth="3" />
          <circle cx="220" cy="74" r="9" fill="#fef08a" />
        </>
      );
    case 'damage':
      return (
        <>
          <rect x="110" y="54" width="100" height="14" rx="4" fill="#1e293b" />
          <rect x="112" y="56" width="62" height="10" rx="3" fill="#ef4444" />
          <rect x="122" y="78" width="76" height="60" rx="6" fill="#b45309" stroke="#fde68a" strokeWidth="3" />
          <text x="160" y="114" textAnchor="middle" fill="#fef08a" fontSize="22" fontWeight="900">-25</text>
        </>
      );
    case 'build':
    case 'cost':
      return (
        <>
          {[0, 1, 2, 3].map((i) => (
            <line key={`v${i}`} x1={60 + i * 65} y1="115" x2={60 + i * 65} y2="155" stroke="#38bdf8" strokeWidth="1.5" opacity="0.5" />
          ))}
          <rect x="92" y="52" width="136" height="84" rx="5" fill="rgba(56,189,248,0.22)" stroke="#38bdf8" strokeWidth="4" strokeDasharray={motif === 'build' ? '10 5' : undefined} />
          <rect x="110" y="70" width="100" height="48" rx="4" fill="#b45309" opacity="0.85" />
        </>
      );
    case 'bot':
      return (
        <>
          <rect x="128" y="42" width="64" height="54" rx="10" fill="#1e293b" stroke="#f43f5e" strokeWidth="3" />
          <rect x="142" y="60" width="14" height="10" rx="2" fill="#f43f5e" />
          <rect x="166" y="60" width="14" height="10" rx="2" fill="#f43f5e" />
          <rect x="136" y="100" width="48" height="42" rx="6" fill="#334155" />
          <circle cx="198" cy="36" r="14" fill="#f8fafc" />
          <text x="198" y="41" textAnchor="middle" fill="#991b1b" fontSize="14" fontWeight="900">!</text>
        </>
      );
    case 'storm':
      return (
        <>
          <circle cx="160" cy="96" r="76" fill="none" stroke="#c084fc" strokeWidth="14" opacity="0.5" />
          <circle cx="160" cy="96" r="52" fill="none" stroke="#e879f9" strokeWidth="4" strokeDasharray="8 6" />
          <circle cx="160" cy="96" r="14" fill="#38bdf8" />
          <polygon points="104,34 88,68 104,68 96,98 122,56 104,56" fill="#f0abfc" />
        </>
      );
    case 'openworld_quest':
      return (
        <>
          <polygon points="10,136 92,62 170,136" fill="#166534" opacity="0.92" />
          <polygon points="124,136 220,44 316,136" fill="#15803d" opacity="0.96" />
          <polygon points="220,44 198,68 242,68" fill="#e2e8f0" opacity="0.88" />
          <rect x="217" y="18" width="6" height="30" rx="2" fill="#34d399" />
          <circle cx="220" cy="18" r="8" fill="#10b981" opacity="0.85" />
          <circle cx="96" cy="108" r="9" fill="#facc15" stroke="#fef08a" strokeWidth="2.5" />
          <circle cx="272" cy="46" r="22" fill="rgba(15,23,42,0.78)" stroke="#38bdf8" strokeWidth="2" />
          <polygon points="272,38 277,50 272,47 267,50" fill="#38bdf8" />
          <circle cx="282" cy="40" r="3" fill="#10b981" />
        </>
      );
    default:
      return (
        <>
          <circle cx="160" cy="86" r="34" fill={accent} opacity="0.85" />
          <text x="160" y="96" textAnchor="middle" fontSize="34">{theme.icon}</text>
        </>
      );
  }
}

export interface SampleThumbnailProps {
  tutorialId: string;
  title: string;
  height?: number;
  badge?: string;
  accent?: string;
}

export const SampleThumbnail: React.FC<SampleThumbnailProps> = ({
  tutorialId,
  title,
  height = 96,
  badge,
  accent,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const photoPath = FEATURED_THUMBNAIL_PATHS[tutorialId];
  const theme = getSampleThumbTheme(tutorialId);
  const gradId = `thumb-grad-${tutorialId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height,
        borderRadius: 9,
        overflow: 'hidden',
        background: theme.bg,
        border: '1px solid rgba(255, 255, 255, 0.14)',
        flexShrink: 0,
      }}
    >
      {photoPath && !imgFailed ? (
        <img
          src={photoPath}
          alt={title}
          loading="lazy"
          onError={() => setImgFailed(true)}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            display: 'block',
          }}
        />
      ) : (
        <svg
          viewBox="0 0 320 180"
          preserveAspectRatio="xMidYMid slice"
          style={{ width: '100%', height: '100%', display: 'block' }}
          role="img"
          aria-label={title}
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={theme.bg} />
              <stop offset="100%" stopColor={theme.bg2} />
            </linearGradient>
          </defs>
          <rect width="320" height="180" fill={`url(#${gradId})`} />
          <polygon points="0,126 320,126 320,180 0,180" fill={theme.floor} opacity="0.88" />
          <g opacity="0.22" stroke="#ffffff" strokeWidth="1">
            <line x1="0" y1="142" x2="320" y2="142" />
            <line x1="0" y1="160" x2="320" y2="160" />
            <line x1="80" y1="126" x2="20" y2="180" />
            <line x1="160" y1="126" x2="160" y2="180" />
            <line x1="240" y1="126" x2="300" y2="180" />
          </g>
          {renderMotifShapes(theme)}
          <text x="16" y="34" fontSize="22" opacity="0.9">{theme.icon}</text>
        </svg>
      )}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: 'linear-gradient(180deg, rgba(2,6,23,0.04) 48%, rgba(2,6,23,0.48) 100%)',
          pointerEvents: 'none',
        }}
      />
      {badge && (
        <span
          style={{
            position: 'absolute',
            top: 7,
            right: 7,
            fontSize: 10.5,
            fontWeight: 700,
            padding: '2px 8px',
            borderRadius: 999,
            background: 'rgba(15, 23, 42, 0.82)',
            color: accent ?? '#7dd3fc',
            border: `1px solid ${accent ? `${accent}88` : 'rgba(148,163,184,0.45)'}`,
            backdropFilter: 'blur(4px)',
            whiteSpace: 'nowrap',
            maxWidth: 'calc(100% - 14px)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {badge}
        </span>
      )}
    </div>
  );
};

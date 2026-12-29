import React, { useState } from 'react';

export const FEATURED_THUMBNAIL_PATHS: Readonly<Record<string, string>> = {
  'blocka-ocarina': './thumbnails/blocka-ocarina.jpg',
  'blocka-odyssey': './thumbnails/blocka-odyssey.jpg',
  'native-blockacraft': './thumbnails/native-blockacraft.jpg',
  'br-battle-royale': './thumbnails/br-battle-royale.jpg',
  'kart-grand-prix': './thumbnails/kart-grand-prix.jpg',
  'first-build': './thumbnails/first-build.jpg',
  'rapier-physics-lab': './thumbnails/rapier-physics-lab.jpg',
  'multi-stage-adventure': './thumbnails/multi-stage-adventure.jpg',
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
  'blocka-warriors': { bg: '#7f1d1d', bg2: '#b45309', accent: '#facc15', floor: '#15803d', icon: '⚔️', motif: 'warriors' },
  'blocka-ocarina': { bg: '#065f46', bg2: '#0284c7', accent: '#facc15', floor: '#15803d', icon: '🗡️', motif: 'ocarina' },
  'blocka-odyssey': { bg: '#0284c7', bg2: '#38bdf8', accent: '#facc15', floor: '#16a34a', icon: '🎩', motif: 'odyssey' },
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
    case 'warriors':
      return (
        <>
          {/* Distant battlefield keep silhouette */}
          <polygon points="196,132 232,74 268,74 304,132" fill="#450a0a" opacity="0.92" />
          <rect x="218" y="62" width="64" height="70" fill="#57534e" stroke="#a8a29e" strokeWidth="1.5" />
          <rect x="240" y="96" width="20" height="36" rx="10" fill="#1c1917" stroke="#ef4444" strokeWidth="1.5" />
          {/* West (red) & East (blue) keep banners */}
          <line x1="68" y1="54" x2="68" y2="132" stroke="#cbd5e1" strokeWidth="3" />
          <polygon points="68,56 102,66 68,78" fill="#dc2626" stroke="#fca5a5" strokeWidth="1.2" />
          <line x1="126" y1="68" x2="126" y2="132" stroke="#cbd5e1" strokeWidth="2.5" />
          <polygon points="126,70 156,79 126,89" fill="#2563eb" stroke="#93c5fd" strokeWidth="1.2" />
          {/* Golden Musou slash shockwave arc */}
          <path d="M58,122 Q158,34 252,110" fill="none" stroke={accent} strokeWidth="9" strokeLinecap="round" opacity="0.45" />
          <path d="M72,118 Q162,46 242,108" fill="none" stroke="#fef08a" strokeWidth="4" strokeLinecap="round" />
          {/* Chibi hero silhouette */}
          <circle cx="152" cy="84" r="16" fill="#fde68a" stroke="#14532d" strokeWidth="2" />
          <polygon points="136,78 152,58 172,72" fill="#16a34a" stroke="#bbf7d0" strokeWidth="1.4" />
          <rect x="138" y="99" width="28" height="28" rx="8" fill="#16a34a" stroke="#facc15" strokeWidth="1.6" />
          {/* Mob silhouettes flying back */}
          <circle cx="204" cy="94" r="7" fill="#dc2626" opacity="0.85" />
          <circle cx="222" cy="80" r="6" fill="#b91c1c" opacity="0.8" />
          <circle cx="96" cy="108" r="6" fill="#dc2626" opacity="0.8" />
        </>
      );
    case 'ocarina':
      return (
        <>
          {/* Distant Death Mountain silhouette */}
          <polygon points="210,132 268,42 320,132" fill="#57534e" opacity="0.92" />
          <ellipse cx="268" cy="40" rx="22" ry="7" fill="#fca5a5" opacity="0.55" />
          {/* White Marble Temple of Time Cathedral */}
          <rect x="44" y="64" width="94" height="68" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="2" />
          <polygon points="36,64 91,34 146,64" fill="#1e3a8a" stroke="#facc15" strokeWidth="1.5" />
          <rect x="74" y="92" width="34" height="40" rx="16" fill="#1d4ed8" stroke="#38bdf8" strokeWidth="2" />
          {/* Stained-Glass Golden Rose Window */}
          <circle cx="91" cy="72" r="11" fill="#38bdf8" stroke="#facc15" strokeWidth="2.2" />
          <polygon points="91,64 85,75 97,75" fill="#facc15" />
          {/* Master Sword in Stone Pedestal */}
          <polygon points="154,132 162,114 202,114 210,132" fill="#94a3b8" stroke="#e2e8f0" strokeWidth="1.5" />
          <rect x="179" y="56" width="6" height="58" fill="#f8fafc" stroke="#38bdf8" strokeWidth="1.4" />
          <path d="M164,62 L182,56 L200,62 L196,68 L182,63 L168,68 Z" fill="#1d4ed8" stroke="#93c5fd" strokeWidth="1.2" />
          <rect x="179" y="42" width="6" height="16" fill="#1e40af" />
          <circle cx="182" cy="40" r="4" fill="#facc15" />
          <circle cx="182" cy="60" r="3" fill="#facc15" />
          {/* Radiant Azure Fairy Navi */}
          <circle cx="222" cy="68" r="14" fill="#38bdf8" opacity="0.28" />
          <ellipse cx="211" cy="64" rx="8" ry="3.5" fill="#e0f2fe" opacity="0.85" transform="rotate(-18 211 64)" />
          <ellipse cx="233" cy="64" rx="8" ry="3.5" fill="#e0f2fe" opacity="0.85" transform="rotate(18 233 64)" />
          <circle cx="222" cy="68" r="5.5" fill="#f0f9ff" stroke="#38bdf8" strokeWidth="1.5" />
          {/* Faceted Emerald Rupee & Golden Crest */}
          <polygon points="248,104 257,112 257,126 248,134 239,126 239,112" fill="#22c55e" stroke="#bbf7d0" strokeWidth="1.5" />
          <polygon points="182,20 175,31 189,31" fill="#facc15" opacity="0.92" />
          <polygon points="175,31 168,42 182,42" fill="#facc15" opacity="0.85" />
          <polygon points="189,31 182,42 196,42" fill="#facc15" opacity="0.85" />
        </>
      );
    case 'odyssey':
      return (
        <>
          {/* Distant Cascade Waterfall Peak */}
          <polygon points="188,128 250,40 314,128" fill="#15803d" opacity="0.95" />
          <path d="M244,54 L256,54 L264,128 L238,128 Z" fill="#38bdf8" opacity="0.92" />
          <path d="M248,54 L252,54 L256,128 L245,128 Z" fill="#bae6fd" opacity="0.8" />
          {/* Clouds */}
          <ellipse cx="62" cy="40" rx="26" ry="11" fill="#ffffff" opacity="0.88" />
          <ellipse cx="80" cy="36" rx="18" ry="10" fill="#ffffff" opacity="0.92" />
          {/* Red Top-Hat Odyssey Airship */}
          <ellipse cx="102" cy="112" rx="46" ry="11" fill="#b91c1c" stroke="#fef08a" strokeWidth="2" />
          <path d="M72,110 L78,66 L126,66 L132,110 Z" fill="#dc2626" />
          <rect x="74" y="96" width="56" height="10" rx="2" fill="#facc15" />
          <rect x="92" y="75" width="20" height="14" rx="4" fill="#38bdf8" stroke="#fef08a" strokeWidth="2" />
          {/* Golden Globe on top of Airship */}
          <circle cx="102" cy="54" r="9" fill="#facc15" stroke="#fef9c3" strokeWidth="2" />
          {/* Green Warp Pipe */}
          <rect x="256" y="102" width="32" height="32" fill="#16a34a" stroke="#14532d" strokeWidth="2" />
          <rect x="251" y="94" width="42" height="10" rx="3" fill="#22c55e" stroke="#14532d" strokeWidth="2" />
          {/* Golden Crescent Power Moon with glow */}
          <circle cx="186" cy="54" r="24" fill="#fde047" opacity="0.22" />
          <path
            d="M192,34 A20,20 0 1,0 192,74 A14,14 0 1,1 192,34 Z"
            fill="#facc15"
            stroke="#fef9c3"
            strokeWidth="2"
          />
          <circle cx="174" cy="44" r="2.2" fill="#ffffff" />
          <circle cx="204" cy="48" r="2.5" fill="#fef08a" />
          {/* Spinning Red Cappy Hat with expressive eyes */}
          <ellipse cx="182" cy="122" rx="22" ry="7" fill="#ef4444" stroke="#ffffff" strokeWidth="1.5" />
          <path d="M168,121 Q182,102 196,121 Z" fill="#dc2626" />
          <ellipse cx="177" cy="115" rx="3.2" ry="4" fill="#ffffff" />
          <ellipse cx="187" cy="115" rx="3.2" ry="4" fill="#ffffff" />
          <circle cx="178" cy="115.5" r="1.6" fill="#0284c7" />
          <circle cx="188" cy="115.5" r="1.6" fill="#0284c7" />
          {/* Regional Purple Coins */}
          <polygon points="144,132 150,128 156,132 156,139 150,143 144,139" fill="#c084fc" stroke="#f3e8ff" strokeWidth="1.5" />
          <polygon points="218,134 224,130 230,134 230,141 224,145 218,141" fill="#c084fc" stroke="#f3e8ff" strokeWidth="1.5" />
        </>
      );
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
          {/* 3D Perspective Arena Walls */}
          <polygon points="34,154 78,24 242,24 286,154" fill="#0f172a" opacity="0.58" />
          <line x1="78" y1="24" x2="34" y2="154" stroke="#38bdf8" strokeWidth="2.5" opacity="0.7" />
          <line x1="242" y1="24" x2="286" y2="154" stroke="#a855f7" strokeWidth="2.5" opacity="0.7" />
          {/* Beveled 3D Brick Rows with top highlight & side shadow */}
          {[0, 1, 2].map((r) => {
            const topColors = ['#fb7185', '#fbbf24', '#38bdf8'];
            const frontColors = ['#e11d48', '#d97706', '#0284c7'];
            const inset = (2 - r) * 8;
            const rowWidth = 216 - inset * 2;
            const brickW = rowWidth / 5 - 4;
            const startX = 52 + inset;
            const y = 30 + r * 20;
            return [0, 1, 2, 3, 4].map((c) => {
              if (r === 2 && c === 3) return null; // recently shattered brick gap
              const bx = startX + c * (brickW + 4);
              return (
                <g key={`${r}-${c}`}>
                  <rect x={bx} y={y + 3} width={brickW} height="11" rx="2" fill={frontColors[r]} />
                  <rect x={bx} y={y} width={brickW} height="5" rx="2" fill={topColors[r]} opacity="0.95" />
                </g>
              );
            });
          })}
          {/* Shatter Sparks & Ball Motion Trail */}
          <polygon points="190,74 198,66 196,78 206,80 194,84 188,92 186,82 178,78" fill="#fef08a" opacity="0.9" />
          <line x1="154" y1="134" x2="188" y2="82" stroke="#38bdf8" strokeWidth="4" strokeLinecap="round" opacity="0.45" />
          <circle cx="188" cy="82" r="11" fill="#38bdf8" opacity="0.28" />
          <circle cx="188" cy="82" r="6.5" fill="#f8fafc" stroke="#38bdf8" strokeWidth="2" />
          {/* 3D Metallic Paddle */}
          <rect x="108" y="142" width="104" height="12" rx="6" fill="#0284c7" />
          <rect x="110" y="138" width="100" height="8" rx="4" fill="#38bdf8" />
          <rect x="122" y="140" width="76" height="3" rx="1.5" fill="#e0f2fe" opacity="0.9" />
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
          referrerPolicy="no-referrer"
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

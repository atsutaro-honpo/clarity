import React from 'react';
import {
  TUTORIAL_CATEGORIES,
  TUTORIAL_SCENES,
  type TutorialDefinition,
} from '../../games/TutorialScenes';
import { buttonStyle, sectionStyle, sectionTitleStyle } from './editorStyles';

export interface GamesTabProps {
  activeTutorialId: string | null;
  onLoadTutorial: (tutorial: TutorialDefinition) => void;
}

export const GamesTab: React.FC<GamesTabProps> = React.memo(
  ({ activeTutorialId, onLoadTutorial }) => {
    const featured = [
      {
        id: 'open-world-first-game',
        title: '🏔️ 広大な世界で最初の冒険を作ろう',
        badge: '入門おすすめ',
        desc: '山脈と湖の広大マップで、探索・時間帯切替・キャラ編集・パーツ追加を一気に体験できる最初のチュートリアル。',
      },
      {
        id: 'kart-grand-prix',
        title: '🏎️ Blocka Kart GP (12台・3周)',
        badge: '汎用Script + Minimap',
        desc: '汎用 Entity + Custom Script + SplinePath + Minimap で構築した本格カートレース。ルールをそのまま改造可能。',
      },
      {
        id: 'native-blockacraft',
        title: '⛏️ BlockaCraft (Editor版)',
        badge: 'FPS + Voxel',
        desc: 'FPS視点・VoxelBuilder・Hotbar UI で作られたマイクラ風ワールドをエディタ上で編集・プレイします。',
      },
    ] as const;

    return (
      <>
        <div style={sectionStyle}>
          <div style={sectionTitleStyle}>Featured Games &amp; Starter</div>
          {featured.map((item) => {
            const active = activeTutorialId === item.id;
            return (
              <div
                key={item.id}
                style={{
                  background: active ? '#13263d' : '#0f172a',
                  border: `1px solid ${active ? '#38bdf8' : '#334155'}`,
                  borderRadius: 8,
                  padding: 10,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                  <strong style={{ fontSize: 14.5, color: '#f8fafc' }}>{item.title}</strong>
                  <span
                    style={{
                      fontSize: 12,
                      padding: '2px 8px',
                      borderRadius: 999,
                      background: '#1e3a5f',
                      color: '#7dd3fc',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {item.badge}
                  </span>
                </div>
                <div style={{ fontSize: 13, color: '#cbd5e1', lineHeight: 1.5 }}>{item.desc}</div>
                <button
                  type="button"
                  style={buttonStyle(active)}
                  data-help-title={item.title}
                  data-help={item.desc}
                  onClick={() => {
                    const tut = TUTORIAL_SCENES.find((t) => t.id === item.id);
                    if (tut) onLoadTutorial(tut);
                  }}
                >
                  ▶ Launch
                </button>
              </div>
            );
          })}
        </div>

        <div style={sectionStyle}>
          <div style={sectionTitleStyle}>
            作りながら学ぶロードマップ ({TUTORIAL_SCENES.length})
          </div>
          {TUTORIAL_CATEGORIES.map((cat) => {
            const items = TUTORIAL_SCENES.filter((t) => t.category === cat.key);
            if (items.length === 0) return null;
            return (
              <div
                key={cat.key}
                style={{ display: 'flex', flexDirection: 'column', gap: 7, marginTop: 4 }}
              >
                <div
                  style={{
                    borderTop: '1px solid #2b374d',
                    paddingTop: 8,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 2,
                  }}
                >
                  <strong style={{ fontSize: 13.5, color: '#38bdf8' }}>{cat.title}</strong>
                  <span style={{ fontSize: 12, color: '#94a3b8' }}>{cat.subtitle}</span>
                </div>

                {items.map((tut) => {
                  const isCurrent = tut.id === activeTutorialId;
                  return (
                    <div
                      key={tut.id}
                      style={{
                        background: isCurrent ? '#13263d' : '#0f172a',
                        border: `1px solid ${isCurrent ? '#38bdf8' : '#334155'}`,
                        borderRadius: 8,
                        padding: 11,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 7,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                        <strong style={{ fontSize: 14.5, color: '#f8fafc' }}>{tut.title}</strong>
                        <span
                          style={{
                            fontSize: 11.5,
                            padding: '2px 8px',
                            borderRadius: 999,
                            background: '#1e3a5f',
                            color: '#7dd3fc',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {tut.badge}
                        </span>
                      </div>
                      <div style={{ fontSize: 12.5, color: '#6ee7b7', fontWeight: 600 }}>
                        🎯 作れるもの: {tut.goal}
                      </div>
                      <div style={{ fontSize: 13, color: '#e2e8f0', lineHeight: 1.5 }}>
                        {tut.summary}
                      </div>
                      <div style={{ fontSize: 12, color: '#cbd5e1' }}>操作: {tut.controls}</div>
                      <button
                        type="button"
                        style={buttonStyle(isCurrent)}
                        data-help-title={tut.title}
                        data-help={`このチュートリアルを読み込みます：${tut.summary}`}
                        onClick={() => onLoadTutorial(tut)}
                      >
                        {isCurrent ? '✓ 読み込み中（再読込）' : '▶ このチュートリアルを読み込む'}
                      </button>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </>
    );
  }
);

GamesTab.displayName = 'GamesTab';

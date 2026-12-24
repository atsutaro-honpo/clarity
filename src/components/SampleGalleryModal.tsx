import React, { useEffect, useMemo, useState } from 'react';
import type {
  TutorialCategory,
  TutorialDefinition,
} from '../games/TutorialScenes';

export interface SampleGalleryModalProps {
  activeTutorialId: string | null;
  onLoadTutorial: (tutorial: TutorialDefinition, options?: { autoPlay?: boolean }) => void;
  onClose: () => void;
}

interface FeaturedConfig {
  id: string;
  emoji: string;
  title: string;
  tag: string;
  gradient: string;
  border: string;
  accent: string;
  fallbackDesc: string;
}

const FEATURED_GAMES: readonly FeaturedConfig[] = [
  {
    id: 'native-blockacraft',
    emoji: '⛏️',
    title: 'BlockaCraft（広大ワールド）',
    tag: 'マイクラ風 · 羊＆ヤギ',
    gradient: 'linear-gradient(135deg, rgba(21,128,61,0.45) 0%, rgba(14,116,144,0.35) 100%)',
    border: '#22c55e',
    accent: '#86efac',
    fallbackDesc: '川・山脈・村・牧場が広がる広大なボクセル世界。羊や山ヤギが歩き回る中を自由に建築＆採掘できます。',
  },
  {
    id: 'br-battle-royale',
    emoji: '🎯',
    title: 'Blocka Royale',
    tag: 'フォートナイト風バトロワ',
    gradient: 'linear-gradient(135deg, rgba(126,34,206,0.5) 0%, rgba(37,99,235,0.42) 100%)',
    border: '#a855f7',
    accent: '#e9d5ff',
    fallbackDesc: '空飛ぶバトルバス、紫ストーム、ルートラマ、時計塔、建築＆BOT戦まで揃った本格フォートナイト風サンプル。',
  },
  {
    id: 'kart-grand-prix',
    emoji: '🏎️',
    title: 'Blocka Kart GP',
    tag: '12台 · 3周レース',
    gradient: 'linear-gradient(135deg, rgba(220,38,38,0.42) 0%, rgba(234,179,8,0.32) 100%)',
    border: '#f59e0b',
    accent: '#fde68a',
    fallbackDesc: 'スプラインコースとミニマップ・Pythonスクリプトで作られた12台対戦カートレースゲーム。',
  },
  {
    id: 'open-world-first-game',
    emoji: '🏔️',
    title: '広大な世界で最初の冒険',
    tag: '入門おすすめ',
    gradient: 'linear-gradient(135deg, rgba(2,132,199,0.42) 0%, rgba(16,185,129,0.32) 100%)',
    border: '#38bdf8',
    accent: '#bae6fd',
    fallbackDesc: '雪冠の山々と湖を舞台に、探索・時間帯切替・キャラ改造・アイテム配置を 2 分で体験できます。',
  },
];

type CategoryFilter = 'all' | TutorialCategory;

const FILTER_OPTIONS: ReadonlyArray<{ key: CategoryFilter; label: string }> = [
  { key: 'all', label: 'すべて' },
  { key: 'starter', label: 'STEP 1 入門' },
  { key: 'gimmick', label: 'STEP 2 ギミック' },
  { key: 'design', label: 'STEP 3 ゲーム構造' },
  { key: 'script', label: 'STEP 4 Script/ゲーム' },
];

export const SampleGalleryModal: React.FC<SampleGalleryModalProps> = ({
  activeTutorialId,
  onLoadTutorial,
  onClose,
}) => {
  const [tutorials, setTutorials] = useState<readonly TutorialDefinition[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    let mounted = true;
    import('../games/TutorialScenes')
      .then((mod) => {
        if (mounted) {
          setTutorials(mod.TUTORIAL_SCENES);
        }
      })
      .catch((err) => {
        console.error('Failed to load TutorialScenes:', err);
        if (mounted) {
          setLoadError('サンプル一覧の読み込みに失敗しました。');
        }
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const filtered = useMemo(() => {
    if (!tutorials) return [];
    const q = query.trim().toLowerCase();
    return tutorials.filter((tut) => {
      if (filter !== 'all' && tut.category !== filter) return false;
      if (!q) return true;
      return (
        tut.title.toLowerCase().includes(q) ||
        tut.summary.toLowerCase().includes(q) ||
        tut.goal.toLowerCase().includes(q) ||
        tut.badge.toLowerCase().includes(q)
      );
    });
  }, [tutorials, filter, query]);

  return (
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="ゲーム・サンプル一覧"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 60,
        background: 'rgba(2, 6, 23, 0.78)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 'max(12px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) max(12px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left))',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(1060px, 100%)',
          maxHeight: '100%',
          background: '#0f172a',
          border: '1px solid rgba(129, 140, 248, 0.55)',
          borderRadius: 14,
          boxShadow: '0 26px 70px rgba(0, 0, 0, 0.72)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          color: '#f1f5f9',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
            padding: '12px 16px',
            background: 'linear-gradient(90deg, #111827 0%, #1e1b4b 100%)',
            borderBottom: '1px solid #312e81',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <span style={{ fontSize: 22 }}>🎮</span>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <strong style={{ fontSize: 16.5, color: '#e0e7ff', letterSpacing: 0.2 }}>
                ゲーム・サンプル一覧
              </strong>
              <span style={{ fontSize: 12, color: '#a5b4fc' }}>
                そのまま遊ぶことも、エディタで開いて改造することもできます
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '7px 13px',
              borderRadius: 8,
              border: '1px solid #475569',
              background: '#1e293b',
              color: '#f8fafc',
              fontSize: 13,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            ✕ 閉じる
          </button>
        </div>

        {/* Scrollable Content */}
        <div
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: 'auto',
            padding: 16,
            display: 'flex',
            flexDirection: 'column',
            gap: 20,
          }}
        >
          {loadError ? (
            <div
              style={{
                padding: 20,
                borderRadius: 10,
                background: 'rgba(153, 27, 27, 0.25)',
                border: '1px solid #ef4444',
                color: '#fecaca',
                fontSize: 13.5,
              }}
            >
              {loadError}
            </div>
          ) : !tutorials ? (
            <div
              style={{
                padding: 36,
                textAlign: 'center',
                color: '#94a3b8',
                fontSize: 14,
              }}
            >
              ゲーム・サンプル一覧を読み込み中...
            </div>
          ) : (
            <>
              {/* Hero Featured Section */}
              <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                  <h3 style={{ margin: 0, fontSize: 15, color: '#f8fafc', fontWeight: 800 }}>
                    ⭐ おすすめゲーム — すぐ遊べる！
                  </h3>
                  <span style={{ fontSize: 12, color: '#94a3b8' }}>
                    ワンタップでフルスクリーンプレイ or 編集スタート
                  </span>
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(235px, 1fr))',
                    gap: 12,
                  }}
                >
                  {FEATURED_GAMES.map((feat) => {
                    const tut = tutorials.find((t) => t.id === feat.id);
                    if (!tut) return null;
                    const isActive = activeTutorialId === tut.id;
                    return (
                      <div
                        key={feat.id}
                        style={{
                          background: feat.gradient,
                          border: `1px solid ${isActive ? '#38bdf8' : feat.border}`,
                          borderRadius: 12,
                          padding: 13,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 8,
                          boxShadow: isActive ? '0 0 0 2px rgba(56,189,248,0.45)' : '0 8px 22px rgba(0,0,0,0.28)',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                          <span style={{ fontSize: 28, lineHeight: 1 }}>{feat.emoji}</span>
                          <span
                            style={{
                              fontSize: 11,
                              fontWeight: 700,
                              padding: '2px 8px',
                              borderRadius: 999,
                              background: 'rgba(15, 23, 42, 0.72)',
                              color: feat.accent,
                              border: `1px solid ${feat.border}`,
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {feat.tag}
                          </span>
                        </div>
                        <strong style={{ fontSize: 15, color: '#f8fafc', lineHeight: 1.3 }}>
                          {feat.title}
                        </strong>
                        <p
                          style={{
                            margin: 0,
                            fontSize: 12.5,
                            color: '#e2e8f0',
                            lineHeight: 1.48,
                            flex: 1,
                            display: '-webkit-box',
                            WebkitLineClamp: 5,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                          }}
                        >
                          {tut.summary || feat.fallbackDesc}
                        </p>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginTop: 2 }}>
                          <button
                            type="button"
                            onClick={() => onLoadTutorial(tut, { autoPlay: true })}
                            style={{
                              padding: '8px 6px',
                              borderRadius: 8,
                              border: '1px solid #34d399',
                              background: '#059669',
                              color: '#ffffff',
                              fontSize: 12.5,
                              fontWeight: 800,
                              cursor: 'pointer',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            ▶ すぐ遊ぶ
                          </button>
                          <button
                            type="button"
                            onClick={() => onLoadTutorial(tut, { autoPlay: false })}
                            style={{
                              padding: '8px 6px',
                              borderRadius: 8,
                              border: '1px solid rgba(226, 232, 240, 0.38)',
                              background: 'rgba(15, 23, 42, 0.78)',
                              color: '#e2e8f0',
                              fontSize: 12,
                              fontWeight: 700,
                              cursor: 'pointer',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            🛠️ 編集で開く
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* All 24 Samples Section */}
              <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div
                  style={{
                    borderTop: '1px solid #1e293b',
                    paddingTop: 14,
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                  }}
                >
                  <h3 style={{ margin: 0, fontSize: 15, color: '#f8fafc', fontWeight: 800 }}>
                    📚 すべてのサンプル ({filtered.length} / {tutorials.length})
                  </h3>
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="キーワードで検索（例: マイクラ、カート、光）"
                    style={{
                      width: 'min(290px, 100%)',
                      padding: '7px 11px',
                      borderRadius: 8,
                      border: '1px solid #334155',
                      background: '#0b1120',
                      color: '#f8fafc',
                      fontSize: 12.5,
                      outline: 'none',
                    }}
                  />
                </div>

                {/* Category Filter Tabs */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {FILTER_OPTIONS.map((opt) => {
                    const active = filter === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setFilter(opt.key)}
                        style={{
                          padding: '6px 12px',
                          borderRadius: 999,
                          border: `1px solid ${active ? '#818cf8' : '#334155'}`,
                          background: active ? '#312e81' : '#1e293b',
                          color: active ? '#e0e7ff' : '#cbd5e1',
                          fontSize: 12.5,
                          fontWeight: active ? 700 : 600,
                          cursor: 'pointer',
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                {filtered.length === 0 ? (
                  <div
                    style={{
                      padding: 24,
                      borderRadius: 10,
                      border: '1px dashed #334155',
                      color: '#94a3b8',
                      textAlign: 'center',
                      fontSize: 13,
                    }}
                  >
                    条件に一致するサンプルがありません。
                  </div>
                ) : (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
                      gap: 10,
                    }}
                  >
                    {filtered.map((tut) => {
                      const isCurrent = tut.id === activeTutorialId;
                      return (
                        <div
                          key={tut.id}
                          style={{
                            background: isCurrent ? '#13263d' : '#111827',
                            border: `1px solid ${isCurrent ? '#38bdf8' : '#263145'}`,
                            borderRadius: 10,
                            padding: 12,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 6,
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
                            <strong style={{ fontSize: 13.5, color: '#f8fafc', lineHeight: 1.35 }}>
                              {tut.title}
                            </strong>
                            <span
                              style={{
                                fontSize: 10.5,
                                fontWeight: 700,
                                padding: '2px 7px',
                                borderRadius: 999,
                                background: '#1e293b',
                                color: '#7dd3fc',
                                border: '1px solid #334155',
                                whiteSpace: 'nowrap',
                                flexShrink: 0,
                              }}
                            >
                              {tut.badge}
                            </span>
                          </div>
                          <div style={{ fontSize: 11.5, color: '#6ee7b7', fontWeight: 600 }}>
                            🎯 {tut.goal}
                          </div>
                          <div style={{ fontSize: 12, color: '#cbd5e1', lineHeight: 1.45, flex: 1 }}>
                            {tut.summary}
                          </div>
                          <div style={{ fontSize: 11, color: '#94a3b8', lineHeight: 1.35 }}>
                            操作: {tut.controls}
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginTop: 4 }}>
                            <button
                              type="button"
                              onClick={() => onLoadTutorial(tut, { autoPlay: true })}
                              style={{
                                padding: '7px 6px',
                                borderRadius: 7,
                                border: '1px solid #10b981',
                                background: '#047857',
                                color: '#ffffff',
                                fontSize: 12,
                                fontWeight: 700,
                                cursor: 'pointer',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              ▶ すぐ遊ぶ
                            </button>
                            <button
                              type="button"
                              onClick={() => onLoadTutorial(tut, { autoPlay: false })}
                              style={{
                                padding: '7px 6px',
                                borderRadius: 7,
                                border: `1px solid ${isCurrent ? '#38bdf8' : '#334155'}`,
                                background: isCurrent ? '#0c4a6e' : '#1e293b',
                                color: '#e2e8f0',
                                fontSize: 12,
                                fontWeight: 600,
                                cursor: 'pointer',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {isCurrent ? '✓ 編集で再読込' : '🛠️ 編集で開く'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

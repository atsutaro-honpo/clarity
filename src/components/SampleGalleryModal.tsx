import React, { useEffect, useMemo, useState } from 'react';
import {
  isPythonWorkerPlayModeEnabled,
  preloadPythonRuntime,
  preloadPythonWorker,
} from '../engine';
import type {
  TutorialCategory,
  TutorialDefinition,
} from '../games/TutorialScenes';
import { SampleThumbnail } from './SampleThumbnails';

export interface SampleGalleryModalProps {
  activeTutorialId: string | null;
  onLoadTutorial: (tutorial: TutorialDefinition, options?: { autoPlay?: boolean; playOnly?: boolean }) => void;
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
    id: 'blocka-warriors',
    emoji: '⚔️',
    title: 'Blocka Warriors（ゼルダ無双風）',
    tag: 'ゼルダ無双風 · 群戦/無双乱舞/拠点制圧',
    gradient: 'linear-gradient(135deg, rgba(185,28,28,0.56) 0%, rgba(202,138,4,0.44) 100%)',
    border: '#f59e0b',
    accent: '#fde047',
    fallbackDesc:
      '岩・草木・小さい家のある広大なハイラル戦場で、3頭身勇者が大量の魔物兵を一騎当千！コンボ・強攻撃・無双乱舞・拠点制圧＆士気・ウィークポイントスマッシュ・戦況ミニマップを収録。',
  },
  {
    id: 'blocka-ocarina',
    emoji: '🗡️',
    title: 'Blocka Ocarina（時のオカリナ風）',
    tag: 'Switch 2版風 · オカリナ/Z注目/ボス戦',
    gradient: 'linear-gradient(135deg, rgba(21,128,61,0.52) 0%, rgba(202,138,4,0.4) 100%)',
    border: '#10b981',
    accent: '#fde047',
    fallbackDesc:
      'Switch 2 版『時のオカリナ』風の3D冒険！Z注目＆妖精・オカリナ演奏（昼⇄夜／時の扉解放）・マスターソード抜剣・甲殻魔獣ゴーマ戦＆万魔殿を収録。',
  },
  {
    id: 'blocka-odyssey',
    emoji: '🎩',
    title: 'Blocka Odyssey（箱庭アクション）',
    tag: 'オデッセイ風 · 帽子/変身/2D土管',
    gradient: 'linear-gradient(135deg, rgba(220,38,38,0.48) 0%, rgba(234,179,8,0.36) 100%)',
    border: '#ef4444',
    accent: '#fde047',
    fallbackDesc:
      '赤い飛行船オデッセイ号の待つ箱庭王国で、3段ジャンプ・帽子投げ＆踏み台・カエル変身・2Dドット風壁土管を駆使してパワームーン6個を集める本格3Dアクション！',
  },
  {
    id: 'native-blockacraft',
    emoji: '⛏️',
    title: 'BlockaCraft（広大ワールド）',
    tag: 'マイクラ風 · 町/洞窟/要塞/骸骨',
    gradient: 'linear-gradient(135deg, rgba(21,128,61,0.45) 0%, rgba(14,116,144,0.35) 100%)',
    border: '#22c55e',
    accent: '#86efac',
    fallbackDesc:
      '20種ブロックで築かれた町・鉱石洞窟・黒曜石ポータルの要塞を冒険！骸骨兵やスケルトンロードと剣で戦いながら自由に採掘・建築できます。',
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
    fallbackDesc: 'ヤシの木とヨットが浮かぶ地中海リゾート海岸を舞台に、本格レーシングカート12台と虹色アイテム・ドリフト演出で戦う3周グランプリ！',
  },
];

type CategoryFilter = 'all' | TutorialCategory;

const FILTER_OPTIONS: ReadonlyArray<{ key: CategoryFilter; label: string }> = [
  { key: 'all', label: 'すべて' },
  { key: 'starter', label: 'STEP 1 入門' },
  { key: 'design', label: 'STEP 2 ゲーム構造' },
  { key: 'script', label: 'STEP 3 本格ゲーム / Script' },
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

  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (isPythonWorkerPlayModeEnabled()) {
      void preloadPythonWorker().catch(() => {});
    } else {
      void preloadPythonRuntime().catch(() => {});
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    const loadWithRetry = async () => {
      let lastErr: unknown;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const mod = await import('../games/TutorialScenes');
          if (mounted) {
            setLoadError(null);
            setTutorials(mod.TUTORIAL_SCENES);
          }
          return;
        } catch (err) {
          lastErr = err;
          if (attempt < 2) {
            await new Promise<void>((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
          }
        }
      }
      console.error('Failed to load TutorialScenes:', lastErr);
      if (mounted) {
        setLoadError('サンプル一覧の読み込みに失敗しました。再試行またはページ再読込をお試しください。');
      }
    };
    void loadWithRetry();
    return () => {
      mounted = false;
    };
  }, [reloadToken]);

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
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                flexWrap: 'wrap',
              }}
            >
              <span>{loadError}</span>
              <button
                type="button"
                onClick={() => {
                  setLoadError(null);
                  setReloadToken((n) => n + 1);
                }}
                style={{
                  padding: '6px 12px',
                  borderRadius: 8,
                  border: '1px solid #34d399',
                  background: '#059669',
                  color: '#ffffff',
                  fontSize: 12.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                🔄 再試行
              </button>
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
                        <SampleThumbnail
                          tutorialId={feat.id}
                          title={feat.title}
                          height={122}
                          badge={feat.tag}
                          accent={feat.accent}
                        />
                        <strong style={{ fontSize: 15, color: '#f8fafc', lineHeight: 1.3 }}>
                          {feat.emoji} {feat.title}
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
                            onClick={() => onLoadTutorial(tut, { autoPlay: true, playOnly: true })}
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

              {/* Curated Samples Section */}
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
                    📚 厳選サンプル一覧 ({filtered.length} / {tutorials.length})
                  </h3>
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="キーワードで検索（例: オデッセイ、マイクラ、カート）"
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
                          <SampleThumbnail
                            tutorialId={tut.id}
                            title={tut.title}
                            height={88}
                            badge={tut.badge}
                          />
                          <strong style={{ fontSize: 13.5, color: '#f8fafc', lineHeight: 1.35 }}>
                            {tut.title}
                          </strong>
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
                              onClick={() => onLoadTutorial(tut, { autoPlay: true, playOnly: true })}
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

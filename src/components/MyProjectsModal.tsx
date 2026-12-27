import React, { useCallback, useEffect, useState } from 'react';
import { formatAutosaveTime } from '../utils/autosave';
import {
  deleteMyProject,
  duplicateMyProject,
  listMyProjects,
  renameMyProject,
  type SavedProjectRecord,
} from '../utils/myProjects';

export interface MyProjectsModalProps {
  activeProjectId: string | null;
  defaultProjectName: string;
  onSaveProject: (name: string, overwriteId?: string) => Promise<SavedProjectRecord | null>;
  onLoadProject: (record: SavedProjectRecord, options?: { autoPlay?: boolean }) => void;
  onClose: () => void;
}

export const MyProjectsModal: React.FC<MyProjectsModalProps> = ({
  activeProjectId,
  defaultProjectName,
  onSaveProject,
  onLoadProject,
  onClose,
}) => {
  const [projects, setProjects] = useState<SavedProjectRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [nameInput, setNameInput] = useState(defaultProjectName);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const list = await listMyProjects();
      setProjects(list);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    setNameInput(defaultProjectName);
  }, [defaultProjectName]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (editingId) {
          setEditingId(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editingId, onClose]);

  const hasActiveRecord =
    activeProjectId !== null && projects.some((p) => p.id === activeProjectId);

  const handleSave = async (overwriteId?: string) => {
    if (saving) return;
    setSaving(true);
    setStatusMessage(null);
    try {
      const saved = await onSaveProject(nameInput, overwriteId);
      if (saved) {
        setStatusMessage(
          overwriteId
            ? `「${saved.name}」を上書き保存しました`
            : `「${saved.name}」を新規保存しました`
        );
        await refresh();
      } else {
        setStatusMessage('保存に失敗しました');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRenameSubmit = async (id: string) => {
    const trimmed = editingName.trim();
    if (!trimmed) {
      setEditingId(null);
      return;
    }
    const updated = await renameMyProject(id, trimmed);
    setEditingId(null);
    if (updated) {
      setStatusMessage(`「${updated.name}」に名前を変更しました`);
      await refresh();
    }
  };

  const handleDuplicate = async (id: string) => {
    const copy = await duplicateMyProject(id);
    if (copy) {
      setStatusMessage(`「${copy.name}」を作成しました`);
      await refresh();
    }
  };

  const handleDelete = async (record: SavedProjectRecord) => {
    if (
      typeof window !== 'undefined' &&
      !window.confirm(`「${record.name}」を削除しますか？`)
    ) {
      return;
    }
    const ok = await deleteMyProject(record.id);
    if (ok) {
      setStatusMessage(`「${record.name}」を削除しました`);
      await refresh();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="マイプロジェクト"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 80,
        background: 'rgba(2, 6, 23, 0.78)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <div
        style={{
          width: 'min(960px, 100%)',
          maxHeight: 'min(86vh, 760px)',
          background: 'linear-gradient(180deg, #0f172a 0%, #090d16 100%)',
          border: '1px solid rgba(56, 189, 248, 0.3)',
          borderRadius: 14,
          boxShadow: '0 24px 64px rgba(0,0,0,0.65)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          color: '#f8fafc',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '14px 18px',
            borderBottom: '1px solid rgba(148,163,184,0.18)',
          }}
        >
          <div>
            <div style={{ fontSize: 18, fontWeight: 800 }}>
              💾 マイプロジェクト（{projects.length}）
            </div>
            <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>
              改造したワールドをサムネイル付きで複数保存・いつでも再開できます
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'rgba(30,41,59,0.85)',
              color: '#cbd5e1',
              border: '1px solid #334155',
              borderRadius: 8,
              padding: '6px 12px',
              cursor: 'pointer',
              fontWeight: 700,
            }}
          >
            閉じる (Esc)
          </button>
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 8,
            padding: '12px 18px',
            background: 'rgba(15, 23, 42, 0.72)',
            borderBottom: '1px solid rgba(148,163,184,0.14)',
            alignItems: 'center',
          }}
        >
          <input
            type="text"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            placeholder="プロジェクト名を入力..."
            style={{
              flex: '1 1 220px',
              background: '#020617',
              border: '1px solid #334155',
              borderRadius: 8,
              color: '#f8fafc',
              padding: '8px 12px',
              fontSize: 13,
            }}
          />
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave(undefined)}
            style={{
              background: '#0284c7',
              border: '1px solid #38bdf8',
              borderRadius: 8,
              color: '#ffffff',
              padding: '8px 14px',
              fontSize: 13,
              fontWeight: 700,
              cursor: saving ? 'wait' : 'pointer',
              opacity: saving ? 0.65 : 1,
            }}
          >
            💾 新規保存
          </button>
          {hasActiveRecord && activeProjectId && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave(activeProjectId)}
              style={{
                background: '#065f46',
                border: '1px solid #34d399',
                borderRadius: 8,
                color: '#ecfdf5',
                padding: '8px 14px',
                fontSize: 13,
                fontWeight: 700,
                cursor: saving ? 'wait' : 'pointer',
                opacity: saving ? 0.65 : 1,
              }}
            >
              ⬆️ 上書き保存
            </button>
          )}
          {statusMessage && (
            <span style={{ fontSize: 12, color: '#7dd3fc', fontWeight: 600 }}>
              {statusMessage}
            </span>
          )}
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: 18 }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: 48, color: '#94a3b8' }}>
              読み込み中...
            </div>
          ) : projects.length === 0 ? (
            <div
              style={{
                textAlign: 'center',
                padding: '52px 24px',
                color: '#94a3b8',
                border: '1px dashed rgba(148,163,184,0.28)',
                borderRadius: 12,
                background: 'rgba(15,23,42,0.45)',
              }}
            >
              <div style={{ fontSize: 32, marginBottom: 8 }}>🌍</div>
              <div style={{ fontSize: 14, fontWeight: 700, color: '#e2e8f0' }}>
                まだ保存されたプロジェクトがありません
              </div>
              <div style={{ fontSize: 12, marginTop: 4 }}>
                上の「💾 新規保存」ボタンから、現在のワールドをサムネイル付きで保存できます。
              </div>
            </div>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))',
                gap: 14,
              }}
            >
              {projects.map((record) => {
                const isActive = record.id === activeProjectId;
                const isEditing = editingId === record.id;
                return (
                  <div
                    key={record.id}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      borderRadius: 12,
                      overflow: 'hidden',
                      background: 'rgba(15, 23, 42, 0.88)',
                      border: `1px solid ${isActive ? '#38bdf8' : 'rgba(148,163,184,0.2)'}`,
                      boxShadow: isActive ? '0 0 0 1px rgba(56,189,248,0.35)' : 'none',
                    }}
                  >
                    <div
                      style={{
                        position: 'relative',
                        width: '100%',
                        aspectRatio: '16 / 9',
                        background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        overflow: 'hidden',
                      }}
                    >
                      {record.thumbnailDataUrl ? (
                        <img
                          src={record.thumbnailDataUrl}
                          alt={record.name}
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      ) : (
                        <span style={{ fontSize: 34, opacity: 0.7 }}>🌍</span>
                      )}
                      {isActive && (
                        <span
                          style={{
                            position: 'absolute',
                            top: 8,
                            left: 8,
                            padding: '2px 8px',
                            borderRadius: 999,
                            background: 'rgba(2, 132, 199, 0.92)',
                            color: '#ffffff',
                            fontSize: 10,
                            fontWeight: 800,
                          }}
                        >
                          編集中
                        </span>
                      )}
                      <span
                        style={{
                          position: 'absolute',
                          bottom: 8,
                          right: 8,
                          padding: '2px 7px',
                          borderRadius: 6,
                          background: 'rgba(2, 6, 23, 0.78)',
                          color: '#e2e8f0',
                          fontSize: 10,
                          fontWeight: 700,
                        }}
                      >
                        {record.entityCount} オブジェクト
                      </span>
                    </div>

                    <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {isEditing ? (
                        <div style={{ display: 'flex', gap: 4 }}>
                          <input
                            type="text"
                            autoFocus
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void handleRenameSubmit(record.id);
                            }}
                            style={{
                              flex: 1,
                              background: '#020617',
                              border: '1px solid #38bdf8',
                              borderRadius: 6,
                              color: '#f8fafc',
                              padding: '4px 8px',
                              fontSize: 12,
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => void handleRenameSubmit(record.id)}
                            style={{
                              background: '#0284c7',
                              border: 'none',
                              borderRadius: 6,
                              color: '#fff',
                              padding: '4px 8px',
                              fontSize: 11,
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            保存
                          </button>
                        </div>
                      ) : (
                        <div>
                          <div
                            style={{
                              fontSize: 14,
                              fontWeight: 800,
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                            title={record.name}
                          >
                            {record.name}
                          </div>
                          <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>
                            更新: {formatAutosaveTime(record.updatedAt)}
                          </div>
                        </div>
                      )}

                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          onClick={() => onLoadProject(record, { autoPlay: false })}
                          style={{
                            flex: 1,
                            background: '#1e293b',
                            border: '1px solid #475569',
                            borderRadius: 7,
                            color: '#f8fafc',
                            padding: '6px 8px',
                            fontSize: 12,
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          ▶ 編集で開く
                        </button>
                        <button
                          type="button"
                          onClick={() => onLoadProject(record, { autoPlay: true })}
                          style={{
                            flex: 1,
                            background: '#166534',
                            border: '1px solid #22c55e',
                            borderRadius: 7,
                            color: '#dcfce7',
                            padding: '6px 8px',
                            fontSize: 12,
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          🎮 すぐ遊ぶ
                        </button>
                      </div>

                      <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          title="複製"
                          onClick={() => void handleDuplicate(record.id)}
                          style={{
                            background: 'rgba(30,41,59,0.75)',
                            border: '1px solid #334155',
                            borderRadius: 6,
                            color: '#cbd5e1',
                            padding: '4px 8px',
                            fontSize: 11,
                            cursor: 'pointer',
                          }}
                        >
                          📋 複製
                        </button>
                        <button
                          type="button"
                          title="名前変更"
                          onClick={() => {
                            setEditingId(record.id);
                            setEditingName(record.name);
                          }}
                          style={{
                            background: 'rgba(30,41,59,0.75)',
                            border: '1px solid #334155',
                            borderRadius: 6,
                            color: '#cbd5e1',
                            padding: '4px 8px',
                            fontSize: 11,
                            cursor: 'pointer',
                          }}
                        >
                          ✏️
                        </button>
                        <button
                          type="button"
                          title="削除"
                          onClick={() => void handleDelete(record)}
                          style={{
                            background: 'rgba(127,29,29,0.4)',
                            border: '1px solid rgba(239,68,68,0.45)',
                            borderRadius: 6,
                            color: '#fca5a5',
                            padding: '4px 8px',
                            fontSize: 11,
                            cursor: 'pointer',
                          }}
                        >
                          🗑️
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

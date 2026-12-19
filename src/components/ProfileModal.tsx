import { useEffect, useState } from 'react';
import { UserCheck, X } from 'lucide-react';

interface ProfileModalProps {
  isOpen: boolean;
  currentName: string;
  isFirstVisitPrompt: boolean;
  onSave: (name: string) => void;
  onSkip: () => void;
  onClose: () => void;
}

export function ProfileModal({
  isOpen,
  currentName,
  isFirstVisitPrompt,
  onSave,
  onSkip,
  onClose,
}: ProfileModalProps) {
  const [nameInput, setNameInput] = useState(currentName);

  useEffect(() => {
    if (isOpen) {
      setNameInput(currentName);
    }
  }, [isOpen, currentName]);

  useEffect(() => {
    if (!isOpen || isFirstVisitPrompt) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isFirstVisitPrompt, onClose]);

  if (!isOpen) return null;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed) return;
    onSave(trimmed);
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isFirstVisitPrompt) {
          onClose();
        }
      }}
    >
      <div className="modal-panel narrow">
        <div className="modal-header">
          <h2 id="profile-modal-title">職員番号の設定</h2>
          {!isFirstVisitPrompt && (
            <button
              type="button"
              className="icon-btn"
              onClick={onClose}
              aria-label="モーダルを閉じる"
            >
              <X size={18} />
            </button>
          )}
        </div>

        <form className="modal-body" onSubmit={handleSubmit}>
          <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
            部署内の学習進捗を把握するため、職員番号を入力してください（氏名の入力は不要です）。いつでも画面右上のボタンから変更できます。
          </p>

          <div>
            <label
              htmlFor="portal-user-name"
              style={{
                display: 'block',
                fontSize: '0.84rem',
                fontWeight: 600,
                marginBottom: 6,
              }}
            >
              職員番号
            </label>
            <input
              id="portal-user-name"
              type="text"
              className="text-input"
              placeholder="例: 12345"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              maxLength={20}
              autoFocus
            />
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            {isFirstVisitPrompt ? (
              <button type="button" className="btn-secondary" onClick={onSkip}>
                今はスキップ
              </button>
            ) : (
              <button type="button" className="btn-secondary" onClick={onClose}>
                キャンセル
              </button>
            )}
            <button
              type="submit"
              className="btn-primary"
              disabled={nameInput.trim() === ''}
            >
              <UserCheck size={16} />
              保存してはじめる
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

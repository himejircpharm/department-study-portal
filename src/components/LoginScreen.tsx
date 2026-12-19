import { useEffect, useState } from 'react';
import { BookOpen, LockKeyhole, LogIn, Moon, Sun } from 'lucide-react';
import type { PortalConfig, ThemeMode } from '../types/portal';
import { isValidStaffId, normalizeStaffId } from '../utils/auth';

interface LoginScreenProps {
  config: PortalConfig;
  theme: ThemeMode;
  initialStaffId?: string;
  externalError?: string | null;
  retryAfterUntil?: number | null;
  submitting: boolean;
  onToggleTheme: () => void;
  onLogin: (staffId: string) => void;
}

export function LoginScreen({
  config,
  theme,
  initialStaffId = '',
  externalError = null,
  retryAfterUntil = null,
  submitting,
  onToggleTheme,
  onLogin,
}: LoginScreenProps) {
  const [input, setInput] = useState(initialStaffId);
  const [localError, setLocalError] = useState<string | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(() =>
    retryAfterUntil ? Math.max(0, Math.ceil((retryAfterUntil - Date.now()) / 1000)) : 0,
  );

  useEffect(() => {
    if (!retryAfterUntil) {
      setRemainingSeconds(0);
      return;
    }

    const updateRemaining = () => {
      const next = Math.max(0, Math.ceil((retryAfterUntil - Date.now()) / 1000));
      setRemainingSeconds(next);
      return next;
    };

    if (updateRemaining() === 0) {
      return;
    }

    const timer = window.setInterval(() => {
      if (updateRemaining() === 0) {
        window.clearInterval(timer);
      }
    }, 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, [retryAfterUntil]);

  const isLocked = remainingSeconds > 0;
  const errorMessage = localError ?? externalError;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isLocked) return;
    const normalized = normalizeStaffId(input);
    if (!isValidStaffId(normalized)) {
      setLocalError('職員番号は6桁の数字で入力してください。');
      return;
    }
    setLocalError(null);
    onLogin(normalized);
  }

  return (
    <div className="app-shell login-shell">
      <div className="login-top-bar">
        <button
          type="button"
          className="icon-btn"
          onClick={onToggleTheme}
          aria-label={
            theme === 'light'
              ? 'ダークモードに切り替え'
              : 'ライトモードに切り替え'
          }
          title={
            theme === 'light'
              ? 'ダークモードに切り替え'
              : 'ライトモードに切り替え'
          }
        >
          {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
          <span className="icon-btn-label">
            {theme === 'light' ? 'ダーク' : 'ライト'}
          </span>
        </button>
      </div>

      <main className="login-main">
        <section className="login-card" aria-labelledby="login-title">
          <div className="login-brand">
            <div className="brand-icon" aria-hidden="true">
              <BookOpen size={20} />
            </div>
            <div>
              <h1 id="login-title" className="login-title">
                <span>{config.siteTitle}</span>
                {config.departmentName && (
                  <span className="dept-badge">{config.departmentName}</span>
                )}
              </h1>
              <p className="login-subtitle">{config.siteDescription}</p>
            </div>
          </div>

          <div className="login-notice">
            <LockKeyhole size={16} />
            <span>
              部内メンバー専用ポータルです。登録済みの6桁の職員番号を入力してアクセスしてください。
            </span>
          </div>

          <form className="login-form" onSubmit={handleSubmit} noValidate>
            <div>
              <label htmlFor="staff-id-input" className="login-label">
                職員番号（6桁の数字）
              </label>
              <input
                id="staff-id-input"
                type="text"
                inputMode="numeric"
                autoComplete="username"
                className="text-input login-input"
                placeholder="例: 012345"
                maxLength={6}
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  if (localError) setLocalError(null);
                }}
                disabled={submitting}
                autoFocus
              />
            </div>

            {errorMessage && (
              <div className="login-error" role="alert">
                {errorMessage}
              </div>
            )}

            {isLocked && (
              <div className="login-lockout-timer" role="status">
                ロック解除まであと {remainingSeconds} 秒
              </div>
            )}

            <button
              type="submit"
              className="btn-primary login-submit-btn"
              disabled={submitting || isLocked || input.trim() === ''}
            >
              <LogIn size={16} />
              <span>
                {submitting
                  ? '認証中...'
                  : isLocked
                    ? `ロック中（${remainingSeconds}秒）`
                    : 'ログイン'}
              </span>
            </button>
          </form>

          <p className="login-help">
            ログインできない場合は、管理担当者へ職員番号の登録状況をご確認ください。
          </p>
        </section>
      </main>
    </div>
  );
}

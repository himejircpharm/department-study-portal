import { BookOpen, Download, LogOut, Moon, Sun, User } from 'lucide-react';
import type { PortalConfig, ThemeMode } from '../types/portal';

interface HeaderProps {
  config: PortalConfig;
  theme: ThemeMode;
  userName: string;
  authRequired?: boolean;
  onToggleTheme: () => void;
  onOpenBackup: () => void;
  onOpenProfile: () => void;
  onLogout?: () => void;
}

export function Header({
  config,
  theme,
  userName,
  authRequired = false,
  onToggleTheme,
  onOpenBackup,
  onOpenProfile,
  onLogout,
}: HeaderProps) {
  return (
    <header className="site-header">
      <div className="container header-inner">
        <div className="brand-area">
          <div className="brand-icon" aria-hidden="true">
            <BookOpen size={20} />
          </div>
          <div className="brand-text">
            <h1>
              <span>{config.siteTitle}</span>
              {config.departmentName && (
                <span className="dept-badge">{config.departmentName}</span>
              )}
            </h1>
            <p>{config.siteDescription}</p>
          </div>
        </div>

        <div className="header-actions">
          {authRequired ? (
            <>
              <span className="icon-btn" title="ログイン中の職員番号">
                <User size={16} />
                <span className="icon-btn-label">
                  職員番号: {userName}
                </span>
              </span>
              {onLogout && (
                <button
                  type="button"
                  className="icon-btn"
                  onClick={onLogout}
                  title="ログアウト"
                >
                  <LogOut size={16} />
                  <span className="icon-btn-label">ログアウト</span>
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              className="icon-btn"
              onClick={onOpenProfile}
              title="職員番号を設定・変更"
            >
              <User size={16} />
              <span className="icon-btn-label">
                {userName ? `職員番号: ${userName}` : '職員番号を設定'}
              </span>
            </button>
          )}
          <button
            type="button"
            className="icon-btn"
            onClick={onOpenBackup}
            title="視聴履歴・メモのバックアップ"
          >
            <Download size={16} />
            <span className="icon-btn-label">進捗バックアップ</span>
          </button>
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
      </div>
    </header>
  );
}

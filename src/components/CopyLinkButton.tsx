import { useEffect, useRef, useState } from 'react';
import { Check, Link2 } from 'lucide-react';

interface CopyLinkButtonProps {
  url: string;
  label?: string;
  copiedLabel?: string;
  ariaLabel?: string;
  variant?: 'secondary' | 'ghost';
  size?: 'sm' | 'md';
}

let lastAnnouncedMessage = '';

function legacyCopyText(text: string): boolean {
  const previousFocus =
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
  const field = Object.assign(document.createElement('textarea'), {
    value: text,
  });
  field.setAttribute('readonly', '');
  field.style.cssText = 'position:fixed;inset-block-start:0;opacity:0';
  document.body.append(field);
  field.select();
  try {
    return document.execCommand('copy');
  } finally {
    field.remove();
    previousFocus?.focus({ preventScroll: true });
  }
}

export function CopyLinkButton({
  url,
  label = 'リンクをコピー',
  copiedLabel = 'コピーしました',
  ariaLabel,
  variant = 'secondary',
  size = 'md',
}: CopyLinkButtonProps) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [liveText, setLiveText] = useState('');
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  async function handleCopy(e: React.MouseEvent<HTMLButtonElement>) {
    e.stopPropagation();
    if (!url) return;

    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }

    let ok = false;
    try {
      await navigator.clipboard.writeText(url);
      ok = true;
    } catch {
      ok = legacyCopyText(url);
    }

    let announcement = ok ? copiedLabel : 'コピーに失敗しました';
    if (announcement === lastAnnouncedMessage) {
      announcement += '\u00A0';
    }
    lastAnnouncedMessage = announcement;

    setStatus(ok ? 'copied' : 'failed');
    setLiveText(announcement);

    timerRef.current = window.setTimeout(() => {
      setStatus('idle');
      setLiveText('');
      timerRef.current = null;
    }, 2200);
  }

  return (
    <span className="copy-link-wrap">
      <button
        type="button"
        className={`copy-link-btn ${variant} ${size} ${
          status === 'copied'
            ? 'is-copied'
            : status === 'failed'
              ? 'is-failed'
              : ''
        }`}
        data-copied={status === 'copied' ? '' : undefined}
        data-failed={status === 'failed' ? '' : undefined}
        onClick={handleCopy}
        aria-label={label ? undefined : ariaLabel ?? '共有リンクをコピー'}
        title={url}
      >
        {status === 'copied' ? (
          <Check size={size === 'sm' ? 13 : 15} aria-hidden="true" />
        ) : (
          <Link2 size={size === 'sm' ? 13 : 15} aria-hidden="true" />
        )}
        {label && (
          <span>
            {status === 'copied'
              ? copiedLabel
              : status === 'failed'
                ? 'コピー失敗'
                : label}
          </span>
        )}
      </button>
      <span className="sr-live-tip" role="status">
        {liveText}
      </span>
    </span>
  );
}

import type { ReactNode } from 'react';
import { go } from '../App';

export function TopBar({ title, back = true, right }: { title?: string; back?: boolean; right?: ReactNode }) {
  return (
    <header className="topbar">
      {back ? (
        <button className="icon-btn" onClick={() => (history.length > 1 ? history.back() : go({ name: 'home' }))} aria-label="Volver">
          ←
        </button>
      ) : (
        <span />
      )}
      <div className="topbar-title">{title ?? <Logo />}</div>
      <div className="topbar-right">{right}</div>
    </header>
  );
}

export function Logo() {
  return (
    <span className="logo">
      <span className="logo-mark">R</span>
      <span>
        Reelia<span className="logo-ai"> AI</span>
      </span>
    </span>
  );
}

export function ProgressBar({ value }: { value: number }) {
  return (
    <div className="progress" role="progressbar" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className="progress-fill" style={{ width: `${Math.max(2, Math.min(100, value * 100))}%` }} />
    </div>
  );
}

export function Notice({ kind = 'info', children }: { kind?: 'info' | 'warn' | 'error'; children: ReactNode }) {
  return <div className={`notice notice-${kind}`}>{children}</div>;
}

export function Chips<T extends string>({
  options,
  value,
  onChange,
}: {
  options: Array<{ id: T; label: ReactNode; hint?: string }>;
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="chips">
      {options.map((o) => (
        <button key={o.id} type="button" className={`chip ${value === o.id ? 'chip-on' : ''}`} onClick={() => onChange(o.id)} title={o.hint}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

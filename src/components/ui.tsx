import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { IconCheck, IconChevron, IconDisclosure, IconNote } from './icons';
import type { FileKind } from '../lib/types';
import type { Tone } from '../lib/tone';
import s from './ui.module.css';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'quiet' | 'ghost';
  size?: 'sm' | 'md';
  icon?: ReactNode;
};

export function Button({ variant = 'quiet', size = 'md', icon, children, className, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      className={[s.button, s[variant], size === 'sm' ? s.sm : '', className ?? ''].join(' ').trim()}
      {...rest}
    >
      {icon ? <span className={s.btnIcon}>{icon}</span> : null}
      {children}
    </button>
  );
}

export function IconButton({
  label,
  active,
  children,
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; active?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      className={[s.iconButton, active ? s.iconActive : '', className ?? ''].join(' ').trim()}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Chip({
  tone = 'idle',
  children,
  title,
}: {
  tone?: Tone | 'plain';
  children: ReactNode;
  title?: string;
}) {
  return (
    <span className={[s.chip, s[`tone_${tone}`]].join(' ')} title={title}>
      {children}
    </span>
  );
}

export function StatusDot({ tone = 'idle', pulse = false }: { tone?: Tone; pulse?: boolean }) {
  return <span className={[s.dot, s[`tone_${tone}`], pulse ? s.pulse : ''].join(' ')} aria-hidden />;
}

export function Badge({ children }: { children: ReactNode }) {
  return <span className={s.badge}>{children}</span>;
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className={s.kbd}>{children}</kbd>;
}

export function SectionLabel({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className={s.sectionLabel}>
      <span>{children}</span>
      {aside ? <span className={s.labelAside}>{aside}</span> : null}
    </div>
  );
}

export function EmptyState({
  title,
  hint,
  action,
  icon,
}: {
  title: string;
  hint: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className={s.empty}>
      <span className={s.emptyMark} aria-hidden>
        {icon ?? <span className={s.emptyDot} />}
      </span>
      <p className={s.emptyTitle}>{title}</p>
      <p className={s.emptyHint}>{hint}</p>
      {action ? <div className={s.emptyAction}>{action}</div> : null}
    </div>
  );
}

export function Tooltip({
  label,
  shortcut,
  side = 'top',
  children,
}: {
  label: string;
  shortcut?: string;
  side?: 'top' | 'bottom' | 'right';
  children: ReactNode;
}) {
  return (
    <span className={s.tooltipWrap} data-side={side}>
      {children}
      <span className={s.tooltipBubble} role="tooltip">
        <span>{label}</span>
        {shortcut ? <kbd className={s.tooltipKbd}>{shortcut}</kbd> : null}
      </span>
    </span>
  );
}

export type SelectOption<T extends string = string> = {
  value: T;
  label: string;
  detail?: string;
  disabled?: boolean;
};

export function SelectMenu<T extends string = string>({
  value,
  options,
  onChange,
  ariaLabel,
  placeholder = 'Select…',
  size = 'md',
  placement = 'down',
  className,
}: {
  value: T;
  options: readonly SelectOption<T>[];
  onChange: (next: T) => void;
  ariaLabel: string;
  placeholder?: string;
  size?: 'sm' | 'md';
  placement?: 'down' | 'up';
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [focusIdx, setFocusIdx] = useState(-1);
  const wrapRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const current = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const toggle = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        const idx = options.findIndex((o) => o.value === value && !o.disabled);
        setFocusIdx(idx >= 0 ? idx : 0);
      }
      return next;
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      toggle();
      return;
    }
    if (!open) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setFocusIdx((i) => Math.min(options.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setFocusIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && focusIdx >= 0) {
      e.preventDefault();
      const opt = options[focusIdx];
      if (opt && !opt.disabled) {
        onChange(opt.value);
        setOpen(false);
      }
    }
  };

  return (
    <div ref={wrapRef} className={[s.selectWrap, className ?? ''].join(' ').trim()}>
      <button
        type="button"
        className={[s.selectTrigger, size === 'sm' ? s.selectSm : ''].join(' ').trim()}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={toggle}
        onKeyDown={handleKeyDown}
      >
        <span className={current ? s.selectLabel : s.selectPlaceholder}>
          {current ? current.label : placeholder}
        </span>
        <span className={[s.selectChevron, open ? s.selectChevronOpen : ''].join(' ').trim()} aria-hidden>
          <IconChevron size={11} />
        </span>
      </button>
      {open ? (
        <ul
          id={listId}
          role="listbox"
          aria-label={ariaLabel}
          className={[s.selectMenu, placement === 'up' ? s.selectMenuUp : '', 'glass'].join(' ').trim()}
        >
          {options.map((opt, idx) => {
            const selected = opt.value === value;
            return (
              <li key={opt.value} role="option" aria-selected={selected}>
                <button
                  type="button"
                  disabled={opt.disabled}
                  className={[
                    s.selectOption,
                    selected ? s.selectOptionOn : '',
                    idx === focusIdx ? s.selectOptionFocus : '',
                  ]
                    .join(' ')
                    .trim()}
                  onMouseEnter={() => setFocusIdx(idx)}
                  onClick={() => {
                    if (opt.disabled) return;
                    onChange(opt.value);
                    setOpen(false);
                  }}
                >
                  <span className={s.selectOptionText}>
                    <span>{opt.label}</span>
                    {opt.detail ? <span className={s.selectOptionDetail}>{opt.detail}</span> : null}
                  </span>
                  {selected ? (
                    <span className={s.selectCheck} aria-hidden>
                      <IconCheck size={12} />
                    </span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

export function Skeleton({
  width = '100%',
  height = 14,
  radius = 8,
  lines = 1,
}: {
  width?: number | string;
  height?: number;
  radius?: number;
  lines?: number;
}) {
  if (lines <= 1) {
    return (
      <span
        className={s.skeleton}
        style={{ width, height, borderRadius: radius }}
        aria-hidden
      />
    );
  }
  return (
    <span className={s.skeletonStack} aria-hidden>
      {Array.from({ length: lines }).map((_, idx) => (
        <span
          key={idx}
          className={s.skeleton}
          style={{
            width: idx === lines - 1 ? '72%' : width,
            height,
            borderRadius: radius,
          }}
        />
      ))}
    </span>
  );
}

/** One h1 shape for every screen: eyebrow, title, one sentence, actions.
    Introduced with the clawsgo benchmark so seven screens stop each inventing
    their own header margins. */
export function PageHead({
  eyebrow,
  title,
  lede,
  actions,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  lede?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className={s.pageHead}>
      <div className={s.pageHeadMain}>
        {eyebrow ? <div className={s.pageEyebrow}>{eyebrow}</div> : null}
        <h1 className={s.pageTitle}>{title}</h1>
        {lede ? <p className={s.pageLede}>{lede}</p> : null}
      </div>
      {actions ? <div className={s.pageActions}>{actions}</div> : null}
    </header>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={s.field}>
      <span className={s.fieldLabel}>{label}</span>
      <span className={s.fieldValue}>{children}</span>
    </div>
  );
}

const GLYPH: Record<FileKind, string> = {
  pdf: 'PDF',
  csv: 'CSV',
  md: 'MD',
  parquet: 'PQ',
  json: 'JS',
  png: 'IMG',
  txt: 'TXT',
};

export function TypeGlyph({ kind }: { kind: FileKind }) {
  return <span className={s.glyph}>{GLYPH[kind]}</span>;
}

export function NoteGlyph() {
  return (
    <span className={s.glyph} title="Note">
      <IconNote size={11} />
    </span>
  );
}

export function ProcessGlyph() {
  return (
    <span className={s.glyph} title="Process run">
      <IconDisclosure size={11} />
    </span>
  );
}

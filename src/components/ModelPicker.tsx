import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { selectionLabel, type AiSelection, type AiStatusBody } from '../lib/ai';
import {
  buildModelCatalog,
  modelMetaOf,
  modelSelectionKey,
  providerMetaOf,
  type CatalogModelEntry,
} from '../lib/models';
import { IconCheck, IconChevron, IconClose, IconSearch } from './icons';
import { ProviderBrandIcon } from './ProviderBrandIcon';
import s from './model-picker.module.css';

export type ModelPickerProps = {
  status: AiStatusBody | null;
  selection: AiSelection | null;
  probing?: boolean;
  pinnedKeys?: readonly string[];
  onSelect: (selection: AiSelection) => void;
  onTogglePin?: (selection: AiSelection) => void;
  onRefresh?: () => void;
  onManageModels?: () => void;
  size?: 'md' | 'sm';
  align?: 'left' | 'right';
  placement?: 'auto' | 'up' | 'down';
  className?: string;
};

type PanelPos = {
  top?: number;
  bottom?: number;
  left: number;
  maxHeight: number;
  direction: 'up' | 'down';
};

function SparkMicro({ size = 11 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden>
      <path
        d="M8 2.2 9.4 6.6 13.8 8 9.4 9.4 8 13.8 6.6 9.4 2.2 8 6.6 6.6 8 2.2Z"
        fill="currentColor"
      />
    </svg>
  );
}

function StarIcon({ filled, size = 12 }: { filled: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden>
      <path
        d="m8 2.2 1.72 3.5 3.86.56-2.79 2.72.66 3.84L8 11l-3.45 1.82.66-3.84L2.42 6.26l3.86-.56L8 2.2Z"
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function RefreshIcon({ size = 12, spinning = false }: { size?: number; spinning?: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={spinning ? s.spin : undefined}
      aria-hidden
    >
      <path d="M13 8a5 5 0 1 1-1.35-3.42" />
      <path d="M13 3.2v2.9h-2.9" />
    </svg>
  );
}

/**
 * Unified Linear / Cursor-grade Model Picker shared across Chat, ChatDock,
 * Overview, and Coworker quick-engage bars.
 *
 * Renders its floating panel via `createPortal(..., document.body)` with
 * viewport edge clamping so narrow docks or scrollable cards never clip it.
 */
export function ModelPicker({
  status,
  selection,
  probing = false,
  pinnedKeys = [],
  onSelect,
  onTogglePin,
  onRefresh,
  onManageModels,
  size = 'md',
  align = 'right',
  placement = 'auto',
  className,
}: ModelPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const [showUnconfigured, setShowUnconfigured] = useState(false);
  const [pos, setPos] = useState<PanelPos | null>(null);

  const btnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const providers = useMemo(() => status?.providers ?? [], [status]);
  const catalog = useMemo(
    () => buildModelCatalog(providers, pinnedKeys, query),
    [providers, pinnedKeys, query],
  );

  const activeKey = selection ? modelSelectionKey(selection) : null;
  const activeMeta = useMemo(() => {
    if (selection) return modelMetaOf(selection.provider, selection.model);
    if (status?.model) {
      return modelMetaOf(status.default?.provider ?? 'deepseek', status.model);
    }
    return null;
  }, [selection, status]);

  const activeRawId = selection ? selectionLabel(selection) : (status?.model ?? null);
  const isOffline = status === null;
  const hasReadyModels = catalog.readyModelsCount > 0;
  const unconfiguredExpanded =
    showUnconfigured || catalog.readyGroups.length === 0 || query.trim().length > 0;

  const updatePosition = useCallback(() => {
    const el = btnRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const panelWidth = Math.min(376, window.innerWidth - 24);
    const estHeight = 410;
    const spaceAbove = rect.top - 12;
    const spaceBelow = window.innerHeight - rect.bottom - 12;

    let direction: 'up' | 'down';
    if (placement === 'up') direction = 'up';
    else if (placement === 'down') direction = 'down';
    else direction = spaceAbove >= Math.min(estHeight, spaceBelow) && spaceAbove > 240 ? 'up' : 'down';

    const rawLeft = align === 'right' ? rect.right - panelWidth : rect.left;
    const left = Math.max(12, Math.min(rawLeft, window.innerWidth - panelWidth - 12));
    const available = direction === 'up' ? spaceAbove - 8 : spaceBelow - 8;
    const maxHeight = Math.max(200, Math.min(460, Math.floor(available)));

    if (direction === 'up') {
      setPos({
        bottom: Math.max(12, window.innerHeight - rect.top + 8),
        left,
        maxHeight,
        direction: 'up',
      });
    } else {
      setPos({
        top: Math.max(12, rect.bottom + 8),
        left,
        maxHeight,
        direction: 'down',
      });
    }
  }, [align, placement]);

  const close = useCallback((restoreFocus = false) => {
    setOpen(false);
    setQuery('');
    if (restoreFocus) {
      window.requestAnimationFrame(() => btnRef.current?.focus());
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    updatePosition();
    setCursor(0);
    const focusTimer = window.setTimeout(() => searchRef.current?.focus(), 0);

    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (panelRef.current?.contains(target) || btnRef.current?.contains(target)) return;
      close(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close(true);
      }
    };
    const onViewport = () => updatePosition();

    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('resize', onViewport);
    window.addEventListener('scroll', onViewport, true);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('resize', onViewport);
      window.removeEventListener('scroll', onViewport, true);
    };
  }, [open, updatePosition, close]);

  useEffect(() => {
    if (cursor >= catalog.flatSelectable.length) {
      setCursor(Math.max(0, catalog.flatSelectable.length - 1));
    }
  }, [cursor, catalog.flatSelectable.length]);

  const selectEntry = (entry: CatalogModelEntry) => {
    if (!entry.configured) return;
    onSelect(entry.selection);
    close(true);
  };

  const onPanelKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const total = catalog.flatSelectable.length;
    if (total === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setCursor((c) => (c + 1) % total);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setCursor((c) => (c - 1 + total) % total);
    } else if (e.key === 'Enter') {
      const target = catalog.flatSelectable[cursor];
      if (target) {
        e.preventDefault();
        selectEntry(target);
      }
    }
  };

  const activeCursorKey = catalog.flatSelectable[cursor]?.meta.key ?? null;

  const renderModelRow = (entry: CatalogModelEntry, scopePrefix: string) => {
    const isSelected = activeKey === entry.meta.key;
    const isHighlighted = entry.configured && activeCursorKey === entry.meta.key;
    const showTierBadge = entry.meta.tier !== 'balanced';

    return (
      <div
        key={`${scopePrefix}:${entry.meta.key}`}
        className={[
          s.rowWrap,
          isSelected ? s.rowSelected : '',
          isHighlighted ? s.rowHighlighted : '',
          !entry.configured ? s.rowDisabled : '',
        ]
          .join(' ')
          .trim()}
        onMouseEnter={() => {
          if (!entry.configured) return;
          const idx = catalog.flatSelectable.findIndex((e) => e.meta.key === entry.meta.key);
          if (idx >= 0) setCursor(idx);
        }}
      >
        <button
          type="button"
          role="option"
          aria-selected={isSelected}
          disabled={!entry.configured}
          className={s.rowMain}
          data-model-option={entry.meta.key}
          title={
            entry.configured
              ? `${entry.meta.key}${entry.meta.contextLabel ? ` · ${entry.meta.contextLabel} context` : ''}`
              : `${entry.providerLabel} has no API key configured on this server.`
          }
          onClick={() => selectEntry(entry)}
        >
          <ProviderBrandIcon
            provider={entry.selection.provider}
            size={14}
            framed
            tone={entry.configured ? 'brand' : 'mono'}
          />

          <span className={s.rowCopy}>
            <span className={s.rowName}>{entry.meta.displayName}</span>
            <span className={s.rowTagline}>
              {entry.meta.tagline}
              {entry.meta.contextLabel ? ` · ${entry.meta.contextLabel}` : ''}
            </span>
          </span>

          <span className={s.rowMeta}>
            {showTierBadge ? (
              <span className={s.tierPill} data-tier={entry.meta.tier}>
                {entry.meta.tier === 'reasoning' ? <SparkMicro size={9} /> : null}
                <span>{entry.meta.tierLabel}</span>
              </span>
            ) : null}
            {isSelected ? (
              <span className={s.checkMark} aria-hidden>
                <IconCheck size={13} />
              </span>
            ) : null}
          </span>
        </button>

        {entry.configured && onTogglePin ? (
          <button
            type="button"
            className={[s.pinBtn, entry.pinned ? s.pinBtnActive : ''].join(' ').trim()}
            aria-label={entry.pinned ? `Unpin ${entry.meta.displayName}` : `Pin ${entry.meta.displayName}`}
            title={entry.pinned ? 'Unpin model' : 'Pin to top'}
            data-model-pin={entry.meta.key}
            onClick={(e) => {
              e.stopPropagation();
              onTogglePin(entry.selection);
            }}
          >
            <StarIcon filled={entry.pinned} size={12} />
          </button>
        ) : null}
      </div>
    );
  };

  const triggerLabel = activeMeta
    ? activeMeta.displayName
    : isOffline
      ? 'Local AI offline'
      : 'Select model';

  const triggerTitle = activeRawId
    ? `${activeMeta?.displayName ?? activeRawId} (${activeRawId}) · Switch model (Ctrl+Shift+M)`
    : isOffline
      ? 'Local AI endpoint unreachable — click to retry or configure'
      : 'Choose AI model (Ctrl+Shift+M)';

  return (
    <span className={[s.wrap, className ?? ''].join(' ').trim()}>
      <button
        ref={btnRef}
        type="button"
        className={[
          s.trigger,
          size === 'sm' ? s.triggerSm : '',
          open ? s.triggerOpen : '',
          isOffline ? s.triggerOffline : '',
        ]
          .join(' ')
          .trim()}
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Model: ${triggerLabel}`}
        title={triggerTitle}
        data-model-btn
        data-model-id={activeRawId ?? undefined}
      >
        {activeMeta ? (
          <ProviderBrandIcon
            provider={activeMeta.provider}
            size={size === 'sm' ? 13 : 14}
          />
        ) : (
          <span className={s.offlineDot} aria-hidden />
        )}

        <span className={s.triggerName}>{triggerLabel}</span>

        {activeMeta?.tier === 'reasoning' ? (
          <span className={s.triggerSpark} title="Reasoning model" aria-hidden>
            <SparkMicro size={10} />
          </span>
        ) : null}

        <span className={[s.triggerCaret, open ? s.triggerCaretOpen : ''].join(' ').trim()} aria-hidden>
          <IconChevron size={10} dir="down" />
        </span>
      </button>

      {open && pos
        ? createPortal(
            <div
              ref={panelRef}
              className={[s.panel, 'glass'].join(' ')}
              data-dir={pos.direction}
              data-model-popover
              role="dialog"
              aria-label="Switch AI model"
              style={{
                left: pos.left,
                maxHeight: pos.maxHeight,
                ...(pos.top !== undefined ? { top: pos.top } : {}),
                ...(pos.bottom !== undefined ? { bottom: pos.bottom } : {}),
              }}
              onKeyDown={onPanelKeyDown}
            >
              {/* Search bar */}
              <div className={s.searchRow}>
                <span className={s.searchIcon} aria-hidden>
                  <IconSearch size={13} />
                </span>
                <input
                  ref={searchRef}
                  type="text"
                  className={s.searchInput}
                  placeholder="Search models, providers, reasoning…"
                  aria-label="Search models"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setCursor(0);
                  }}
                  data-model-search
                />
                {query ? (
                  <button
                    type="button"
                    className={s.searchClear}
                    aria-label="Clear model search"
                    onClick={() => {
                      setQuery('');
                      searchRef.current?.focus();
                    }}
                  >
                    <IconClose size={10} />
                  </button>
                ) : (
                  <kbd className={s.kbdHint}>Esc</kbd>
                )}
              </div>

              {/* Body */}
              <div className={s.body} role="listbox" aria-label="Available models">
                {providers.length === 0 ? (
                  <div className={s.emptyState}>
                    <div className={s.emptyTitle}>
                      <span className={s.offlineDot} aria-hidden />
                      <span>Local model endpoint unreachable</span>
                    </div>
                    <p className={s.emptyDesc}>
                      Could not read <code>/api/ai/status</code>. Start the dev server or configure an
                      API key in <code>.env.local</code>.
                    </p>
                    {onRefresh ? (
                      <button
                        type="button"
                        className={s.retryBtn}
                        disabled={probing}
                        onClick={onRefresh}
                      >
                        <RefreshIcon size={12} spinning={probing} />
                        <span>{probing ? 'Probing…' : 'Retry probe'}</span>
                      </button>
                    ) : null}
                  </div>
                ) : catalog.pinned.length === 0 &&
                  catalog.readyGroups.length === 0 &&
                  catalog.unconfiguredGroups.length === 0 ? (
                  <div className={s.noMatch}>No models match “{query.trim()}”.</div>
                ) : (
                  <>
                    {/* Pinned favorites */}
                    {catalog.pinned.length > 0 ? (
                      <div className={s.section} data-model-section="pinned">
                        <div className={s.sectionHead}>
                          <span>Pinned</span>
                          <span className={s.sectionCount}>{catalog.pinned.length}</span>
                        </div>
                        <div className={s.list}>
                          {catalog.pinned.map((entry) => renderModelRow(entry, 'pin'))}
                        </div>
                      </div>
                    ) : null}

                    {/* Ready configured providers */}
                    {catalog.readyGroups.map((group) => (
                      <div
                        key={group.provider.id}
                        className={s.section}
                        data-model-group={group.provider.id}
                      >
                        <div className={s.sectionHead}>
                          <span className={s.sectionProvider}>
                            <ProviderBrandIcon provider={group.provider.id} size={12} />
                            <span>{group.providerMeta.label}</span>
                          </span>
                          <span className={s.readyDot} title="Configured on server" />
                        </div>
                        <div className={s.list}>
                          {group.entries.map((entry) => renderModelRow(entry, group.provider.id))}
                        </div>
                      </div>
                    ))}

                    {/* Unconfigured providers (collapsed cleanly unless needed) */}
                    {catalog.unconfiguredGroups.length > 0 ? (
                      <div className={s.unconfiguredWrap} data-model-unconfigured>
                        <button
                          type="button"
                          className={s.unconfiguredToggle}
                          aria-expanded={unconfiguredExpanded}
                          onClick={() => setShowUnconfigured((v) => !v)}
                        >
                          <span
                            className={[
                              s.unconfiguredChevron,
                              unconfiguredExpanded ? s.unconfiguredChevronOpen : '',
                            ]
                              .join(' ')
                              .trim()}
                            aria-hidden
                          >
                            <IconChevron size={10} dir="right" />
                          </span>
                          <span>
                            {hasReadyModels
                              ? `Unconfigured providers (${catalog.unconfiguredGroups.length})`
                              : `No API keys configured (${catalog.unconfiguredGroups.length} providers)`}
                          </span>
                        </button>

                        {unconfiguredExpanded ? (
                          <div className={s.unconfiguredBody}>
                            {catalog.unconfiguredGroups.map((group) => {
                              const pMeta = providerMetaOf(group.provider.id, group.provider.label);
                              return (
                                <div key={group.provider.id} className={s.unconfiguredGroup}>
                                  <div className={s.sectionHead}>
                                    <span className={s.sectionProvider}>
                                      <ProviderBrandIcon
                                        provider={group.provider.id}
                                        size={12}
                                        tone="mono"
                                      />
                                      <span>{pMeta.label}</span>
                                    </span>
                                    <code className={s.envBadge}>{pMeta.keyEnv}</code>
                                  </div>
                                  <div className={s.list}>
                                    {group.entries.map((entry) =>
                                      renderModelRow(entry, `off:${group.provider.id}`),
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </>
                )}
              </div>

              {/* Footer */}
              <div className={s.foot}>
                {onRefresh ? (
                  <button
                    type="button"
                    className={s.footBtn}
                    disabled={probing}
                    onClick={onRefresh}
                    data-model-refresh
                  >
                    <RefreshIcon size={11} spinning={probing} />
                    <span>{probing ? 'Probing…' : 'Refresh'}</span>
                  </button>
                ) : (
                  <span className={s.footHint}>↑↓ navigate · ↵ pick</span>
                )}

                {onManageModels ? (
                  <button
                    type="button"
                    className={s.footLink}
                    onClick={() => {
                      close(false);
                      onManageModels();
                    }}
                    data-model-manage
                  >
                    <span>Manage models</span>
                    <IconChevron size={10} dir="right" />
                  </button>
                ) : null}
              </div>
            </div>,
            document.body,
          )
        : null}
    </span>
  );
}

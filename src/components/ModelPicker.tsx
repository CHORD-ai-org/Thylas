import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { selectionLabel, type AiSelection, type AiStatusBody } from '../lib/ai';
import {
  MODEL_EFFORT_LABEL,
  MODEL_EFFORT_LEVELS,
  buildModelCatalog,
  modelMetaOf,
  modelSelectionKey,
  providerMetaOf,
  type CatalogModelEntry,
  type CatalogProviderGroup,
  type ModelEffort,
} from '../lib/models';
import { IconCheck, IconChevron } from './icons';
import { ProviderBrandIcon } from './ProviderBrandIcon';
import s from './model-picker.module.css';

export type ModelPickerProps = {
  status: AiStatusBody | null;
  selection: AiSelection | null;
  effort?: ModelEffort;
  probing?: boolean;
  pinnedKeys?: readonly string[];
  onSelect: (selection: AiSelection) => void;
  onChangeEffort?: (effort: ModelEffort) => void;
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
  width: number;
  maxHeight: number;
  direction: 'up' | 'down';
};

type SubmenuPos = {
  top: number;
  left: number;
  side: 'right' | 'left';
};

function TriangleRight() {
  return (
    <svg width="6" height="8" viewBox="0 0 6 8" fill="currentColor" aria-hidden>
      <path d="M1 1.1L5.2 4 1 6.9V1.1Z" />
    </svg>
  );
}

/**
 * Tactile cascading Model Picker with official provider brand logos, instant
 * search, `Default` quick-reset row, hover/keyboard provider flyout submenu,
 * and a 5-stop interactive reasoning effort scrubber.
 *
 * Rendered via `createPortal(..., document.body)` with automatic viewport edge
 * clamping and left/right flyout flipping so it never clips in narrow docks.
 */
export function ModelPicker({
  status,
  selection,
  effort = 'high',
  probing = false,
  pinnedKeys = [],
  onSelect,
  onChangeEffort,
  onRefresh,
  onManageModels,
  size = 'md',
  align = 'right',
  placement = 'auto',
  className,
}: ModelPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeProviderId, setActiveProviderId] = useState<string | null>(null);
  const [searchCursor, setSearchCursor] = useState(0);
  const [pos, setPos] = useState<PanelPos | null>(null);
  const [subPos, setSubPos] = useState<SubmenuPos | null>(null);

  const btnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const submenuRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const providerBtnRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const trackRef = useRef<HTMLDivElement>(null);
  const leaveTimerRef = useRef<number | null>(null);

  const providers = useMemo(() => status?.providers ?? [], [status]);
  const catalog = useMemo(
    () => buildModelCatalog(providers, pinnedKeys, query),
    [providers, pinnedKeys, query],
  );

  /* Ordered provider groups: ready providers first, then unconfigured. */
  const orderedGroups = useMemo<CatalogProviderGroup[]>(
    () => [...catalog.readyGroups, ...catalog.unconfiguredGroups],
    [catalog.readyGroups, catalog.unconfiguredGroups],
  );

  const activeKey = selection ? modelSelectionKey(selection) : null;
  const activeMeta = useMemo(() => {
    if (selection) return modelMetaOf(selection.provider, selection.model);
    if (status?.model) {
      return modelMetaOf(status.default?.provider ?? 'deepseek', status.model);
    }
    return null;
  }, [selection, status]);

  const defaultSelection = useMemo<AiSelection | null>(() => {
    if (status?.default) {
      return { provider: status.default.provider, model: status.default.model };
    }
    const firstReady = providers.find((p) => p.configured && p.models.length > 0);
    if (firstReady && firstReady.models[0]) {
      return { provider: firstReady.id, model: firstReady.models[0] };
    }
    return null;
  }, [status, providers]);

  const defaultMeta = useMemo(
    () => (defaultSelection ? modelMetaOf(defaultSelection.provider, defaultSelection.model) : null),
    [defaultSelection],
  );

  const isOnDefault =
    Boolean(defaultSelection && selection) &&
    defaultSelection?.provider === selection?.provider &&
    defaultSelection?.model === selection?.model;

  const activeRawId = selection ? selectionLabel(selection) : (status?.model ?? null);
  const isOffline = status === null;
  const searching = query.trim().length > 0;

  const activeGroup = useMemo(
    () => orderedGroups.find((g) => g.provider.id === activeProviderId) ?? null,
    [orderedGroups, activeProviderId],
  );

  const clearLeaveTimer = useCallback(() => {
    if (leaveTimerRef.current !== null) {
      window.clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
  }, []);

  const updatePosition = useCallback(() => {
    const el = btnRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const width = Math.min(268, window.innerWidth - 24);
    const estHeight = 368;
    const spaceAbove = rect.top - 12;
    const spaceBelow = window.innerHeight - rect.bottom - 12;

    let direction: 'up' | 'down';
    if (placement === 'up') direction = 'up';
    else if (placement === 'down') direction = 'down';
    else direction = spaceBelow >= estHeight || spaceBelow >= spaceAbove ? 'down' : 'up';

    const rawLeft = align === 'right' ? rect.right - width : rect.left;
    const left = Math.max(12, Math.min(rawLeft, window.innerWidth - width - 12));
    const available = direction === 'up' ? spaceAbove - 8 : spaceBelow - 8;
    const maxHeight = Math.max(220, Math.min(460, Math.floor(available)));

    if (direction === 'up') {
      setPos({
        bottom: Math.max(12, window.innerHeight - rect.top + 8),
        left,
        width,
        maxHeight,
        direction: 'up',
      });
    } else {
      setPos({
        top: Math.max(12, rect.bottom + 8),
        left,
        width,
        maxHeight,
        direction: 'down',
      });
    }
  }, [align, placement]);

  const computeSubmenuPos = useCallback((providerId: string) => {
    const rowEl = providerBtnRefs.current.get(providerId);
    const panelEl = panelRef.current;
    if (!rowEl || !panelEl) return;
    const rowRect = rowEl.getBoundingClientRect();
    const panelRect = panelEl.getBoundingClientRect();
    const subWidth = 228;
    const group = orderedGroups.find((g) => g.provider.id === providerId);
    const itemCount = group?.entries.length ?? 2;
    const estH = 16 + itemCount * 40 + (group && !group.provider.configured ? 44 : 0);

    const canRight = panelRect.right + 6 + subWidth <= window.innerWidth - 12;
    const side: 'right' | 'left' = canRight ? 'right' : 'left';
    const left = canRight
      ? panelRect.right + 6
      : Math.max(12, panelRect.left - subWidth - 6);
    const top = Math.max(12, Math.min(rowRect.top - 6, window.innerHeight - estH - 12));
    setSubPos({ top, left, side });
  }, [orderedGroups]);

  const openSubmenuFor = useCallback(
    (providerId: string) => {
      clearLeaveTimer();
      setActiveProviderId(providerId);
      window.requestAnimationFrame(() => computeSubmenuPos(providerId));
    },
    [clearLeaveTimer, computeSubmenuPos],
  );

  const scheduleCloseSubmenu = useCallback(() => {
    clearLeaveTimer();
    leaveTimerRef.current = window.setTimeout(() => {
      leaveTimerRef.current = null;
      setActiveProviderId(null);
    }, 140);
  }, [clearLeaveTimer]);

  const close = useCallback(
    (restoreFocus = false) => {
      clearLeaveTimer();
      setOpen(false);
      setQuery('');
      setActiveProviderId(null);
      if (restoreFocus) {
        window.requestAnimationFrame(() => btnRef.current?.focus());
      }
    },
    [clearLeaveTimer],
  );

  useEffect(() => () => clearLeaveTimer(), [clearLeaveTimer]);

  useEffect(() => {
    if (!open) return;
    updatePosition();
    setSearchCursor(0);
    const focusTimer = window.setTimeout(() => searchRef.current?.focus(), 0);

    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        panelRef.current?.contains(target) ||
        submenuRef.current?.contains(target) ||
        btnRef.current?.contains(target)
      ) {
        return;
      }
      close(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close(true);
      }
    };
    const onViewport = () => {
      updatePosition();
      if (activeProviderId) computeSubmenuPos(activeProviderId);
    };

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
  }, [open, updatePosition, computeSubmenuPos, activeProviderId, close]);

  useEffect(() => {
    if (searching) setActiveProviderId(null);
  }, [searching]);

  useEffect(() => {
    if (searchCursor >= catalog.flatSelectable.length) {
      setSearchCursor(Math.max(0, catalog.flatSelectable.length - 1));
    }
  }, [searchCursor, catalog.flatSelectable.length]);

  const selectEntry = (entry: CatalogModelEntry) => {
    if (!entry.configured) return;
    onSelect(entry.selection);
    close(true);
  };

  /* Interactive 5-stop tactile scrubber (click + pointer drag + keyboard). */
  const effortIndex = Math.max(0, MODEL_EFFORT_LEVELS.indexOf(effort));

  const pickEffortFromClientX = (clientX: number) => {
    const track = trackRef.current;
    if (!track || !onChangeEffort) return;
    const rect = track.getBoundingClientRect();
    const pad = 12;
    const usable = Math.max(1, rect.width - pad * 2);
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left - pad) / usable));
    const idx = Math.round(ratio * (MODEL_EFFORT_LEVELS.length - 1));
    const next = MODEL_EFFORT_LEVELS[idx];
    if (next) onChangeEffort(next);
  };

  const onTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!onChangeEffort) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    pickEffortFromClientX(e.clientX);
  };

  const onTrackPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    pickEffortFromClientX(e.clientX);
  };

  const onTrackKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!onChangeEffort) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = MODEL_EFFORT_LEVELS[Math.min(MODEL_EFFORT_LEVELS.length - 1, effortIndex + 1)];
      if (next) onChangeEffort(next);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      const next = MODEL_EFFORT_LEVELS[Math.max(0, effortIndex - 1)];
      if (next) onChangeEffort(next);
    }
  };

  const onPanelKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (searching) {
      const total = catalog.flatSelectable.length;
      if (total === 0) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSearchCursor((c) => (c + 1) % total);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSearchCursor((c) => (c - 1 + total) % total);
      } else if (e.key === 'Enter') {
        const hit = catalog.flatSelectable[searchCursor];
        if (hit) {
          e.preventDefault();
          selectEntry(hit);
        }
      }
      return;
    }

    if (orderedGroups.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const curIdx = orderedGroups.findIndex((g) => g.provider.id === activeProviderId);
      const next = orderedGroups[(curIdx + 1) % orderedGroups.length];
      if (next) openSubmenuFor(next.provider.id);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const curIdx = orderedGroups.findIndex((g) => g.provider.id === activeProviderId);
      const prev =
        orderedGroups[(curIdx <= 0 ? orderedGroups.length - 1 : curIdx - 1)];
      if (prev) openSubmenuFor(prev.provider.id);
    } else if (e.key === 'ArrowRight' && activeProviderId) {
      e.preventDefault();
      const firstOpt = submenuRef.current?.querySelector<HTMLButtonElement>(
        'button[role="option"]:not(:disabled)',
      );
      firstOpt?.focus();
    }
  };

  const onSubmenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const opts = Array.from(
      e.currentTarget.querySelectorAll<HTMLButtonElement>('button[role="option"]:not(:disabled)'),
    );
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      searchRef.current?.focus();
      return;
    }
    if (opts.length === 0) return;
    const here = opts.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      opts[(here + 1) % opts.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      opts[(here - 1 + opts.length) % opts.length]?.focus();
    }
  };

  const triggerLabel = activeMeta
    ? activeMeta.displayName
    : isOffline
      ? 'Local AI offline'
      : 'Select model';

  const effortLabel = MODEL_EFFORT_LABEL[effort];

  const triggerTitle = activeRawId
    ? `${activeMeta?.displayName ?? activeRawId} · ${effortLabel} (${activeRawId}) · Ctrl+Shift+M`
    : isOffline
      ? 'Local AI endpoint unreachable — click to retry or configure'
      : 'Choose AI model (Ctrl+Shift+M)';

  /* Combined search matches (ready first, then unconfigured muted) */
  const searchResults = useMemo(() => {
    if (!searching) return [];
    return [
      ...catalog.readyGroups.flatMap((g) => g.entries),
      ...catalog.unconfiguredGroups.flatMap((g) => g.entries),
    ];
  }, [searching, catalog.readyGroups, catalog.unconfiguredGroups]);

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
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Model: ${triggerLabel}, effort ${effortLabel}`}
        title={triggerTitle}
        data-model-btn
        data-model-id={activeRawId ?? undefined}
      >
        {activeMeta ? (
          <ProviderBrandIcon
            provider={activeMeta.provider}
            size={size === 'sm' ? 14 : 15}
          />
        ) : (
          <span className={s.offlineDot} aria-hidden />
        )}

        <span className={s.triggerName}>{triggerLabel}</span>

        {activeMeta ? (
          <span className={s.triggerEffort} data-model-effort={effort}>
            {effortLabel}
          </span>
        ) : null}

        <span className={[s.triggerCaret, open ? s.triggerCaretOpen : ''].join(' ').trim()} aria-hidden>
          <IconChevron size={11} dir="down" />
        </span>
      </button>

      {open && pos
        ? createPortal(
            <>
              <div
                ref={panelRef}
                className={[s.panel, 'glass'].join(' ')}
                data-dir={pos.direction}
                data-model-popover
                role="dialog"
                aria-label="Switch AI model"
                style={{
                  left: pos.left,
                  width: pos.width,
                  maxHeight: pos.maxHeight,
                  ...(pos.top !== undefined ? { top: pos.top } : {}),
                  ...(pos.bottom !== undefined ? { bottom: pos.bottom } : {}),
                }}
                onKeyDown={onPanelKeyDown}
              >
                {/* 1. Bare borderless Search bar */}
                <div className={s.searchZone}>
                  <input
                    ref={searchRef}
                    type="text"
                    className={s.searchInput}
                    placeholder="Search models..."
                    aria-label="Search models"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setSearchCursor(0);
                    }}
                    data-model-search
                  />
                </div>

                {/* 2. Body: Search Results OR (Default row + Cascading Providers) */}
                {providers.length === 0 ? (
                  <div className={s.emptyZone}>
                    <div className={s.emptyTitle}>
                      <span className={s.offlineDot} aria-hidden />
                      <span>Local AI offline</span>
                    </div>
                    <p className={s.emptyDesc}>
                      Could not reach <code>/api/ai/status</code>.
                    </p>
                    <div className={s.emptyActions}>
                      {onRefresh ? (
                        <button
                          type="button"
                          className={s.emptyBtn}
                          disabled={probing}
                          onClick={onRefresh}
                          data-model-refresh
                        >
                          {probing ? 'Probing…' : 'Retry probe'}
                        </button>
                      ) : null}
                      {onManageModels ? (
                        <button
                          type="button"
                          className={s.emptyBtn}
                          onClick={() => {
                            close(false);
                            onManageModels();
                          }}
                          data-model-manage
                        >
                          Model settings
                        </button>
                      ) : null}
                    </div>
                  </div>
                ) : searching ? (
                  <div className={s.searchResults} role="listbox" aria-label="Matching models">
                    {searchResults.length === 0 ? (
                      <div className={s.noMatch}>No models match “{query.trim()}”</div>
                    ) : (
                      searchResults.map((entry) => {
                        const isSelected = activeKey === entry.meta.key;
                        const flatIdx = catalog.flatSelectable.findIndex(
                          (e) => e.meta.key === entry.meta.key,
                        );
                        const isCursor = entry.configured && flatIdx === searchCursor;
                        return (
                          <button
                            key={entry.meta.key}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            disabled={!entry.configured}
                            className={[
                              s.subRow,
                              isCursor ? s.subRowHover : '',
                              !entry.configured ? s.rowMuted : '',
                            ]
                              .join(' ')
                              .trim()}
                            data-model-option={entry.meta.key}
                            onMouseEnter={() => {
                              if (flatIdx >= 0) setSearchCursor(flatIdx);
                            }}
                            onClick={() => selectEntry(entry)}
                          >
                            <ProviderBrandIcon
                              provider={entry.selection.provider}
                              size={14}
                              tone={entry.configured ? 'brand' : 'mono'}
                            />
                            <span className={s.subRowName}>{entry.meta.displayName}</span>
                            {isSelected ? (
                              <span className={s.checkGlyph} aria-hidden>
                                <IconCheck size={13} />
                              </span>
                            ) : (
                              <span className={s.subRowProvider}>
                                {providerMetaOf(entry.selection.provider).shortLabel}
                              </span>
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                ) : (
                  <>
                    {/* Default quick-reset row */}
                    {defaultSelection && defaultMeta ? (
                      <div
                        className={s.defaultZone}
                        onMouseEnter={() => scheduleCloseSubmenu()}
                      >
                        <button
                          type="button"
                          className={s.defaultRow}
                          data-model-default
                          onClick={() => {
                            onSelect(defaultSelection);
                            close(true);
                          }}
                        >
                          <span className={s.defaultLabel}>Default</span>
                          <span className={s.defaultValue}>
                            {defaultMeta.displayName}
                            {isOnDefault ? (
                              <span className={s.defaultCheck} aria-hidden>
                                <IconCheck size={12} />
                              </span>
                            ) : null}
                          </span>
                        </button>
                      </div>
                    ) : null}

                    {/* Cascading Provider list */}
                    <div
                      className={s.providerZone}
                      role="menu"
                      aria-label="Model providers"
                      onMouseLeave={scheduleCloseSubmenu}
                    >
                      {orderedGroups.map((group) => {
                        const isOpenProvider = activeProviderId === group.provider.id;
                        const ownsActive = selection?.provider === group.provider.id;
                        return (
                          <button
                            key={group.provider.id}
                            ref={(el) => {
                              if (el) providerBtnRefs.current.set(group.provider.id, el);
                              else providerBtnRefs.current.delete(group.provider.id);
                            }}
                            type="button"
                            role="menuitem"
                            aria-haspopup="listbox"
                            aria-expanded={isOpenProvider}
                            className={[
                              s.providerRow,
                              isOpenProvider ? s.providerRowOpen : '',
                              !group.provider.configured ? s.rowMuted : '',
                            ]
                              .join(' ')
                              .trim()}
                            data-model-group={group.provider.id}
                            data-provider-configured={group.provider.configured || undefined}
                            onMouseEnter={() => openSubmenuFor(group.provider.id)}
                            onClick={() => openSubmenuFor(group.provider.id)}
                          >
                            <ProviderBrandIcon
                              provider={group.provider.id}
                              size={15}
                              tone={group.provider.configured ? 'brand' : 'mono'}
                            />
                            <span className={s.providerLabel}>{group.providerMeta.shortLabel}</span>
                            <span className={s.providerRight}>
                              {ownsActive ? (
                                <span className={s.checkGlyph} aria-hidden>
                                  <IconCheck size={13} />
                                </span>
                              ) : null}
                              <span className={s.triangle} aria-hidden>
                                <TriangleRight />
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}

                {/* 3. Bottom 5-stop Tactile Effort Scrubber */}
                {activeMeta ? (
                  <div
                    className={s.effortZone}
                    onMouseEnter={() => scheduleCloseSubmenu()}
                    data-model-effort-bar
                  >
                    <div className={s.effortHead}>
                      <span className={s.effortModel}>{activeMeta.displayName}</span>
                      <span className={s.effortValue}>{effortLabel}</span>
                    </div>

                    <div
                      ref={trackRef}
                      className={s.scrubberTrack}
                      role="slider"
                      tabIndex={0}
                      aria-label="Reasoning effort"
                      aria-valuemin={0}
                      aria-valuemax={MODEL_EFFORT_LEVELS.length - 1}
                      aria-valuenow={effortIndex}
                      aria-valuetext={effortLabel}
                      onPointerDown={onTrackPointerDown}
                      onPointerMove={onTrackPointerMove}
                      onKeyDown={onTrackKeyDown}
                      data-effort-slider
                    >
                      {MODEL_EFFORT_LEVELS.map((lvl, idx) => {
                        const activeStop = idx === effortIndex;
                        return (
                          <button
                            key={lvl}
                            type="button"
                            tabIndex={-1}
                            className={[s.scrubberStop, activeStop ? s.scrubberStopOn : '']
                              .join(' ')
                              .trim()}
                            aria-label={MODEL_EFFORT_LABEL[lvl]}
                            title={MODEL_EFFORT_LABEL[lvl]}
                            data-effort-stop={lvl}
                            onClick={(e) => {
                              e.stopPropagation();
                              onChangeEffort?.(lvl);
                            }}
                          >
                            <span className={s.scrubberDot} aria-hidden />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Cascading Submenu Flyout for hovered/active Provider */}
              {!searching && activeGroup && subPos ? (
                <div
                  ref={submenuRef}
                  className={[s.submenu, 'glass'].join(' ')}
                  data-side={subPos.side}
                  data-model-submenu={activeGroup.provider.id}
                  role="listbox"
                  aria-label={`${activeGroup.providerMeta.label} models`}
                  style={{ top: subPos.top, left: subPos.left }}
                  onMouseEnter={clearLeaveTimer}
                  onMouseLeave={scheduleCloseSubmenu}
                  onKeyDown={onSubmenuKeyDown}
                >
                  <div className={s.subList}>
                    {activeGroup.entries.map((entry) => {
                      const isSelected = activeKey === entry.meta.key;
                      return (
                        <button
                          key={entry.meta.key}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          disabled={!entry.configured}
                          className={[
                            s.subRow,
                            isSelected ? s.subRowActive : '',
                            !entry.configured ? s.rowMuted : '',
                          ]
                            .join(' ')
                            .trim()}
                          data-model-option={entry.meta.key}
                          title={
                            entry.configured
                              ? `${entry.meta.key} · ${entry.meta.tagline}`
                              : `Set ${activeGroup.providerMeta.keyEnv} in .env.local to enable`
                          }
                          onClick={() => selectEntry(entry)}
                        >
                          <span className={s.subRowName}>{entry.meta.displayName}</span>
                          {isSelected ? (
                            <span className={s.checkGlyph} aria-hidden>
                              <IconCheck size={13} />
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>

                  {!activeGroup.provider.configured && onManageModels ? (
                    <div className={s.subFoot}>
                      <code className={s.subEnv}>{activeGroup.providerMeta.keyEnv}</code>
                      <button
                        type="button"
                        className={s.subManageBtn}
                        data-model-manage
                        onClick={() => {
                          close(false);
                          onManageModels();
                        }}
                      >
                        Configure →
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </>,
            document.body,
          )
        : null}
    </span>
  );
}

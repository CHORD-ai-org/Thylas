import { useCallback, useRef, useState, type KeyboardEvent } from 'react';
import {
  IconBranch,
  IconCheck,
  IconChecklist,
  IconChevron,
  IconFile,
  IconFileWrite,
  IconLayers,
  IconPause,
  IconShield,
  IconSparkle,
  IconSwap,
  IconTerminal,
} from '../icons';
import { CotRowDetail } from './CotRowDetail';
import { formatElapsed, hasDiffStat } from './format';
import type { CotActionKind, CotDensity, CotItem, CotLocale } from './types';
import s from './coworker-cot.module.css';

function renderActionIcon(action: CotActionKind) {
  const size = 14;
  switch (action) {
    case 'thinking':
      return <IconSparkle size={size} />;
    case 'reflection':
      return <IconCheck size={size} />;
    case 'task.create':
    case 'task.start':
    case 'task.complete':
      return <IconChecklist size={size} />;
    case 'task.block':
      return <IconPause size={size} />;
    case 'gsc.query':
    case 'gsc.snapshot':
      return <IconLayers size={size} />;
    case 'gsc.append':
    case 'gsc.propose':
    case 'component.write':
      return <IconFileWrite size={size} />;
    case 'component.read':
      return <IconFile size={size} />;
    case 'component.exec':
    case 'component.health':
      return <IconTerminal size={size} />;
    case 'coworker.delegate':
    case 'coworker.ask':
    case 'coworker.challenge':
    case 'coworker.handoff':
    case 'coworker.publish':
      return <IconBranch size={size} />;
    case 'topology.switch':
      return <IconSwap size={size} />;
    case 'gate.policy':
    case 'gate.approval':
      return <IconShield size={size} />;
  }
}

export type CoworkerCotTimelineProps = {
  items: CotItem[];
  density?: CotDensity;
  locale?: CotLocale;
  /** Controlled set of expanded row ids. Omit for internal multi-expand state. */
  expandedIds?: ReadonlySet<string>;
  onToggleExpand?: (id: string) => void;
  /** Optional explicit highlighted row id (e.g. currently focused step during replay). */
  activeId?: string | null;
  /** Optional simulated approval decisions keyed by item id. */
  approvalDecisions?: Record<string, 'approved' | 'rejected'>;
  onApprovalDecision?: (id: string, decision: 'approved' | 'rejected') => void;
  /** Show live ticking override for running row (ms). */
  liveElapsedMs?: number;
};

export function CoworkerCotTimeline({
  items,
  density = 'default',
  locale = 'zh',
  expandedIds: controlledExpanded,
  onToggleExpand,
  activeId,
  approvalDecisions,
  onApprovalDecision,
  liveElapsedMs,
}: CoworkerCotTimelineProps) {
  const [internalExpanded, setInternalExpanded] = useState<Set<string>>(() => new Set());
  const rowRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const expandedIds = controlledExpanded ?? internalExpanded;

  const toggle = useCallback(
    (id: string) => {
      if (onToggleExpand) {
        onToggleExpand(id);
        return;
      }
      setInternalExpanded((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
    },
    [onToggleExpand],
  );

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      rowRefs.current[Math.min(index + 1, items.length - 1)]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      rowRefs.current[Math.max(index - 1, 0)]?.focus();
    }
  };

  return (
    <ol
      className={s.timeline}
      data-density={density}
      lang={locale}
      aria-label={locale === 'zh' ? 'Coworker 执行与推理时间线' : 'Coworker reasoning timeline'}
    >
      {items.map((item, idx) => {
        const expandable = Boolean(item.detail) && item.expandable !== false;
        const expanded = expandable && expandedIds.has(item.id);
        const isHighlighted =
          activeId === item.id ||
          item.status === 'active' ||
          item.status === 'running' ||
          expanded;
        const duration =
          item.status === 'running' && typeof liveElapsedMs === 'number'
            ? formatElapsed(liveElapsedMs)
            : formatElapsed(item.durationMs);
        const showDiff = hasDiffStat(item.diff);

        const rowClass = [
          s.rowTrigger,
          isHighlighted ? s.rowBright : '',
          item.status === 'running' ? s.rowRunning : '',
          expandable ? s.rowExpandable : s.rowStatic,
        ]
          .filter(Boolean)
          .join(' ');

        const content = (
          <>
            <span className={s.iconWrap} aria-hidden>
              {renderActionIcon(item.action)}
            </span>

            <span className={s.main}>
              <span className={s.label}>{item.label}</span>
              {item.mono ? <span className={s.inlineMono}>{item.mono}</span> : null}
              {item.target ? <span className={s.target}>{item.target}</span> : null}
              {showDiff ? (
                <span className={s.diffStat}>
                  {item.diff?.added ? <span className={s.diffAdd}>+{item.diff.added}</span> : null}
                  {item.diff?.removed ? (
                    <span className={s.diffDel}>-{item.diff.removed}</span>
                  ) : null}
                </span>
              ) : null}
              {item.tag ? (
                <span
                  className={
                    item.tag.tone === 'ok'
                      ? s.tagOk
                      : item.tag.tone === 'warn'
                        ? s.tagWarn
                        : item.tag.tone === 'error'
                          ? s.tagError
                          : s.tagMuted
                  }
                >
                  {item.tag.label}
                </span>
              ) : null}
              {expandable ? (
                <>
                  {'\u2060'}
                  <span
                    className={[s.chevron, expanded ? s.chevronOpen : ''].filter(Boolean).join(' ')}
                    aria-hidden
                  >
                    <IconChevron size={11} />
                  </span>
                </>
              ) : null}
            </span>

            <span className={s.elapsed}>{duration}</span>
          </>
        );

        return (
          <li key={item.id} className={s.item} data-status={item.status} data-category={item.category}>
            {expandable ? (
              <button
                ref={(el) => {
                  rowRefs.current[idx] = el;
                }}
                type="button"
                className={rowClass}
                aria-expanded={expanded}
                onClick={() => toggle(item.id)}
                onKeyDown={(e) => handleKeyDown(e, idx)}
              >
                {content}
              </button>
            ) : (
              <div className={rowClass} data-static>
                {content}
              </div>
            )}

            {expanded && item.detail ? (
              <div className={s.detailWrap}>
                <CotRowDetail
                  itemId={item.id}
                  detail={item.detail}
                  locale={locale}
                  approvalDecision={approvalDecisions?.[item.id]}
                  onApprovalDecision={onApprovalDecision}
                />
              </div>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

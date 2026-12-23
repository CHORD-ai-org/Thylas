import { useState } from 'react';
import {
  clampRange,
  formatChars,
  type BudgetRange,
  type BudgetSummary,
} from '../../lib/context-budget';
import { Button } from '../../components/ui';
import { IconClose } from '../../components/icons';
import s from './chat.module.css';

/**
 * Inline budget gate (M1-2, D-047: no modals). Expands directly inside the
 * Composer card when bound sources exceed CONTEXT_MAX_CHARS.
 *
 * Offers the three deterministic actions required by MVP-BOUNDARY-SPEC §5.3:
 *   1. Remove a bound source
 *   2. Set an explicit character range on an oversized source
 *   3. Truncate oversized sources proportionally to fit the limit
 */
export function BudgetGate({
  summary,
  onRemove,
  onSetRange,
  onTruncateAll,
}: {
  summary: BudgetSummary;
  onRemove: (id: string) => void;
  onSetRange: (id: string, range: BudgetRange) => void;
  onTruncateAll: () => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [startDraft, setStartDraft] = useState('0');
  const [endDraft, setEndDraft] = useState('0');

  if (!summary.overBudget) return null;

  const openRange = (id: string, totalChars: number, usedChars: number) => {
    setEditingId(id);
    setStartDraft('0');
    setEndDraft(String(Math.min(totalChars, Math.max(0, usedChars))));
  };

  const applyRange = (id: string, totalChars: number) => {
    const start = Number(startDraft);
    const end = Number(endDraft);
    if (!Number.isFinite(start) || !Number.isFinite(end)) return;
    onSetRange(id, clampRange({ start, end }, totalChars));
    setEditingId(null);
  };

  return (
    <div className={s.budgetGate} role="alert" data-budget-gate>
      <div className={s.budgetGateHead}>
        <span className={s.budgetGateTitle}>
          Context over budget by {formatChars(summary.overBy)} chars
        </span>
        <span className={s.budgetGateMeter}>
          {formatChars(summary.used)} / {formatChars(summary.limit)}
        </span>
      </div>

      <p className={s.budgetGateHint}>
        Sending is paused — nothing is truncated silently. Remove a source, pick a range, or truncate to fit.
      </p>

      <ul className={s.budgetList}>
        {summary.entries
          .filter((entry) => !entry.unread && entry.totalChars > 0)
          .sort((a, b) => b.usedChars - a.usedChars)
          .map((entry) => (
            <li key={entry.id} className={s.budgetRow} data-budget-row={entry.id}>
              <div className={s.budgetRowMain}>
                <span className={s.budgetRowName} title={entry.name}>
                  {entry.name}
                </span>
                <span className={s.budgetRowMeta}>
                  {formatChars(entry.usedChars)}
                  {entry.truncated ? ` of ${formatChars(entry.totalChars)} · trimmed` : ' chars'}
                </span>
                <span className={s.budgetRowActions}>
                  <button
                    type="button"
                    className={s.budgetLink}
                    data-budget-range={entry.id}
                    onClick={() => openRange(entry.id, entry.totalChars, entry.usedChars)}
                  >
                    Range
                  </button>
                  <button
                    type="button"
                    className={s.budgetRemove}
                    aria-label={`Remove ${entry.name}`}
                    data-budget-remove={entry.id}
                    onClick={() => onRemove(entry.id)}
                  >
                    <IconClose size={10} />
                  </button>
                </span>
              </div>

              {editingId === entry.id ? (
                <div className={s.budgetRangeForm} data-budget-range-form={entry.id}>
                  <label className={s.budgetRangeLabel}>
                    Start
                    <input
                      type="number"
                      min={0}
                      max={entry.totalChars}
                      value={startDraft}
                      onChange={(e) => setStartDraft(e.target.value)}
                      className={s.budgetRangeInput}
                    />
                  </label>
                  <label className={s.budgetRangeLabel}>
                    End
                    <input
                      type="number"
                      min={0}
                      max={entry.totalChars}
                      value={endDraft}
                      onChange={(e) => setEndDraft(e.target.value)}
                      className={s.budgetRangeInput}
                    />
                  </label>
                  <Button size="sm" onClick={() => applyRange(entry.id, entry.totalChars)}>
                    Apply
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                    Cancel
                  </Button>
                </div>
              ) : null}
            </li>
          ))}
      </ul>

      <div className={s.budgetGateFoot}>
        <Button size="sm" onClick={onTruncateAll} data-budget-truncate>
          Truncate to fit ({formatChars(summary.limit)})
        </Button>
      </div>
    </div>
  );
}

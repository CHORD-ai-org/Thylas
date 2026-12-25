import { useState } from 'react';
import { applyL1WriteBack, restoreSpaceVersion, type L1Target } from '../../state/spaceOverview';
import { pushToast } from '../../state/toast';
import s from './chat.module.css';

const OPTIONS: { target: L1Target; label: string }[] = [
  { target: 'currentFocus', label: 'Set as Current Focus' },
  { target: 'openWork', label: 'Add to Open Work' },
  { target: 'purpose', label: 'Update Purpose' },
  { target: 'nextFocus', label: 'Update Next Focus' },
];

function snippetFrom(plainText: string): string {
  if (typeof window !== 'undefined') {
    const sel = window.getSelection()?.toString().trim() ?? '';
    if (sel.length > 0) return sel.slice(0, 280);
  }
  const firstLine = plainText
    .split('\n')
    .map((line) => line.replace(/^#+\s*/, '').replace(/^[-*]\s*/, '').trim())
    .find((line) => line.length > 0);
  return (firstLine ?? plainText.trim()).slice(0, 280);
}

/**
 * L1 one-click write-back trigger on assistant turns (M1-4).
 * Zero LLM calls: deterministically writes the selected text (or concise lead
 * line) into the local SpaceOverview with provenance and inline Undo.
 */
export function WriteBackMenu({
  workspaceId,
  projectId,
  threadId,
  messageId,
  snapshotId,
  plainText,
}: {
  workspaceId: string;
  projectId: string | null;
  threadId: string;
  messageId: string;
  snapshotId?: string;
  plainText: string;
}) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<{ version: number; previousVersion: number; label: string } | null>(null);

  const commit = (target: L1Target, label: string) => {
    const excerpt = snippetFrom(plainText);
    if (!excerpt) return;
    const result = applyL1WriteBack(workspaceId, projectId, target, excerpt, {
      threadId,
      messageId,
      ...(snapshotId ? { snapshotId } : {}),
      excerpt,
      updatedBy: 'user',
      at: new Date().toISOString(),
    });
    setOpen(false);
    if (result) {
      setSaved({
        version: result.overview.version,
        previousVersion: result.previousVersion,
        label,
      });
      pushToast({
        message: `Purpose Space updated (v${result.overview.version})`,
        detail: label,
        tone: 'ok',
        action:
          result.previousVersion > 0
            ? {
                label: 'Undo',
                onClick: () => {
                  restoreSpaceVersion(workspaceId, projectId, result.previousVersion);
                  setSaved(null);
                },
              }
            : undefined,
      });
    }
  };

  const undo = () => {
    if (!saved || saved.previousVersion <= 0) {
      setSaved(null);
      return;
    }
    restoreSpaceVersion(workspaceId, projectId, saved.previousVersion);
    setSaved(null);
  };

  return (
    <span className={s.writeBackWrap}>
      <button
        type="button"
        className={s.footBtn}
        aria-expanded={open}
        onClick={() => {
          setSaved(null);
          setOpen((v) => !v);
        }}
        data-purpose-writeback
      >
        To Purpose
      </button>

      {open ? (
        <div className={[s.writeBackPopover, 'glass'].join(' ')} role="menu" data-purpose-writeback-menu>
          <p className={s.popoverTitle}>Write to Purpose Space (L1)</p>
          {OPTIONS.map((opt) => (
            <button
              key={opt.target}
              type="button"
              role="menuitem"
              className={s.popoverRow}
              data-writeback-target={opt.target}
              onClick={() => commit(opt.target, opt.label)}
            >
              {opt.label}
            </button>
          ))}
          <p className={s.popoverNote}>Uses selected text, or the first line. Zero LLM calls.</p>
        </div>
      ) : null}

      {saved ? (
        <span className={s.writeBackSaved} data-writeback-saved>
          Saved v{saved.version}
          {saved.previousVersion > 0 ? (
            <button type="button" className={s.purposeLink} onClick={undo} data-writeback-undo>
              Undo
            </button>
          ) : null}
        </span>
      ) : null}
    </span>
  );
}

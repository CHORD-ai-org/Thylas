import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { routes } from '../../lib/routes';
import {
  addSpaceWorkItem,
  removeSpaceWorkItem,
  restoreSpaceVersion,
  serializeSpaceOverview,
  spaceScopeKey,
  toggleSpaceWorkItem,
  updateSpaceFields,
  useSpaceOverview,
} from '../../state/spaceOverview';
import { Button, IconButton } from '../../components/ui';
import { IconCheck, IconChevron, IconClose, IconPlus } from '../../components/icons';
import s from './chat.module.css';

/**
 * Flat editorial Purpose Space sheet (Claude-style slide-over, zero nested
 * gray-boxes-inside-gray-boxes). Opens on demand from the header `Purpose` pill.
 */
export function PurposePanel({
  workspaceId,
  projectId,
  bound,
  onToggleBind,
  onClose,
}: {
  workspaceId: string;
  projectId: string | null;
  bound: boolean;
  onToggleBind?: (scopeKey: string, sizeChars: number) => void;
  onClose?: () => void;
}) {
  const navigate = useNavigate();
  const record = useSpaceOverview(workspaceId, projectId);
  const { current, revisions } = record;
  const scopeKey = spaceScopeKey(workspaceId, projectId);

  const [editing, setEditing] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [newWork, setNewWork] = useState('');
  const [purposeDraft, setPurposeDraft] = useState('');
  const [focusDraft, setFocusDraft] = useState('');
  const [nextDraft, setNextDraft] = useState('');

  const isEmpty =
    current.version === 0 &&
    !current.purpose &&
    !current.currentFocus &&
    current.openWork.length === 0 &&
    !current.nextFocus;

  const startEdit = () => {
    setPurposeDraft(current.purpose);
    setFocusDraft(current.currentFocus);
    setNextDraft(current.nextFocus);
    setEditing(true);
  };

  const saveEdit = () => {
    updateSpaceFields(workspaceId, projectId, {
      purpose: purposeDraft.trim(),
      currentFocus: focusDraft.trim(),
      nextFocus: nextDraft.trim(),
    });
    setEditing(false);
  };

  const submitWork = () => {
    if (!newWork.trim()) return;
    addSpaceWorkItem(workspaceId, projectId, newWork);
    setNewWork('');
  };

  const sizeChars = current.version > 0 ? serializeSpaceOverview(current).length : 0;

  return (
    <div className={s.purposeSheetInner} data-inspector-purpose>
      <div className={s.purposeTop}>
        <div className={s.purposeTitleRow}>
          <span className={s.purposeHeading}>Purpose Space</span>
          <span className={s.purposeVer} data-purpose-version>
            v{current.version}
          </span>
        </div>
        <div className={s.purposeTopActions}>
          {onToggleBind ? (
            <button
              type="button"
              className={[s.purposeBindBtn, bound ? s.purposeBindOn : ''].join(' ').trim()}
              onClick={() => onToggleBind(scopeKey, sizeChars)}
              data-purpose-bind
            >
              {bound ? 'Bound' : 'Bind'}
            </button>
          ) : null}
          {onClose ? (
            <IconButton label="Close Purpose Space" onClick={onClose} data-inspector-close>
              <IconClose size={13} />
            </IconButton>
          ) : null}
        </div>
      </div>

      <div className={s.purposeScroll}>
        {editing ? (
          <div className={s.purposeForm} data-purpose-form>
            <label className={s.purposeField}>
              <span className={s.purposeLabel}>Purpose</span>
              <textarea
                className={s.purposeTextarea}
                rows={2}
                value={purposeDraft}
                onChange={(e) => setPurposeDraft(e.target.value)}
                placeholder="What is this project trying to achieve?"
              />
            </label>
            <label className={s.purposeField}>
              <span className={s.purposeLabel}>Current focus</span>
              <textarea
                className={s.purposeTextarea}
                rows={2}
                value={focusDraft}
                onChange={(e) => setFocusDraft(e.target.value)}
                placeholder="What are we actively working on?"
              />
            </label>
            <label className={s.purposeField}>
              <span className={s.purposeLabel}>Next focus</span>
              <textarea
                className={s.purposeTextarea}
                rows={2}
                value={nextDraft}
                onChange={(e) => setNextDraft(e.target.value)}
                placeholder="What comes next?"
              />
            </label>
            <div className={s.purposeFormActions}>
              <Button size="sm" variant="primary" onClick={saveEdit} data-purpose-save>
                Save
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <div className={s.purposeBody} data-purpose-card>
            {isEmpty ? (
              <p className={s.purposeEmpty}>
                Nothing recorded yet. Click <strong>Edit</strong> below, or use <strong>To Purpose</strong> on any assistant answer.
              </p>
            ) : (
              <>
                {current.purpose ? (
                  <div className={s.purposeBlock}>
                    <span className={s.purposeLabel}>Purpose</span>
                    <p className={s.purposeText}>{current.purpose}</p>
                  </div>
                ) : null}

                {current.currentFocus ? (
                  <div className={s.purposeBlock}>
                    <span className={s.purposeLabel}>Current focus</span>
                    <p className={s.purposeText}>{current.currentFocus}</p>
                  </div>
                ) : null}

                {current.openWork.length > 0 ? (
                  <div className={s.purposeBlock}>
                    <span className={s.purposeLabel}>Open work</span>
                    <ul className={s.purposeWorkList}>
                      {current.openWork.map((item) => (
                        <li
                          key={item.id}
                          className={[s.purposeWorkItem, item.status === 'done' ? s.purposeWorkDone : ''].join(' ').trim()}
                        >
                          <button
                            type="button"
                            className={s.purposeCheck}
                            aria-label={item.status === 'done' ? `Reopen ${item.text}` : `Complete ${item.text}`}
                            aria-pressed={item.status === 'done'}
                            onClick={() => toggleSpaceWorkItem(workspaceId, projectId, item.id)}
                          >
                            {item.status === 'done' ? <IconCheck size={10} /> : null}
                          </button>
                          <span className={s.purposeWorkText}>{item.text}</span>
                          <button
                            type="button"
                            className={s.purposeWorkRemove}
                            aria-label={`Remove ${item.text}`}
                            onClick={() => removeSpaceWorkItem(workspaceId, projectId, item.id)}
                          >
                            <IconClose size={9} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {current.nextFocus ? (
                  <div className={s.purposeBlock}>
                    <span className={s.purposeLabel}>Next focus</span>
                    <p className={s.purposeText}>{current.nextFocus}</p>
                  </div>
                ) : null}
              </>
            )}

            <div className={s.purposeAddWork}>
              <input
                type="text"
                className={s.purposeWorkInput}
                placeholder="Add open work…"
                aria-label="Add open work"
                value={newWork}
                onChange={(e) => setNewWork(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') submitWork();
                }}
              />
              <button
                type="button"
                className={s.purposeWorkAddBtn}
                aria-label="Add work item"
                disabled={!newWork.trim()}
                onClick={submitWork}
              >
                <IconPlus size={12} />
              </button>
            </div>

            <div className={s.purposeFoot}>
              <button type="button" className={s.purposeLink} onClick={startEdit} data-purpose-edit>
                Edit
              </button>
              {revisions.length > 0 ? (
                <button
                  type="button"
                  className={s.purposeLink}
                  aria-expanded={historyOpen}
                  onClick={() => setHistoryOpen((v) => !v)}
                  data-purpose-history-toggle
                >
                  <IconChevron size={10} dir={historyOpen ? 'down' : 'right'} />
                  <span>History ({revisions.length})</span>
                </button>
              ) : null}
              {current.lastProvenance ? (
                <button
                  type="button"
                  className={s.purposeProv}
                  title="Jump to originating thread"
                  onClick={() => navigate(routes.chatConversation(current.lastProvenance!.threadId))}
                >
                  from thread
                </button>
              ) : null}
            </div>

            {historyOpen && revisions.length > 0 ? (
              <ul className={s.purposeHistory} data-purpose-history>
                {revisions.map((rev) => (
                  <li key={rev.version} className={s.purposeRevRow}>
                    <span className={s.purposeRevVer}>v{rev.version}</span>
                    <span className={s.purposeRevText} title={rev.currentFocus || rev.purpose || rev.nextFocus}>
                      {rev.currentFocus || rev.purpose || rev.nextFocus || `${rev.openWork.length} items`}
                    </span>
                    <button
                      type="button"
                      className={s.purposeLink}
                      data-purpose-restore={rev.version}
                      onClick={() => restoreSpaceVersion(workspaceId, projectId, rev.version)}
                    >
                      Restore
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}

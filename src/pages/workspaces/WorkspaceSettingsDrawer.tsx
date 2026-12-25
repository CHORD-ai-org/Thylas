import { useEffect, useState, type CSSProperties } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Workspace, WorkspaceAccent } from '../../data/types';
import { plural } from '../../data/selectors';
import { routes } from '../../lib/routes';
import { useApp } from '../../state/app';
import {
  addMembership,
  coworkersView,
  removeMembership,
  useCoworkers,
} from '../../state/coworkers';
import { pushToast } from '../../state/toast';
import {
  MAX_WORKSPACE_DESCRIPTION,
  MAX_WORKSPACE_NAME,
  WORKSPACE_ACCENTS,
  deleteWorkspace,
  updateWorkspace,
  workspaceAccentOf,
} from '../../state/workspaces';
import { CoworkerAvatar } from '../../components/CoworkerAvatar';
import { Button, IconButton, SelectMenu } from '../../components/ui';
import { IconClose } from '../../components/icons';
import s from '../workspaceHome.module.css';

function deleteSummaryText(ws: Workspace): string {
  const parts = [
    ws.counts.files > 0 ? plural(ws.counts.files, 'file') : null,
    ws.counts.boards > 0 ? plural(ws.counts.boards, 'board') : null,
    ws.counts.processes > 0 ? plural(ws.counts.processes, 'process', 'processes') : null,
    ws.counts.notes > 0 ? plural(ws.counts.notes, 'note') : null,
  ].filter((part): part is string => part !== null);
  if (parts.length === 0) return 'This workspace is empty. Only its name will be removed.';
  return `Its ${parts.join(', ')} will be removed with it. There is no undo.`;
}

export function WorkspaceSettingsDrawer({
  workspace,
  open,
  onClose,
}: {
  workspace: Workspace;
  open: boolean;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const { closeTabsFor } = useApp();
  useCoworkers();

  const currentAccent = workspaceAccentOf(workspace);
  const [name, setName] = useState(workspace.name);
  const [description, setDescription] = useState(workspace.description ?? '');
  const [accent, setAccent] = useState<WorkspaceAccent>(currentAccent);
  const [error, setError] = useState<string | null>(null);
  const [enrollId, setEnrollId] = useState('none');
  const [enrollRole, setEnrollRole] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setName(workspace.name);
    setDescription(workspace.description ?? '');
    setAccent(workspaceAccentOf(workspace));
    setError(null);
    setConfirmDelete(false);
  }, [workspace.id, workspace.name, workspace.description, workspace.accent, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const dirty =
    name.trim() !== workspace.name ||
    description.trim() !== (workspace.description ?? '') ||
    accent !== currentAccent;

  const allCoworkers = coworkersView();
  const enrolled = allCoworkers.filter((c) => c.memberships.some((m) => m.wsId === workspace.id));
  const available = allCoworkers.filter((c) => !c.memberships.some((m) => m.wsId === workspace.id));

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const res = updateWorkspace(workspace.id, { name, description, accent });
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setError(null);
    pushToast({ message: `Saved workspace “${res.workspace.name}”`, tone: 'ok' });
  };

  const handleDelete = () => {
    const summary = deleteWorkspace(workspace.id);
    closeTabsFor(`/w/${workspace.id}`);
    onClose();
    if (summary) {
      pushToast({ message: `Deleted workspace “${summary.name}”`, tone: 'warn' });
    }
    navigate(routes.overview());
  };

  return (
    <div
      className={s.drawerBackdrop}
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className={s.drawer} role="dialog" aria-label={`Workspace settings: ${workspace.name}`} data-ws-settings-drawer>
        <div className={s.drawerHead}>
          <div className={s.drawerHeadLead}>
            <span
              className={s.monogramSm}
              style={{ '--ws-hue': `var(--cover-${accent})` } as CSSProperties}
            >
              {(name.trim() || workspace.name).slice(0, 1).toUpperCase()}
            </span>
            <div>
              <h2 className={s.drawerTitle}>Workspace settings</h2>
              <p className={s.drawerSub}>
                {workspace.scope === 'org' ? `Shared · ${workspace.members} members` : 'Personal workspace'}
              </p>
            </div>
          </div>
          <IconButton label="Close workspace settings" onClick={onClose}>
            <IconClose size={14} />
          </IconButton>
        </div>

        <div className={s.drawerBody}>
          <form className={s.drawerSection} onSubmit={save}>
            <div className={s.drawerSectionHead}>
              <h3 className={s.drawerSectionTitle}>Identity & appearance</h3>
              {dirty ? (
                <Button type="submit" size="sm" variant="primary" data-ws-save>
                  Save changes
                </Button>
              ) : null}
            </div>

            <label className={s.fieldBlock}>
              <span className={s.fieldLabel}>Name</span>
              <input
                className={s.input}
                value={name}
                maxLength={MAX_WORKSPACE_NAME}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError(null);
                }}
                data-ws-rename-input
              />
            </label>

            <label className={s.fieldBlock}>
              <span className={s.fieldLabel}>Purpose / description</span>
              <textarea
                className={s.textarea}
                rows={2}
                value={description}
                maxLength={MAX_WORKSPACE_DESCRIPTION}
                placeholder="What work belongs in this workspace…"
                onChange={(e) => setDescription(e.target.value)}
              />
            </label>

            <div className={s.fieldBlock}>
              <span className={s.fieldLabel}>Workspace accent mark</span>
              <div className={s.swatches} role="group" aria-label="Workspace accent color">
                {WORKSPACE_ACCENTS.map((hue) => (
                  <button
                    key={hue}
                    type="button"
                    className={[s.swatch, accent === hue ? s.swatchOn : ''].join(' ').trim()}
                    style={{ background: `var(--cover-${hue})` }}
                    aria-label={`Accent ${hue}`}
                    onClick={() => setAccent(hue)}
                  />
                ))}
              </div>
            </div>

            {error ? <p className={s.fieldError}>{error}</p> : null}
          </form>

          <section className={s.drawerSection}>
            <div className={s.drawerSectionHead}>
              <h3 className={s.drawerSectionTitle}>Enrolled Coworkers ({enrolled.length})</h3>
            </div>
            <p className={s.drawerNote}>
              Employment grants workspace-level access. Removing a colleague ends future access while keeping attributed outputs intact.
            </p>
            {enrolled.length === 0 ? (
              <p className={s.drawerNote}>No coworkers enrolled in this workspace yet.</p>
            ) : (
              <div className={s.rosterList}>
                {enrolled.map((cw) => {
                  const role = cw.memberships.find((m) => m.wsId === workspace.id)?.role ?? 'member';
                  return (
                    <div key={cw.id} className={s.rosterRow}>
                      <CoworkerAvatar id={cw.id} size={28} />
                      <div className={s.rosterCopy}>
                        <span className={s.rosterName}>{cw.name}</span>
                        <span className={s.rosterRole}>{role}</span>
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          removeMembership(cw.id, workspace.id);
                          pushToast({ message: `Removed ${cw.name} from ${workspace.name}`, tone: 'plain' });
                        }}
                      >
                        Remove
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}

            {available.length > 0 ? (
              <div className={s.enrollBar}>
                <SelectMenu
                  size="sm"
                  placement="up"
                  ariaLabel="Coworker to enroll"
                  value={enrollId}
                  options={[
                    { value: 'none', label: 'Enroll coworker…' },
                    ...available.map((cw) => ({ value: cw.id, label: cw.name })),
                  ]}
                  onChange={setEnrollId}
                />
                <input
                  className={s.inputSm}
                  placeholder="Role in workspace"
                  value={enrollRole}
                  onChange={(e) => setEnrollRole(e.target.value)}
                />
                <Button
                  size="sm"
                  disabled={enrollId === 'none'}
                  onClick={() => {
                    const target = available.find((c) => c.id === enrollId);
                    if (!target) return;
                    addMembership(target.id, workspace.id, enrollRole || 'collaborates');
                    setEnrollId('none');
                    setEnrollRole('');
                    pushToast({ message: `Enrolled ${target.name} in ${workspace.name}`, tone: 'ok' });
                  }}
                >
                  Enroll
                </Button>
              </div>
            ) : null}
          </section>

          <section className={s.drawerSection}>
            <div className={s.drawerSectionHead}>
              <h3 className={s.drawerSectionTitle}>Danger zone</h3>
            </div>
            {confirmDelete ? (
              <div className={s.confirmBox} role="group" aria-label={`Delete ${workspace.name}`}>
                <p className={s.confirmTitle}>Delete “{workspace.name}”?</p>
                <p className={s.drawerNote}>{deleteSummaryText(workspace)}</p>
                <div className={s.confirmActions}>
                  <Button size="sm" className={s.dangerBtn} onClick={handleDelete} data-ws-confirm-delete>
                    Delete workspace
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>
                    Keep it
                  </Button>
                </div>
              </div>
            ) : (
              <div>
                <p className={s.drawerNote}>
                  Permanently remove this workspace and its local notes.
                </p>
                <div style={{ marginTop: 10 }}>
                  <Button size="sm" onClick={() => setConfirmDelete(true)} data-ws-delete-open>
                    Delete workspace
                  </Button>
                </div>
              </div>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}

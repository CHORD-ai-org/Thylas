import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Coworker } from '../../data/coworkers';
import { getWorkspace, workspaces } from '../../data/selectors';
import { defaultMindFramework, mindFrameworkRows } from '../../lib/coworkers';
import { routes } from '../../lib/routes';
import {
  addMembership,
  removeCoworker,
  removeMembership,
  saveAvatarConfig,
  saveResponsibilities,
  setCoworkerStatus,
} from '../../state/coworkers';
import { pushToast } from '../../state/toast';
import { AvatarStudio } from '../../components/AvatarStudio';
import { Button, IconButton, SelectMenu } from '../../components/ui';
import { IconClose } from '../../components/icons';
import a from '../artifacts/artifacts.module.css';
import c from './coworker.module.css';
import s from './coworkerStudio.module.css';

export function GovernanceDrawer({
  coworker,
  open,
  onClose,
}: {
  coworker: Coworker;
  open: boolean;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const [forWork, setForWork] = useState<string | null>(null);
  const [notFor, setNotFor] = useState<string | null>(null);
  const [output, setOutput] = useState<string | null>(null);
  const [addWs, setAddWs] = useState('none');
  const [addRole, setAddRole] = useState('');
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const resp = coworker.responsibilities;
  const dirty = forWork !== null || notFor !== null || output !== null;
  const joinable = workspaces().filter((w) => !coworker.memberships.some((m) => m.wsId === w.id));

  const save = () => {
    saveResponsibilities(coworker.id, {
      forWork: forWork ?? resp.forWork,
      notFor: notFor ?? resp.notFor,
      output: output ?? resp.output,
    });
    setForWork(null);
    setNotFor(null);
    setOutput(null);
    pushToast({ message: `Saved ${coworker.name}'s responsibilities`, tone: 'ok' });
  };

  return (
    <div
      className={s.drawerBackdrop}
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className={s.drawer} role="dialog" aria-label={`Configure ${coworker.name}`} data-governance-drawer>
        <div className={s.drawerHead}>
          <div>
            <h2 className={s.drawerTitle}>Configure {coworker.name}</h2>
            <p className={s.drawerNote}>Portrait, charter, workspace employment, and lifecycle.</p>
          </div>
          <IconButton label="Close configuration" onClick={onClose}>
            <IconClose size={14} />
          </IconButton>
        </div>

        <div className={s.drawerBody}>
          <section className={s.drawerSection}>
            <div className={s.drawerSectionHead}>
              <h3 className={s.drawerSectionTitle}>Portrait & Visual Identity</h3>
            </div>
            <AvatarStudio
              coworkerId={coworker.id}
              name={coworker.name}
              role={coworker.responsibilities.forWork.slice(0, 80)}
              description={coworker.description}
              value={coworker.avatar}
              onChange={(next) => saveAvatarConfig(coworker.id, next)}
            />
          </section>

          <section className={s.drawerSection}>
            <div className={s.drawerSectionHead}>
              <h3 className={s.drawerSectionTitle}>Responsibilities</h3>
              {dirty ? (
                <Button size="sm" variant="primary" onClick={save} data-save-responsibilities>
                  Save changes
                </Button>
              ) : null}
            </div>
            <div className={c.briefBlock}>
              <span className={c.briefLabel}>Responsible for</span>
              <textarea
                className={c.briefInput}
                aria-label="Responsible for"
                rows={3}
                value={forWork ?? resp.forWork}
                onChange={(e) => setForWork(e.target.value)}
              />
            </div>
            <div className={c.briefBlock}>
              <span className={c.briefLabel}>Not responsible for</span>
              <textarea
                className={c.briefInput}
                aria-label="Not responsible for"
                rows={2}
                value={notFor ?? resp.notFor}
                onChange={(e) => setNotFor(e.target.value)}
              />
            </div>
            <div className={c.briefBlock} style={{ borderBottom: 0 }}>
              <span className={c.briefLabel}>What good output looks like</span>
              <textarea
                className={c.briefInput}
                aria-label="What good output looks like"
                rows={2}
                value={output ?? resp.output}
                onChange={(e) => setOutput(e.target.value)}
              />
            </div>
          </section>

          <section className={s.drawerSection}>
            <div className={s.drawerSectionHead}>
              <h3 className={s.drawerSectionTitle}>Workspace Employment</h3>
            </div>
            <p className={s.drawerNote}>
              Membership grants access — removal ends future access without rewriting past attributed work.
            </p>
            {coworker.memberships.length === 0 ? (
              <p className={s.drawerNote}>No workspace memberships yet.</p>
            ) : (
              <div>
                {coworker.memberships.map((m) => (
                  <div key={m.wsId} className={c.membershipRow}>
                    <span className={c.membershipName}>{getWorkspace(m.wsId)?.name ?? m.wsId}</span>
                    <span className={c.membershipRole}>{m.role}</span>
                    <Button
                      size="sm"
                      onClick={() => {
                        removeMembership(coworker.id, m.wsId);
                        pushToast({ message: 'Workspace membership removed', tone: 'plain' });
                      }}
                      data-remove-membership={m.wsId}
                    >
                      Remove
                    </Button>
                  </div>
                ))}
              </div>
            )}
            {joinable.length > 0 ? (
              <div className={a.filterRow} style={{ marginTop: 6 }}>
                <SelectMenu
                  size="sm"
                  placement="up"
                  ariaLabel="Workspace to join"
                  value={addWs}
                  options={[
                    { value: 'none', label: 'Choose workspace…' },
                    ...joinable.map((w) => ({ value: w.id, label: w.name })),
                  ]}
                  onChange={setAddWs}
                />
                <input
                  className={a.input}
                  style={{ width: 160 }}
                  aria-label="Role in this workspace"
                  placeholder="Role here"
                  value={addRole}
                  onChange={(e) => setAddRole(e.target.value)}
                />
                <Button
                  size="sm"
                  disabled={addWs === 'none'}
                  onClick={() => {
                    addMembership(coworker.id, addWs, addRole);
                    setAddWs('none');
                    setAddRole('');
                    pushToast({ message: 'Workspace membership added', tone: 'ok' });
                  }}
                  data-add-membership
                >
                  Add
                </Button>
              </div>
            ) : null}
          </section>

          <section className={s.drawerSection} data-mind-framework>
            <div className={s.drawerSectionHead}>
              <h3 className={s.drawerSectionTitle}>
                Mind Framework (v{coworker.mindFramework?.version ?? 1})
              </h3>
            </div>
            <p className={s.drawerNote}>
              Declared configuration shown read-only; runtime enforcement connects with the agent
              execution layer.
            </p>
            <div>
              {mindFrameworkRows(coworker.mindFramework ?? defaultMindFramework()).map((row) => (
                <div className={c.briefBlock} key={row.label}>
                  <span className={c.briefLabel}>{row.label}</span>
                  <p className={c.briefBody}>{row.value}</p>
                </div>
              ))}
            </div>
          </section>

          <section className={s.drawerSection}>
            <div className={s.drawerSectionHead}>
              <h3 className={s.drawerSectionTitle}>Status & Lifecycle</h3>
            </div>
            <p className={s.drawerNote}>
              Currently <strong>{coworker.status}</strong>.{' '}
              {coworker.status === 'paused'
                ? 'Paused: new runs and event triggers are blocked; records stay intact.'
                : 'Active: available for delegation inside granted workspaces.'}
            </p>
            <div className={a.sideActions}>
              <Button
                size="sm"
                onClick={() => {
                  const next = coworker.status === 'paused' ? 'active' : 'paused';
                  setCoworkerStatus(coworker.id, next);
                  pushToast({
                    message: `${coworker.name} is now ${next}`,
                    tone: next === 'active' ? 'ok' : 'warn',
                  });
                }}
                data-config-status
              >
                {coworker.status === 'paused' ? 'Resume' : 'Pause'}
              </Button>
              {!confirming ? (
                <Button size="sm" onClick={() => setConfirming(true)} data-coworker-delete>
                  Delete
                </Button>
              ) : null}
            </div>
            {confirming ? (
              <div className={a.confirmInline} role="group" aria-label={`Delete ${coworker.name}`}>
                <span>
                  Delete “{coworker.name}”? Attributed artifacts stay intact; memberships end.
                </span>
                <span style={{ display: 'inline-flex', gap: 6 }}>
                  <Button
                    size="sm"
                    className={a.danger}
                    onClick={() => {
                      removeCoworker(coworker.id);
                      pushToast({ message: `Deleted ${coworker.name}`, tone: 'warn' });
                      navigate(routes.coworkers());
                    }}
                  >
                    Delete
                  </Button>
                  <Button size="sm" onClick={() => setConfirming(false)}>
                    Cancel
                  </Button>
                </span>
              </div>
            ) : null}
          </section>
        </div>
      </aside>
    </div>
  );
}

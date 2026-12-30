import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { routes } from '../../lib/routes';
import { streamChat } from '../../services/ai/stream';
import { getAiEffort, useAiSelection } from '../../state/ai';
import {
  addContextSource,
  addUserMessage,
  appendDelta,
  beginAssistantMessage,
  finishAssistantMessage,
  newConversation,
  openConversation,
  setDock,
  useChat,
} from '../../state/chat';
import {
  coworkerById,
  coworkersView,
  removeCoworker,
  setCoworkerStatus,
  useCoworkers,
} from '../../state/coworkers';
import { pushToast } from '../../state/toast';
import { CoworkerAvatar } from '../../components/CoworkerAvatar';
import { Button, EmptyState } from '../../components/ui';
import { ModelSwitcher } from '../../shell/ModelSwitcher';
import { PlainLayout } from '../../shell/layouts';
import { WorkFootprintLens } from './WorkFootprintLens';
import { MemoryMapLens } from './MemoryMapLens';
import { CollaborationGraphLens } from './CollaborationGraphLens';
import { GovernanceDrawer } from './GovernanceDrawer';
import a from '../artifacts/artifacts.module.css';
import s from './coworkerStudio.module.css';

type LensId = 'footprint' | 'memory' | 'collaboration';

function parseLens(raw: string | undefined): LensId {
  if (raw === 'memory') return 'memory';
  if (raw === 'collaboration') return 'collaboration';
  return 'footprint';
}

/**
 * Coworker Detail v2.0 — Living Desk + Three Interactive Visual Lenses
 * (Work Footprint · Memory Map · Collaboration Graph) + Slide-Over Governance Drawer.
 */
export function CoworkerDetail() {
  const { coworkerId, lens: rawLens } = useParams();
  const navigate = useNavigate();
  useCoworkers();
  const chat = useChat();
  const selection = useAiSelection();

  const coworker = coworkerById(coworkerId);
  const activeLens = parseLens(rawLens);
  const [drawerOpen, setDrawerOpen] = useState(rawLens === 'config');
  const [prompt, setPrompt] = useState('');
  const [target, setTarget] = useState<'dock' | 'thread'>('dock');

  useEffect(() => {
    if (rawLens === 'config') setDrawerOpen(true);
  }, [rawLens]);

  /* ⌘J toggles ChatDock from anywhere on the Coworker studio. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setDock(!chat.dock.open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [chat.dock.open]);

  if (!coworker) {
    return (
      <PlainLayout size="console">
        <EmptyState
          title="No such coworker"
          hint="Deleted in this session or never created."
          action={
            <Link to={routes.coworkers()} className={a.linkArrow}>
              Back to Coworkers
            </Link>
          }
        />
      </PlainLayout>
    );
  }

  const peerCount = Math.max(0, coworkersView().length - 1);
  const memoryCount = coworker.pinnedArtifactIds.length + 2 + coworker.memberships.length + 1;

  const startThread = (initialPrompt?: string) => {
    const created = newConversation({ coworkerId: coworker.id });
    addContextSource(created.id, {
      kind: 'note',
      name: coworker.name,
      detail: `coworker — ${coworker.responsibilities.forWork.slice(0, 90)}`,
    });
    openConversation(created.id);

    const text = initialPrompt?.trim();
    if (!text) {
      if (target === 'dock') {
        setDock(true);
      } else {
        navigate(routes.chatConversation(created.id));
      }
      return;
    }

    addUserMessage(created.id, text);
    const assistant = beginAssistantMessage(created.id);
    if (target === 'dock') {
      setDock(true);
    } else {
      navigate(routes.chatConversation(created.id));
    }

    const controller = new AbortController();
    void streamChat(
      text,
      [],
      controller.signal,
      (chunk) => appendDelta(created.id, assistant.id, chunk),
      selection,
      getAiEffort(),
    ).then((result) => {
      if (result.ok) {
        finishAssistantMessage(
          created.id,
          assistant.id,
          result.stopped ? { stopped: true } : { model: result.model || 'model unknown', ms: result.ms },
        );
      } else {
        finishAssistantMessage(created.id, assistant.id, { error: result.error });
      }
    });
  };

  const handleSubmit = () => {
    const text = prompt.trim();
    if (!text || coworker.status !== 'active') return;
    setPrompt('');
    startThread(text);
  };

  const switchLens = (next: LensId) => {
    if (next === 'footprint') {
      navigate(routes.coworker(coworker.id));
    } else {
      navigate(`${routes.coworker(coworker.id)}/${next}`);
    }
  };

  const toggleStatus = () => {
    const next = coworker.status === 'active' ? 'paused' : 'active';
    setCoworkerStatus(coworker.id, next);
    pushToast({
      message: `${coworker.name} is now ${next}`,
      tone: next === 'active' ? 'ok' : 'warn',
      action: {
        label: 'Undo',
        onClick: () => setCoworkerStatus(coworker.id, coworker.status),
      },
    });
  };

  const closeDrawer = () => {
    setDrawerOpen(false);
    if (rawLens === 'config') {
      navigate(routes.coworker(coworker.id), { replace: true });
    }
  };

  return (
    <PlainLayout size="console">
      <div className={s.studio} data-coworker-studio>
        <Link to={routes.coworkers()} className={s.backLink}>
          ← Coworkers
        </Link>

        {/* Identity & Presence Hero */}
        <header className={s.hero}>
          <div className={s.heroLeft}>
            <span className={s.heroPlate}>
              <CoworkerAvatar id={coworker.id} size={72} />
            </span>
            <div className={s.heroInfo}>
              <div className={s.heroTitleRow}>
                <h1 className={s.heroTitle}>{coworker.name}</h1>
                <span className={s.statusPill} data-status={coworker.status}>
                  <span className={s.statusDot} />
                  {coworker.status}
                </span>
              </div>
              <p className={s.heroDesc}>
                {coworker.description || coworker.responsibilities.forWork}
              </p>
              <span className={s.heroPresence}>
                {coworker.memberships.length} workspace{coworker.memberships.length === 1 ? '' : 's'}
                {' · '}
                {coworker.pinnedArtifactIds.length} pinned artifact
                {coworker.pinnedArtifactIds.length === 1 ? '' : 's'}
                {' · '}
                Mind v{coworker.mindFramework?.version ?? 1}
              </span>
            </div>
          </div>

          <div className={s.heroActions}>
            <Button
              size="sm"
              variant="primary"
              disabled={coworker.status !== 'active'}
              onClick={() => startThread()}
              data-coworker-engage
            >
              + New Thread
            </Button>
            {coworker.status === 'active' || coworker.status === 'paused' ? (
              <Button size="sm" onClick={toggleStatus} data-coworker-pause>
                {coworker.status === 'active' ? 'Pause' : 'Resume'}
              </Button>
            ) : null}
            <Button
              size="sm"
              onClick={() => setDrawerOpen(true)}
              data-coworker-config
            >
              Configure
            </Button>
          </div>
        </header>

        {/* Floating Quick-Engage / Delegate Bar */}
        <div className={s.engageBar} data-coworker-conversation>
          <textarea
            className={s.engageInput}
            rows={1}
            disabled={coworker.status !== 'active'}
            placeholder={
              coworker.status === 'active'
                ? `Delegate a task or start a thread with ${coworker.name}…`
                : `${coworker.name} is paused — resume to delegate new work.`
            }
            aria-label={`Delegate to ${coworker.name}`}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit();
              }
            }}
          />
          <div className={s.engageFoot}>
            <div className={s.engageLeft}>
              <span className={s.engageHint}>
                Binds {coworker.name} as explicit context · ⌘J toggles Dock
              </span>
            </div>
            <div className={s.engageRight}>
              <ModelSwitcher size="sm" align="right" placement="auto" />
              <div className={s.targetToggle} role="group" aria-label="Open conversation target">
                <button
                  type="button"
                  className={[s.targetBtn, target === 'dock' ? s.targetBtnOn : ''].join(' ').trim()}
                  onClick={() => setTarget('dock')}
                >
                  Dock ⌘J
                </button>
                <button
                  type="button"
                  className={[s.targetBtn, target === 'thread' ? s.targetBtnOn : ''].join(' ').trim()}
                  onClick={() => setTarget('thread')}
                >
                  Full Thread
                </button>
              </div>
              <Button
                size="sm"
                variant="primary"
                disabled={coworker.status !== 'active' || prompt.trim() === ''}
                onClick={handleSubmit}
              >
                Send ↗
              </Button>
            </div>
          </div>
        </div>

        {/* Conditional Paused Attention Ribbon */}
        {coworker.status === 'paused' ? (
          <div className={s.ribbon}>
            <span>
              <span className={s.ribbonTag}>Paused</span>
              New runs and event triggers are muted. Past work and attributions remain intact.
            </span>
            <Button size="sm" onClick={toggleStatus}>
              Resume {coworker.name}
            </Button>
          </div>
        ) : null}

        {/* Three Visual Lenses Switcher */}
        <div className={s.lensBar}>
          <div className={s.lensPills} role="tablist" aria-label="Coworker visual lenses">
            <button
              type="button"
              role="tab"
              aria-selected={activeLens === 'footprint'}
              className={[s.lensPill, activeLens === 'footprint' ? s.lensPillOn : ''].join(' ').trim()}
              onClick={() => switchLens('footprint')}
            >
              Work Footprint
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeLens === 'memory'}
              className={[s.lensPill, activeLens === 'memory' ? s.lensPillOn : ''].join(' ').trim()}
              onClick={() => switchLens('memory')}
            >
              Memory Map
              <span className={s.lensCount}>{memoryCount}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeLens === 'collaboration'}
              className={[s.lensPill, activeLens === 'collaboration' ? s.lensPillOn : ''].join(' ').trim()}
              onClick={() => switchLens('collaboration')}
            >
              Collaboration Graph
              <span className={s.lensCount}>{peerCount}</span>
            </button>
          </div>
        </div>

        {/* Focal Interactive Spatial Stage */}
        {activeLens === 'footprint' ? (
          <WorkFootprintLens coworker={coworker} onOpenConfig={() => setDrawerOpen(true)} />
        ) : activeLens === 'memory' ? (
          <MemoryMapLens coworker={coworker} />
        ) : (
          <CollaborationGraphLens coworker={coworker} />
        )}
      </div>

      <GovernanceDrawer coworker={coworker} open={drawerOpen} onClose={closeDrawer} />
    </PlainLayout>
  );
}

export function CoworkerDetailDeleteButton({ id }: { id: string }) {
  const navigate = useNavigate();
  return (
    <Button
      size="sm"
      onClick={() => {
        removeCoworker(id);
        navigate(routes.coworkers());
      }}
    >
      Delete
    </Button>
  );
}

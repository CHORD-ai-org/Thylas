import { Link, useParams } from 'react-router-dom';
import {
  deskItems,
  getWorkspace,
  lastTouched,
  plural,
  primaryRun,
  waitingHere,
  workspaceEvents,
  type DeskItem,
} from '../data/selectors';
import type { Process } from '../data/types';
import { routes } from '../lib/routes';
import { useNotes } from '../state/notes';
import { ArtifactCover, type CoverKind } from '../components/ArtifactCover';
import { Chip, EmptyState, PageHead, SectionLabel, StatusDot } from '../components/ui';
import { IconArrow, IconChevron } from '../components/icons';
import { WorkspaceLayout } from '../shell/layouts';
import s from './workspaceHome.module.css';

/** A cover kind for a material row. Files ask the file table, everything else
    is already the material it looks like. */
function coverOf(item: DeskItem): CoverKind {
  if (item.kind === 'board') return 'board';
  if (item.kind === 'note') return 'note';
  return item.fileKind ?? 'txt';
}

function itemRoute(item: DeskItem, wsId: string): string {
  if (item.kind === 'file') return routes.file(wsId, item.id);
  if (item.kind === 'board') return routes.board(wsId, item.id);
  return routes.note(item.id);
}

function itemLabel(item: DeskItem): string {
  if (item.kind === 'board') return 'Board';
  if (item.kind === 'note') return 'Note';
  return 'File';
}

/** The question a waiting run is asking, not its last tool line. */
function question(run: Process): string {
  const state = [...run.events].reverse().find((e) => e.kind === 'state');
  const text = (state ?? run.events[run.events.length - 1])?.text ?? '';
  return text.split(' · ')[1] ?? text ?? 'asked a question';
}

/**
 * A workspace's front page.
 *
 * Four bands, in the order a person needs them: where am I (threshold), what is
 * happening here (live), what changed (ledger), what is on the desk (material),
 * and — only when it exists — what is waiting on me. It is read-only: it opens
 * things, it does not create, rename, run or delete.
 *
 * Deliberately slimmer than Overview: three events instead of seven, no stack
 * sheet, no glow. Overview is the front page of the product; this is one room,
 * and two screens may not show the same object at the same size.
 */
export function WorkspaceHomePage() {
  const { wsId = '' } = useParams();
  const ws = getWorkspace(wsId);
  /* Subscribed so a note saved in another tab repaints the desk and the ledger;
     the selectors themselves read the store synchronously. */
  useNotes();

  if (!ws) {
    return (
      <EmptyState
        title="Workspace not found"
        hint="It may have been deleted. Recently lists what you can still reach."
      />
    );
  }

  const desk = deskItems(wsId, 6);
  const events = workspaceEvents(wsId, 8);
  const primary = primaryRun(wsId);
  /* The last band is for decisions the console is *not* already showing: with
     one waiting run, repeating it two bands apart is the page arguing with
     itself. */
  const waiting = waitingHere(wsId).filter((run) => run.id !== primary?.run.id);
  const touched = lastTouched(wsId);

  const counts = [
    plural(ws.counts.files, 'file'),
    plural(ws.counts.boards, 'board'),
    plural(ws.counts.processes, 'process', 'processes'),
    ws.counts.notes > 0 ? plural(ws.counts.notes, 'note') : null,
  ].filter((part): part is string => part !== null);

  return (
    <WorkspaceLayout wsId={wsId}>
      <div className={s.page}>
        <PageHead
          eyebrow={`${ws.scope === 'org' ? 'Shared' : 'Personal'} · ${
            ws.scope === 'org' ? `${ws.members} members` : 'only you'
          }`}
          title={ws.name}
          lede={`${counts.join(' · ')}${touched ? ` · last touched ${touched}` : ''}`}
        />

        <div className={s.split}>
          <section className={s.col} aria-label="Live run">
            <SectionLabel aside={primary ? primary.run.activity : undefined}>
              {primary?.why === 'needs_input' ? 'Waiting' : 'Live'}
            </SectionLabel>

            {primary ? (
              <article className={s.console} data-home-run={primary.run.id}>
                <header className={s.consoleHead}>
                  <span
                    className={s.state}
                    data-state={primary.why === 'running' ? 'live' : primary.why}
                  >
                    <StatusDot
                      tone={primary.why === 'running' ? 'live' : primary.why === 'needs_input' ? 'warn' : 'ok'}
                      pulse={primary.why === 'running'}
                    />
                    {primary.why === 'running'
                      ? 'running'
                      : primary.why === 'needs_input'
                        ? 'needs you'
                        : primary.run.state}
                  </span>
                  <span className={s.runName}>{primary.run.name}</span>
                  <span className={s.runType}>{primary.run.type}</span>
                  <span className={s.runElapsed}>{primary.run.activity}</span>
                </header>

                {primary.why === 'needs_input' ? (
                  <div className={s.question}>
                    <p className={s.questionText}>{question(primary.run)}</p>
                    <p className={s.questionMeta}>
                      {primary.run.name} has been waiting {primary.run.activity}
                    </p>
                  </div>
                ) : null}

                <ol className={s.timeline}>
                  {(primary.why === 'needs_input'
                    ? primary.run.events.slice(0, -1).slice(-3)
                    : primary.run.events.slice(-3)
                  ).map((event) => (
                    <li key={`${event.t}-${event.text}`} className={s.tlRow} data-kind={event.kind}>
                      <span className={s.tlTime}>{event.t}</span>
                      <span className={s.tlMark} aria-hidden="true" />
                      <span className={s.tlText} title={event.text}>
                        {event.text}
                      </span>
                      <span className={s.tlMeta}>{event.meta}</span>
                    </li>
                  ))}
                </ol>

                {primary.run.artifacts.length > 0 ? (
                  <footer className={s.outputs}>
                    <span className={s.outputsLabel}>
                      Output · {primary.run.artifacts.length}
                    </span>
                    <span className={s.outputCovers}>
                      {primary.run.artifacts.slice(0, 3).map((artifact) => (
                        <span key={artifact.label} className={s.output}>
                          <ArtifactCover
                            kind={
                              artifact.kind === 'board'
                                ? 'board'
                                : artifact.kind === 'note'
                                  ? 'note'
                                  : 'txt'
                            }
                            size="sm"
                          />
                          <span className={s.outputName}>{artifact.label}</span>
                        </span>
                      ))}
                    </span>
                    <Link className={s.openRun} to={routes.run(wsId, primary.run.id)}>
                      {primary.why === 'needs_input' ? 'Answer' : 'Open run'}
                      <IconArrow size={13} />
                    </Link>
                  </footer>
                ) : null}
              </article>
            ) : (
              <div className={s.quietPad} data-home-no-run>
                <p className={s.quietTitle}>Nothing has run in this workspace.</p>
                <p className={s.quietHint}>
                  Runs are started from the Overview, through WAM. When one lands here, its plan,
                  events and outputs appear in this box.
                </p>
              </div>
            )}
          </section>

          <section className={s.col} aria-label="What changed">
            <SectionLabel aside={String(events.length)}>Changed</SectionLabel>
            {events.length === 0 ? (
              <div className={s.quietPad}>
                <p className={s.quietHint}>Nothing has changed here yet.</p>
              </div>
            ) : (
              <ul className={s.ledger}>
                {events.map((event) => (
                  <li key={event.key}>
                    <Link className={s.ledgerRow} to={event.route} data-event-kind={event.kind}>
                      <span className={s.ledgerWhen}>{event.when}</span>
                      <span className={s.ledgerMark} data-kind={event.kind} aria-hidden="true" />
                      <span className={s.ledgerLabel}>
                        {/* Two objects can share a name (a board and a run both
                            called lit-review). The kind is not optional. */}
                        <span className={s.ledgerKind}>{event.kind}</span>
                        {event.label}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <section className={s.block} aria-label="On the desk">
          <SectionLabel
            aside={
              desk.length > 0 ? `${desk.length} of ${ws.counts.files + ws.counts.boards + ws.counts.notes} materials` : undefined
            }
          >
            On the desk
          </SectionLabel>

          {desk.length === 0 ? (
            <div className={s.quietPad}>
              <p className={s.quietTitle}>This workspace has no material yet.</p>
              <p className={s.quietHint}>
                Files can be added from Files. Boards in this build are samples.
              </p>
            </div>
          ) : (
            <ul className={s.desk}>
              {desk.map((item) => (
                <li key={`${item.kind}-${item.id}`}>
                  <Link className={s.deskCard} to={itemRoute(item, wsId)}>
                    <ArtifactCover kind={coverOf(item)} size="md" />
                    <span className={s.deskName}>{item.label}</span>
                    <span className={s.deskMeta}>
                      {itemLabel(item)} · {item.when}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        {waiting.length > 0 ? (
          <section className={s.block} aria-label="Waiting on you">
            <SectionLabel aside={String(waiting.length)}>Waiting on you</SectionLabel>
            <ul className={s.waiting}>
              {waiting.map((run) => (
                <li key={run.id}>
                  <Link className={s.waitingRow} to={routes.run(wsId, run.id)}>
                    <span className={s.waitingQ}>{question(run)}</span>
                    <span className={s.waitingMeta}>
                      {run.name}
                      <Chip tone="warn">
                        {run.capabilities.includes('answer') ? 'answer' : 'review'}
                      </Chip>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <footer className={s.foot}>
          <Link className={s.allFiles} to={routes.files(wsId)}>
            All files
            <IconChevron size={12} />
          </Link>
        </footer>
      </div>
    </WorkspaceLayout>
  );
}

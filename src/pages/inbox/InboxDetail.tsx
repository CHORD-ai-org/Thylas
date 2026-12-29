import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CoworkerCotTimeline } from '../../components/cot/CoworkerCotTimeline';
import type { CotItem } from '../../components/cot/types';
import {
  IconArrow,
  IconBranch,
  IconCheck,
  IconChevron,
  IconCoworker,
  IconLink,
  IconOverview,
  IconSparkle,
} from '../../components/icons';
import {
  CHANNEL_META,
  type InboxChannel,
  type InboxDecision,
  type InboxItem,
  type InboxReply,
  type InboxStatus,
} from '../../lib/inbox';
import { WHATS_NEW_INBOX_ITEM } from '../../data/inbox';
import { InboxAvatar } from './InboxAvatar';
import { InboxHeroPlayer } from './InboxHeroPlayer';
import { InboxSnoozeMenu } from './InboxPopovers';
import s from './inbox.module.css';

function ChannelIcon({ channel }: { channel: InboxChannel }) {
  if (channel === 'official') return <IconSparkle size={13} />;
  if (channel === 'coworker') return <IconCoworker size={13} />;
  if (channel === 'coworkers') return <IconBranch size={13} />;
  if (channel === 'external') return <IconLink size={13} />;
  return <IconOverview size={13} />;
}

const DECISION_LABEL: Record<InboxDecision, { text: string; tone: 'ok' | 'error' | 'warn' }> = {
  approved: { text: 'Approved & staged for MemTX commit (local)', tone: 'ok' },
  rejected: { text: 'Proposal rejected (local)', tone: 'error' },
  resolved: { text: 'Dispute ruled — crew unblocked (local)', tone: 'ok' },
  witness_requested: { text: 'Requested negative-control witness (local)', tone: 'warn' },
  reread_queued: { text: 'Reread of v7 slice queued (local)', tone: 'ok' },
  accepted: { text: 'Review accepted (local)', tone: 'ok' },
};

export function InboxDetail({
  item,
  status,
  snoozeLabel,
  decision,
  replies,
  snoozeOpen,
  replyInputRef,
  onToggleSnoozeMenu,
  onSnooze,
  onArchive,
  onToggleUnread,
  onDecision,
  onClearDecision,
  onReply,
}: {
  item: InboxItem;
  status: InboxStatus;
  snoozeLabel?: string;
  decision?: InboxDecision;
  replies: InboxReply[];
  snoozeOpen: boolean;
  replyInputRef: React.RefObject<HTMLInputElement | null>;
  onToggleSnoozeMenu: () => void;
  onSnooze: (label: string) => void;
  onArchive: () => void;
  onToggleUnread: () => void;
  onDecision: (decision: InboxDecision) => void;
  onClearDecision: () => void;
  onReply: (text: string) => void;
}) {
  const navigate = useNavigate();
  const [draft, setDraft] = useState('');
  const [traceOpen, setTraceOpen] = useState(true);
  const snoozeRef = useRef<HTMLDivElement>(null);

  const isReleaseCard = item.id === WHATS_NEW_INBOX_ITEM.id;
  const payload = item.payload;

  const cotItems: CotItem[] = useMemo(() => {
    if (payload.kind !== 'coworkers') return [];
    return payload.trace.map((row) => ({
      id: row.id,
      category: row.category,
      action: row.action,
      status: row.status,
      label: row.label,
      ...(row.target ? { target: row.target } : {}),
      ...(row.mono ? { mono: row.mono } : {}),
      ...(row.tag ? { tag: row.tag } : {}),
      ...(row.durationMs !== undefined ? { durationMs: row.durationMs } : {}),
      ...(row.detailText
        ? { expandable: true, detail: { kind: 'thought', text: row.detailText } }
        : { expandable: false }),
    }));
  }, [payload]);

  const submitReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    onReply(draft);
    setDraft('');
  };

  const decisionBadge = decision ? DECISION_LABEL[decision] : null;

  return (
    <section className={s.detailPane} aria-label="Message detail">
      <header className={s.detailHeader}>
        <div className={s.detailHeaderLeft}>
          <span className={s.channelTag}>
            <ChannelIcon channel={item.channel} />
            <span>{CHANNEL_META[item.channel].label}</span>
          </span>
          {item.workspaceName ? <span className={s.headerSep}>·</span> : null}
          {item.workspaceName ? <span className={s.headerMeta}>{item.workspaceName}</span> : null}
          {status === 'snoozed' && snoozeLabel ? (
            <span className={s.warnChip}>Snoozed · {snoozeLabel}</span>
          ) : null}
          {status === 'archived' ? <span className={s.mutedChip}>Archived</span> : null}
        </div>

        <div className={s.detailHeaderRight}>
          {item.sourceLink ? (
            <button
              type="button"
              className={s.openSourceBtn}
              onClick={() => navigate(item.sourceLink!.path)}
            >
              <span>{item.sourceLink.label}</span>
              <span aria-hidden>↗</span>
            </button>
          ) : null}

          {!isReleaseCard ? (
            <>
              <button
                type="button"
                className={s.iconBtn}
                title={status === 'unread' ? 'Mark read (U)' : 'Mark unread (U)'}
                aria-label="Toggle unread"
                onClick={onToggleUnread}
              >
                <span className={[s.unreadToggleDot, status === 'unread' ? s.unreadToggleOn : ''].filter(Boolean).join(' ')} />
              </button>

              <div className={s.snoozeAnchor} ref={snoozeRef}>
                <button
                  type="button"
                  className={[s.iconBtn, snoozeOpen ? s.iconBtnActive : ''].filter(Boolean).join(' ')}
                  title="Snooze (H)"
                  aria-label="Snooze"
                  aria-expanded={snoozeOpen}
                  onClick={onToggleSnoozeMenu}
                >
                  <IconOverview size={15} />
                </button>
                {snoozeOpen ? <InboxSnoozeMenu onSnooze={onSnooze} /> : null}
              </div>

              <button
                type="button"
                className={s.iconBtn}
                title="Archive / Done (E)"
                aria-label="Archive"
                onClick={onArchive}
              >
                <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
                  <rect x="2.2" y="3" width="11.6" height="10" rx="2" stroke="currentColor" strokeWidth="1.2" />
                  <path d="M5.2 8.2 7.2 10.2 10.8 6.4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </>
          ) : null}
        </div>
      </header>

      <div className={s.detailScroll}>
        <article className={s.readingStage}>
          <div className={s.stageEmblem}>
            <InboxAvatar item={item} size={44} />
          </div>

          <div className={s.stageHeading}>
            <h2 className={s.stageTitle}>{item.title}</h2>
            {item.sender.subtitle ? (
              <span className={s.stageSubMeta}>{item.sender.subtitle}</span>
            ) : null}
          </div>

          {/* 1. Official */}
          {payload.kind === 'official' ? (
            <div className={s.officialWrap}>
              <p className={s.stageLead}>{payload.subtitle}</p>
              <InboxHeroPlayer duration={payload.heroDuration} chapters={payload.chapters} />
              <p className={s.stageBody}>{payload.body}</p>
              <div className={s.resourcesBlock}>
                <h3 className={s.blockTitle}>Resources</h3>
                <ul className={s.resourceList}>
                  {payload.resources.map((r) => (
                    <li key={r.label}>
                      <button
                        type="button"
                        className={s.resourceRow}
                        onClick={() => navigate(r.path)}
                      >
                        <span className={s.resourceLabel}>{r.label}</span>
                        <span className={s.resourceMeta}>{r.meta} ↗</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : null}

          {/* 2. Single Coworker */}
          {payload.kind === 'coworker' ? (
            <div className={s.polyStack}>
              <div className={s.metaStrip}>
                <span>{payload.scope}</span>
                {payload.approvalTier ? (
                  <span className={s.warnToken}>{payload.approvalTier} Gate</span>
                ) : null}
              </div>
              <p className={s.stageLead}>{payload.summary}</p>

              {payload.driftNotice ? (
                <div className={s.surfaceBox}>
                  <div className={s.kvRow}>
                    <span className={s.kvKey}>Anchor</span>
                    <span className={s.kvMono}>
                      {payload.driftNotice.source}{' '}
                      <span className={s.warnToken}>
                        {payload.driftNotice.fromRev} → {payload.driftNotice.toRev}
                      </span>
                    </span>
                  </div>
                  <div className={s.kvRow}>
                    <span className={s.kvKey}>Policy</span>
                    <span className={s.warnToken}>Abstained — awaiting verified reread</span>
                  </div>
                  {payload.canReread && !decisionBadge ? (
                    <div className={s.boxActions}>
                      <button
                        type="button"
                        className={s.btnSolid}
                        onClick={() => onDecision('reread_queued')}
                      >
                        Queue v7 reread
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {payload.diffLines ? (
                <div className={s.surfaceBox}>
                  <div className={s.boxHead}>
                    <span className={s.kvMono}>{payload.diffTarget}</span>
                  </div>
                  <pre className={s.diffPre}>
                    {payload.diffLines.map((line, i) => (
                      <span
                        key={i}
                        className={
                          line.type === 'add'
                            ? s.diffAdd
                            : line.type === 'del'
                              ? s.diffDel
                              : s.diffCtx
                        }
                      >
                        {line.type === 'add' ? '+ ' : line.type === 'del' ? '- ' : '  '}
                        {line.text}
                      </span>
                    ))}
                  </pre>
                  {payload.canApprove && !decisionBadge ? (
                    <div className={s.boxActions}>
                      <button
                        type="button"
                        className={s.btnSolid}
                        onClick={() => onDecision('approved')}
                      >
                        Approve &amp; commit MemTX
                      </button>
                      <button
                        type="button"
                        className={s.btnQuiet}
                        onClick={() => onDecision('rejected')}
                      >
                        Reject
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}

          {/* 3. Multiple Coworkers / Crew */}
          {payload.kind === 'coworkers' ? (
            <div className={s.polyStack}>
              <div className={s.metaStrip}>
                <span>{payload.topology}</span>
                <span className={payload.primitive === 'Challenge' ? s.errToken : s.okToken}>
                  {payload.primitive}
                </span>
              </div>
              <p className={s.stageLead}>{payload.summary}</p>

              {payload.disputeNote ? (
                <div className={s.surfaceBox}>
                  <span className={s.kvKey}>Dispute focus</span>
                  <p className={s.stageBody}>{payload.disputeNote}</p>
                  {payload.canRule && !decisionBadge ? (
                    <div className={s.boxActions}>
                      <button
                        type="button"
                        className={s.btnSolid}
                        onClick={() => onDecision('resolved')}
                      >
                        Resolve &amp; continue
                      </button>
                      <button
                        type="button"
                        className={s.btnQuiet}
                        onClick={() => onDecision('witness_requested')}
                      >
                        Request witness
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {payload.handoffSummary ? (
                <div className={s.surfaceBox}>
                  {payload.handoffSummary.map((row) => (
                    <div key={row.key} className={s.kvRow}>
                      <span className={s.kvKey}>{row.key}</span>
                      <span className={s.kvMono}>{row.value}</span>
                    </div>
                  ))}
                </div>
              ) : null}

              {cotItems.length > 0 ? (
                <div className={s.surfaceBox}>
                  <button
                    type="button"
                    className={s.traceToggle}
                    aria-expanded={traceOpen}
                    onClick={() => setTraceOpen((v) => !v)}
                  >
                    <IconChevron size={11} dir={traceOpen ? 'down' : 'right'} />
                    <span>Crew trace ({cotItems.length} steps)</span>
                  </button>
                  {traceOpen ? (
                    <CoworkerCotTimeline items={cotItems} density="compact" locale="en" />
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}

          {/* 4. Human */}
          {payload.kind === 'human' ? (
            <div className={s.polyStack}>
              <div className={s.metaStrip}>
                <span>{payload.contextLine}</span>
                {payload.inviteRole ? <span>· {payload.inviteRole}</span> : null}
              </div>
              <blockquote className={s.quoteBox}>{payload.body}</blockquote>
              {payload.canAccept && !decisionBadge ? (
                <div className={s.boxActions}>
                  <button
                    type="button"
                    className={s.btnSolid}
                    onClick={() => onDecision('accepted')}
                  >
                    Accept review
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}

          {/* 5. External third-party */}
          {payload.kind === 'external' ? (
            <div className={s.polyStack}>
              <div className={s.metaStrip}>
                <span>health()</span>
                <span className={payload.health === 'active' ? s.okToken : s.warnToken}>
                  {payload.health}
                  {payload.reasonCode ? ` · ${payload.reasonCode}` : ''}
                </span>
              </div>
              <p className={s.stageLead}>{payload.summary}</p>
              <div className={s.surfaceBox}>
                {payload.fields.map((f) => (
                  <div key={f.key} className={s.kvRow}>
                    <span className={s.kvKey}>{f.key}</span>
                    <span className={s.kvMono}>{f.value}</span>
                  </div>
                ))}
                <div className={s.boxActions}>
                  <button
                    type="button"
                    className={s.btnSolid}
                    onClick={() => navigate(payload.ctaPath)}
                  >
                    {payload.ctaLabel} ↗
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          {/* Decision confirmation banner with instant reset */}
          {decisionBadge ? (
            <div className={s.decisionReceipt}>
              <IconCheck size={13} />
              <span
                className={
                  decisionBadge.tone === 'ok'
                    ? s.okToken
                    : decisionBadge.tone === 'error'
                      ? s.errToken
                      : s.warnToken
                }
              >
                {decisionBadge.text}
              </span>
              <button type="button" className={s.decisionUndo} onClick={onClearDecision}>
                Undo
              </button>
            </div>
          ) : null}

          {/* Replies thread */}
          {replies.length > 0 ? (
            <div className={s.replyThread}>
              {replies.map((rep) => (
                <div key={rep.id} className={s.replyBubble}>
                  <div className={s.replyMeta}>
                    <span>{rep.author}</span>
                    <span>{rep.at}</span>
                  </div>
                  <p>{rep.text}</p>
                </div>
              ))}
            </div>
          ) : null}

          {/* Inline quick reply composer */}
          {payload.kind === 'coworker' || payload.kind === 'human' ? (
            <form className={s.replyComposer} onSubmit={submitReply}>
              <input
                ref={replyInputRef}
                type="text"
                className={s.replyInput}
                placeholder={`Reply to ${item.sender.name}... (press R)`}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
              />
              <button type="submit" className={s.replySend} aria-label="Send reply" disabled={!draft.trim()}>
                <span style={{ display: 'inline-flex', transform: 'rotate(-90deg)' }}>
                  <IconArrow size={13} />
                </span>
              </button>
            </form>
          ) : null}

          <footer className={s.kbdHints}>
            <span>
              <kbd className={s.kbd}>J</kbd> <kbd className={s.kbd}>K</kbd> nav
            </span>
            <span>
              <kbd className={s.kbd}>E</kbd> done
            </span>
            <span>
              <kbd className={s.kbd}>H</kbd> snooze
            </span>
            <span>
              <kbd className={s.kbd}>U</kbd> unread
            </span>
            <span>
              <kbd className={s.kbd}>F</kbd> filter
            </span>
            <span>
              <kbd className={s.kbd}>C</kbd> compose
            </span>
          </footer>
        </article>
      </div>
    </section>
  );
}

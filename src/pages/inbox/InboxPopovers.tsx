import { useEffect, useState } from 'react';
import { IconCheck, IconClose, IconCoworker, IconOverview, IconSettings, IconSparkle } from '../../components/icons';
import {
  ALL_INBOX_CHANNELS,
  CHANNEL_META,
  type InboxChannel,
  type InboxViewPrefs,
} from '../../lib/inbox';
import { COWORKERS } from '../../data/coworkers';
import s from './inbox.module.css';

/* ---- 1. Linear-style Cascading Filter Popover (F) ---- */

type FilterGroupId = 'source' | 'status' | 'display';

export function InboxFilterPopover({
  anchor,
  selectedChannels,
  channelCounts,
  prefs,
  onToggleChannel,
  onSelectAllChannels,
  onTogglePref,
  onClose,
}: {
  anchor: { top: number; left: number };
  selectedChannels: ReadonlySet<InboxChannel>;
  channelCounts: Record<InboxChannel, number>;
  prefs: InboxViewPrefs;
  onToggleChannel: (ch: InboxChannel) => void;
  onSelectAllChannels: () => void;
  onTogglePref: <K extends keyof InboxViewPrefs>(key: K, value: InboxViewPrefs[K]) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<FilterGroupId>('source');

  const q = query.trim().toLowerCase();

  const sourceOptions = ALL_INBOX_CHANNELS.filter(
    (ch) => !q || CHANNEL_META[ch].label.toLowerCase().includes(q) || ch.includes(q),
  );

  const allStatusOptions: Array<{
    key: 'unreadOnly' | 'attentionOnly' | 'showArchived';
    label: string;
    desc: string;
  }> = [
    { key: 'unreadOnly', label: 'Unread only', desc: 'Hide items already opened' },
    { key: 'attentionOnly', label: 'Needs decision', desc: 'Approvals, disputes & degraded connectors' },
    { key: 'showArchived', label: 'Include archived & snoozed', desc: 'Show triaged items in the queue' },
  ];
  const statusOptions = allStatusOptions.filter((o) => !q || o.label.toLowerCase().includes(q));

  const displayOptions: Array<{
    id: string;
    label: string;
    desc: string;
    checked: boolean;
    onClick: () => void;
  }> = [
    {
      id: 'group',
      label: 'Group by source',
      desc: 'Separate Official, Coworker, Crew, People & External',
      checked: prefs.groupByChannel,
      onClick: () => onTogglePref('groupByChannel', !prefs.groupByChannel),
    },
    {
      id: 'compact',
      label: 'Compact rows',
      desc: 'Tighter single-line list density',
      checked: prefs.density === 'compact',
      onClick: () => onTogglePref('density', prefs.density === 'compact' ? 'comfortable' : 'compact'),
    },
  ].filter((o) => !q || o.label.toLowerCase().includes(q));

  const groups: Array<{ id: FilterGroupId; label: string; count: string; icon: React.ReactNode }> = [
    { id: 'source', label: 'Source', count: `${selectedChannels.size}/5`, icon: <IconSparkle size={14} /> },
    {
      id: 'status',
      label: 'Status & priority',
      count: String(Number(prefs.unreadOnly) + Number(prefs.attentionOnly) + Number(prefs.showArchived)),
      icon: <IconOverview size={14} />,
    },
    { id: 'display', label: 'Display', count: prefs.groupByChannel ? 'grouped' : 'flat', icon: <IconSettings size={14} /> },
  ];

  const activeIdx = Math.max(0, groups.findIndex((g) => g.id === group));
  const subOffset = Math.max(0, 40 + activeIdx * 34 - 8);

  return (
    <div
      className={s.cascadePopover}
      style={{ top: anchor.top, left: anchor.left }}
      role="dialog"
      aria-label="Filter Inbox"
    >
      <div className={[s.menuCard, 'glass'].join(' ')}>
        <div className={s.menuSearch}>
          <input
            type="text"
            autoFocus
            className={s.menuSearchInput}
            placeholder="Add Filter..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
            }}
          />
          <kbd className={s.kbd}>F</kbd>
        </div>

        <div className={s.menuList}>
          {groups.map((g) => {
            const active = g.id === group;
            return (
              <button
                key={g.id}
                type="button"
                className={[s.menuRow, active ? s.menuRowActive : ''].filter(Boolean).join(' ')}
                onMouseEnter={() => setGroup(g.id)}
                onFocus={() => setGroup(g.id)}
                onClick={() => setGroup(g.id)}
              >
                <span className={s.menuRowIcon}>{g.icon}</span>
                <span className={s.menuRowLabel}>{g.label}</span>
                <span className={s.menuRowMeta}>{g.count}</span>
                <span className={s.menuCaret} aria-hidden />
              </button>
            );
          })}
        </div>
      </div>

      <div
        className={[s.submenuCard, 'glass'].join(' ')}
        style={{ marginTop: `${subOffset}px` }}
        role="menu"
        aria-label={group}
      >
        {group === 'source' ? (
          <>
            {sourceOptions.map((ch) => {
              const checked = selectedChannels.has(ch);
              return (
                <button
                  key={ch}
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={checked}
                  className={s.subRow}
                  onClick={() => onToggleChannel(ch)}
                >
                  <span className={[s.checkbox, checked ? s.checkboxOn : ''].filter(Boolean).join(' ')}>
                    {checked ? <IconCheck size={10} /> : null}
                  </span>
                  <span className={s.subBody}>
                    <span className={s.subTop}>
                      <span className={s.subTitle}>{CHANNEL_META[ch].label}</span>
                      <span className={s.subCount}>{channelCounts[ch]}</span>
                    </span>
                    <span className={s.subDesc}>{CHANNEL_META[ch].description}</span>
                  </span>
                </button>
              );
            })}
            {selectedChannels.size < ALL_INBOX_CHANNELS.length ? (
              <button type="button" className={s.subFooterBtn} onClick={onSelectAllChannels}>
                Select all five sources
              </button>
            ) : null}
          </>
        ) : null}

        {group === 'status'
          ? statusOptions.map((opt) => {
              const checked = prefs[opt.key];
              return (
                <button
                  key={opt.key}
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={checked}
                  className={s.subRow}
                  onClick={() => onTogglePref(opt.key, !checked)}
                >
                  <span className={[s.checkbox, checked ? s.checkboxOn : ''].filter(Boolean).join(' ')}>
                    {checked ? <IconCheck size={10} /> : null}
                  </span>
                  <span className={s.subBody}>
                    <span className={s.subTitle}>{opt.label}</span>
                    <span className={s.subDesc}>{opt.desc}</span>
                  </span>
                </button>
              );
            })
          : null}

        {group === 'display'
          ? displayOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="menuitemcheckbox"
                aria-checked={opt.checked}
                className={s.subRow}
                onClick={opt.onClick}
              >
                <span className={[s.checkbox, opt.checked ? s.checkboxOn : ''].filter(Boolean).join(' ')}>
                  {opt.checked ? <IconCheck size={10} /> : null}
                </span>
                <span className={s.subBody}>
                  <span className={s.subTitle}>{opt.label}</span>
                  <span className={s.subDesc}>{opt.desc}</span>
                </span>
              </button>
            ))
          : null}
      </div>
    </div>
  );
}

/* ---- 2. Left Header Overflow Menu (···) ---- */

export function InboxOverflowMenu({
  onMarkAllRead,
  onArchiveAllRead,
  onReset,
}: {
  onMarkAllRead: () => void;
  onArchiveAllRead: () => void;
  onReset: () => void;
}) {
  return (
    <div className={[s.smallMenu, 'glass'].join(' ')} role="menu" aria-label="Inbox actions">
      <button type="button" role="menuitem" className={s.menuRow} onClick={onMarkAllRead}>
        <span className={s.menuRowLabel}>Mark all as read</span>
      </button>
      <button type="button" role="menuitem" className={s.menuRow} onClick={onArchiveAllRead}>
        <span className={s.menuRowLabel}>Archive all read</span>
      </button>
      <div className={s.menuSep} />
      <button type="button" role="menuitem" className={s.menuRow} onClick={onReset}>
        <span className={s.menuRowLabel}>Restore sample inbox</span>
      </button>
    </div>
  );
}

/* ---- 3. Snooze Picker Menu (H) ---- */

const SNOOZE_PRESETS = [
  { id: '3h', label: 'Later today', meta: '+3h' },
  { id: 'tomorrow', label: 'Tomorrow morning', meta: '09:00' },
  { id: 'monday', label: 'Next week', meta: 'Mon 09:00' },
];

export function InboxSnoozeMenu({ onSnooze }: { onSnooze: (label: string) => void }) {
  return (
    <div className={[s.smallMenu, s.snoozeMenu, 'glass'].join(' ')} role="menu" aria-label="Snooze until">
      <div className={s.menuEyebrow}>Snooze until</div>
      {SNOOZE_PRESETS.map((preset) => (
        <button
          key={preset.id}
          type="button"
          role="menuitem"
          className={s.menuRow}
          onClick={() => onSnooze(`${preset.label} (${preset.meta})`)}
        >
          <span className={s.menuRowLabel}>{preset.label}</span>
          <span className={s.menuRowMeta}>{preset.meta}</span>
        </button>
      ))}
    </div>
  );
}

/* ---- 4. Quick Dispatch Dialog (C / ✎) ---- */

export function InboxDispatchDialog({
  onDispatch,
  onClose,
}: {
  onDispatch: (input: {
    channel: 'coworker' | 'coworkers' | 'human';
    recipient: string;
    coworkerIds?: string[];
    initials?: string;
    subject: string;
    body: string;
  }) => void;
  onClose: () => void;
}) {
  const [channel, setChannel] = useState<'coworker' | 'coworkers' | 'human'>('coworker');
  const [recipientId, setRecipientId] = useState<string>(COWORKERS[0]?.id ?? 'cw-reviewer');
  const [humanName, setHumanName] = useState('Lin Chen');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!body.trim()) return;
    if (channel === 'coworker') {
      const cw = COWORKERS.find((c) => c.id === recipientId) ?? COWORKERS[0];
      onDispatch({
        channel: 'coworker',
        recipient: cw?.name ?? 'Protocol Reviewer',
        coworkerIds: [cw?.id ?? 'cw-reviewer'],
        subject: subject.trim() || `Brief to ${cw?.name ?? 'Coworker'}`,
        body,
      });
    } else if (channel === 'coworkers') {
      onDispatch({
        channel: 'coworkers',
        recipient: 'Research Crew',
        coworkerIds: ['cw-reviewer', 'cw-scribe'],
        subject: subject.trim() || 'Crew sync brief',
        body,
      });
    } else {
      const trimmedName = humanName.trim() || 'Teammate';
      const initials = trimmedName
        .split(/\s+/)
        .map((p) => p[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();
      onDispatch({
        channel: 'human',
        recipient: trimmedName,
        initials,
        subject: subject.trim() || trimmedName,
        body,
      });
    }
    onClose();
  };

  return (
    <div className={s.dialogBackdrop} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form
        className={[s.dispatchDialog, 'glass'].join(' ')}
        onSubmit={submit}
        role="dialog"
        aria-label="New Inbox dispatch"
      >
        <div className={s.dispatchHead}>
          <span className={s.dispatchTitle}>
            <IconCoworker size={14} />
            New dispatch
          </span>
          <button type="button" className={s.iconBtn} aria-label="Close" onClick={onClose}>
            <IconClose size={14} />
          </button>
        </div>

        <div className={s.dispatchPills} role="tablist" aria-label="Recipient channel">
          {(
            [
              ['coworker', 'Coworker'],
              ['coworkers', 'Crew'],
              ['human', 'Person'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={channel === id}
              className={[s.pillBtn, channel === id ? s.pillBtnActive : ''].filter(Boolean).join(' ')}
              onClick={() => setChannel(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className={s.dispatchFields}>
          {channel === 'coworker' ? (
            <div className={s.recipientChips}>
              {COWORKERS.map((cw) => (
                <button
                  key={cw.id}
                  type="button"
                  className={[s.recipientChip, recipientId === cw.id ? s.recipientChipOn : '']
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => setRecipientId(cw.id)}
                >
                  {cw.name}
                </button>
              ))}
            </div>
          ) : null}

          {channel === 'human' ? (
            <input
              type="text"
              className={s.dispatchInput}
              value={humanName}
              onChange={(e) => setHumanName(e.target.value)}
              placeholder="Recipient name"
              aria-label="Recipient name"
            />
          ) : null}

          <input
            type="text"
            className={s.dispatchInput}
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Subject (optional)"
            aria-label="Subject"
          />

          <textarea
            autoFocus
            rows={3}
            className={s.dispatchTextarea}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write a brief, request a check, or note a handoff..."
            aria-label="Message body"
          />
        </div>

        <div className={s.dispatchFoot}>
          <span className={s.dispatchHint}>Stored locally in this browser</span>
          <div className={s.dispatchActions}>
            <button type="button" className={s.btnQuiet} onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className={s.btnSolid} disabled={!body.trim()}>
              Dispatch
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { routes } from '../lib/routes';
import { buildModelCatalog, modelSelectionKey } from '../lib/models';
import { setPref } from '../state/user';
import { recent } from '../data/selectors';
import { chooseAiModel, useAiSelection, useAiStatus, usePinnedModels } from '../state/ai';
import { useWorkspaces } from '../state/workspaces';
import { useApp } from '../state/app';
import { newConversation, openConversation, setDock, useChat } from '../state/chat';
import { coworkersView, useCoworkers } from '../state/coworkers';
import { allInboxItems, statusOfItem, unreadInboxCount, useInbox } from '../state/inbox';
import { pushToast } from '../state/toast';
import { CoworkerAvatar } from '../components/CoworkerAvatar';
import { ProviderBrandIcon } from '../components/ProviderBrandIcon';
import { Kbd } from '../components/ui';
import s from './palette.module.css';

type Command = {
  id: string;
  label: string;
  group: string;
  hint?: string;
  keywords?: string;
  leading?: ReactNode;
  run: () => void;
};

export function CommandPalette() {
  const {
    paletteOpen,
    paletteMode,
    closePalette,
    togglePanel,
    toggleRail,
    railAutoCollapse,
    toggleRailAutoCollapse,
  } = useApp();
  const aiStatus = useAiStatus();
  const aiSelection = useAiSelection();
  const pinnedModels = usePinnedModels();
  const spaces = useWorkspaces();
  const chat = useChat();
  const inbox = useInbox();
  useCoworkers();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  const commands = useMemo<Command[]>(() => {
    const activeModelKey = aiSelection ? modelSelectionKey(aiSelection) : null;
    const modelCatalog = buildModelCatalog(aiStatus?.providers ?? [], pinnedModels);
    const modelCommands: Command[] = modelCatalog.flatSelectable.map((entry) => {
      const isCurrent = activeModelKey === entry.meta.key;
      const hintParts = [entry.providerLabel];
      if (entry.meta.tier !== 'balanced') hintParts.push(entry.meta.tierLabel);
      if (isCurrent) hintParts.push('Active');
      return {
        id: `model-${entry.meta.key}`,
        label: paletteMode === 'models' ? entry.meta.displayName : `Model: ${entry.meta.displayName}`,
        group: entry.pinned && paletteMode === 'models' ? 'Pinned Models' : 'Models',
        hint: hintParts.join(' · '),
        keywords: `${entry.meta.model} ${entry.meta.provider} ${entry.meta.tagline} ${entry.meta.tierLabel}`,
        leading: <ProviderBrandIcon provider={entry.selection.provider} size={15} />,
        run: () => {
          chooseAiModel(entry.selection);
          pushToast({
            message: `Switched to ${entry.meta.displayName}`,
            detail: entry.meta.key,
            tone: 'plain',
          });
        },
      };
    });

    modelCommands.push({
      id: 'model-settings',
      label: 'Manage models & API keys',
      group: 'Models',
      hint: 'Settings',
      keywords: 'provider key env models configure',
      leading: <ProviderBrandIcon provider={aiSelection?.provider ?? null} size={15} tone="mono" />,
      run: () => navigate(routes.settings('models')),
    });

    if (paletteMode === 'models') {
      return modelCommands;
    }

    const list: Command[] = [
      {
        id: 'act-new-thread',
        label: 'New Thread',
        group: 'Actions',
        hint: 'Chat',
        run: () => {
          const created = newConversation();
          openConversation(created.id);
          navigate(routes.chatConversation(created.id));
        },
      },
      {
        id: 'act-new-coworker',
        label: 'Create Coworker',
        group: 'Actions',
        hint: 'Studio',
        run: () => navigate(routes.coworkerNew()),
      },
      {
        id: 'act-toggle-dock',
        label: chat.dock.open ? 'Close ChatDock' : 'Open ChatDock',
        group: 'Actions',
        hint: '⌘J',
        run: () => setDock(!chat.dock.open),
      },
      { id: 'go-overview', label: 'Overview', group: 'Go', run: () => navigate(routes.overview()) },
      {
        id: 'go-inbox',
        label: 'Inbox',
        group: 'Go',
        hint: (() => {
          const n = unreadInboxCount(inbox);
          return n > 0 ? `${n} unread · G I` : 'G I';
        })(),
        run: () => navigate(routes.inbox()),
      },
      { id: 'go-recently', label: 'Recently', group: 'Go', run: () => navigate(routes.recently()) },
      { id: 'go-chat', label: 'Chat', group: 'Go', run: () => navigate(routes.chat()) },
      { id: 'go-coworkers', label: 'Coworkers', group: 'Go', run: () => navigate(routes.coworkers()) },
      { id: 'go-notes', label: 'Notes', group: 'Go', run: () => navigate(routes.notes()) },
      { id: 'go-artifacts', label: 'Artifacts', group: 'Go', run: () => navigate(routes.artifacts()) },
      { id: 'go-skills', label: 'Skills', group: 'Go', run: () => navigate(routes.skills()) },
      { id: 'go-connect', label: 'Connect', group: 'Go', run: () => navigate(routes.connect()) },
      { id: 'go-user', label: 'User Profile', group: 'Go', run: () => navigate(routes.user()) },
      { id: 'go-settings', label: 'Settings', group: 'Go', hint: 'Ctrl ,', run: () => navigate(routes.settings()) },
      { id: 'go-login', label: 'Sign in', group: 'Go', run: () => navigate(routes.login()) },
    ];

    for (const item of allInboxItems(inbox).filter((i) => statusOfItem(i, inbox) === 'unread').slice(0, 4)) {
      list.push({
        id: `inbox-${item.id}`,
        label: `${item.title} — ${item.preview}`,
        group: 'Inbox',
        hint: item.channel,
        run: () => navigate(routes.inboxItem(item.id)),
      });
    }

    for (const cw of coworkersView().slice(0, 8)) {
      list.push({
        id: `cw-${cw.id}`,
        label: cw.name,
        group: 'Coworkers',
        hint: cw.status,
        leading: <CoworkerAvatar id={cw.id} size={20} />,
        run: () => navigate(routes.coworker(cw.id)),
      });
    }

    for (const conv of chat.conversations.filter((c) => !c.archivedAt).slice(0, 6)) {
      list.push({
        id: `thread-${conv.id}`,
        label: conv.title || 'Untitled thread',
        group: 'Threads',
        hint: `${conv.messages.length} msgs`,
        run: () => {
          openConversation(conv.id);
          navigate(routes.chatConversation(conv.id));
        },
      });
    }

    list.push({
      id: 'new-workspace',
      label: 'New workspace',
      group: 'Workspaces',
      run: () => navigate(`${routes.overview()}?new=1`),
    });

    for (const ws of spaces) {
      list.push(
        { id: `go-${ws.id}-files`, label: `Files — ${ws.name}`, group: 'Workspaces', run: () => navigate(routes.files(ws.id)) },
        { id: `go-${ws.id}-boards`, label: `Whiteboard — ${ws.name}`, group: 'Workspaces', run: () => navigate(routes.boards(ws.id)) },
        { id: `go-${ws.id}-processes`, label: `Processes — ${ws.name}`, group: 'Workspaces', run: () => navigate(routes.processes(ws.id)) },
      );
    }

    for (const item of recent()) {
      list.push({
        id: `recent-${item.kind}-${item.id}`,
        label: item.label,
        group: 'Recent',
        hint: item.kind,
        run: () => navigate(item.route),
      });
    }

    list.push(...modelCommands);

    list.push(
      { id: 'theme-dark', label: 'Theme: black', group: 'Appearance', run: () => setPref('theme', 'dark') },
      { id: 'theme-warm', label: 'Theme: warm paper', group: 'Appearance', run: () => setPref('theme', 'warm') },
      { id: 'theme-light', label: 'Theme: white', group: 'Appearance', run: () => setPref('theme', 'light') },
      { id: 'view-panel', label: 'Toggle context panel', group: 'View', hint: '⌘\\', run: togglePanel },
      { id: 'view-rail', label: 'Toggle sidebar', group: 'View', hint: 'Ctrl B', run: toggleRail },
      {
        id: 'view-rail-auto',
        label: railAutoCollapse ? 'Sidebar: Pin open' : 'Sidebar: Enable auto-collapse',
        group: 'View',
        hint: railAutoCollapse ? 'on' : 'hover peek',
        run: toggleRailAutoCollapse,
      },
    );

    return list;
  }, [
    navigate,
    togglePanel,
    toggleRail,
    railAutoCollapse,
    toggleRailAutoCollapse,
    spaces,
    chat.conversations,
    chat.dock.open,
    inbox,
    aiStatus,
    aiSelection,
    pinnedModels,
    paletteMode,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.group.toLowerCase().includes(q) ||
        (c.hint?.toLowerCase().includes(q) ?? false) ||
        (c.keywords?.toLowerCase().includes(q) ?? false),
    );
  }, [commands, query]);

  useEffect(() => {
    if (!paletteOpen) return;
    setQuery('');
    setIndex(0);
    const t = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.clearTimeout(t);
  }, [paletteOpen]);

  useEffect(() => {
    if (index > filtered.length - 1) setIndex(Math.max(0, filtered.length - 1));
  }, [filtered.length, index]);

  if (!paletteOpen) return null;

  const runAt = (i: number) => {
    const cmd = filtered[i];
    if (!cmd) return;
    closePalette();
    cmd.run();
  };

  let lastGroup = '';

  return (
    <div className={s.scrim} onMouseDown={closePalette} role="presentation">
      <div
        ref={dialogRef}
        className={[s.palette, 'glass'].join(' ')}
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          /* Escape closes from anywhere in the dialog. It used to live on the
             input alone, so pressing it after tabbing to an option did nothing
             — and the palette stayed open under the user's hands. */
          if (e.key === 'Escape') {
            e.preventDefault();
            closePalette();
            return;
          }
          if (e.key !== 'Tab') return;
          /* `aria-modal` is a promise: everything outside is unreachable. Six
             Tabs used to walk into the rail (audit A1). */
          const focusables = [
            inputRef.current,
            ...Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? []),
          ].filter((el): el is HTMLElement => el !== null);
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (!first || !last) return;
          const here = document.activeElement;
          if (!e.shiftKey && here === last) {
            e.preventDefault();
            first.focus();
          } else if (e.shiftKey && here === first) {
            e.preventDefault();
            last.focus();
          }
        }}
      >
        <div className={s.inputRow}>
          <input
            ref={inputRef}
            className={s.input}
            role="combobox"
            aria-label="Search commands"
            aria-expanded
            aria-autocomplete="list"
            aria-activedescendant={filtered[index] ? `palette-${filtered[index].id}` : undefined}
            placeholder={paletteMode === 'models' ? 'Switch AI model…' : 'Go to, open, or run…'}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') closePalette();
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setIndex((i) => Math.min(i + 1, filtered.length - 1));
              }
              if (e.key === 'ArrowUp') {
                e.preventDefault();
                setIndex((i) => Math.max(i - 1, 0));
              }
              if (e.key === 'Enter') {
                e.preventDefault();
                runAt(index);
              }
            }}
            aria-controls="palette-list"
          />
          <Kbd>esc</Kbd>
        </div>

        <div className={s.list} id="palette-list" role="listbox">
          {filtered.length === 0 ? <p className={s.none}>Nothing matches “{query}”.</p> : null}
          {filtered.map((cmd, i) => {
            const showGroup = cmd.group !== lastGroup;
            lastGroup = cmd.group;
            return (
              <div key={cmd.id}>
                {showGroup ? <div className={s.group}>{cmd.group}</div> : null}
                <button
                  type="button"
                  id={`palette-${cmd.id}`}
                  role="option"
                  aria-selected={i === index}
                  className={[s.row, i === index ? s.rowActive : ''].join(' ')}
                  onMouseEnter={() => setIndex(i)}
                  onClick={() => runAt(i)}
                >
                  <span className={s.rowLead}>
                    {cmd.leading ? <span className={s.rowLeading}>{cmd.leading}</span> : null}
                    <span className={s.rowLabel}>{cmd.label}</span>
                  </span>
                  {cmd.hint ? <span className={s.rowHint}>{cmd.hint}</span> : null}
                </button>
              </div>
            );
          })}
        </div>

        <div className={s.foot}>
          <span>
            <Kbd>↑</Kbd> <Kbd>↓</Kbd> to move · <Kbd>↵</Kbd> to open
          </span>
          <span>
            <Kbd>⌘⇧M</Kbd> Model · <Kbd>⌘J</Kbd> Dock · <Kbd>⌘K</Kbd> Palette
          </span>
        </div>
      </div>
    </div>
  );
}

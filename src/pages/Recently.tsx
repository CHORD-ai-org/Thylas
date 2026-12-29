import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RecentGlyph } from '../components/RecentGlyph';
import { EmptyState, Kbd, StatusDot } from '../components/ui';
import { getFile, getWorkspace, recent, STATE_LABEL, STATE_TONE } from '../data/selectors';
import type { FileKind, RecentKind, RunState } from '../data/types';
import { routes } from '../lib/routes';
import { PlainLayout } from '../shell/layouts';
import { useChat } from '../state/chat';
import { coworkersView, useCoworkers } from '../state/coworkers';
import s from './recently.module.css';

type FilterKind = 'all' | RecentKind | 'thread' | 'coworker';
type BucketId = 'Today' | 'Yesterday' | 'This week' | 'Earlier';

type UnifiedRecent = {
  key: string;
  kind: Exclude<FilterKind, 'all'>;
  id: string;
  label: string;
  meta: string;
  when: string;
  bucket: BucketId;
  route: string;
  fileKind?: FileKind;
  state?: RunState;
  coworkerId?: string;
};

const TYPES: Array<{ id: FilterKind; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'thread', label: 'Threads' },
  { id: 'file', label: 'Files' },
  { id: 'note', label: 'Notes' },
  { id: 'board', label: 'Boards' },
  { id: 'process', label: 'Processes' },
  { id: 'coworker', label: 'Coworkers' },
];

const BUCKET_ORDER: BucketId[] = ['Today', 'Yesterday', 'This week', 'Earlier'];

function inferFileKind(id: string, label: string): FileKind {
  const real = getFile(id)?.kind;
  if (real) return real;
  const ext = label.split('.').pop()?.toLowerCase();
  if (ext === 'pdf' || ext === 'csv' || ext === 'md' || ext === 'parquet' || ext === 'json' || ext === 'png' || ext === 'txt') {
    return ext;
  }
  return 'txt';
}

function bucketForWhen(when: string): BucketId {
  const lower = when.toLowerCase();
  if (lower.includes('now') || lower.includes('m ago') || lower.includes('h ago') || lower === 'today') {
    return 'Today';
  }
  if (lower.includes('yesterday') || lower === '1d ago') return 'Yesterday';
  if (/[2-7]d ago/.test(lower)) return 'This week';
  return 'Earlier';
}

function relativeTime(epochMs: number): { when: string; bucket: BucketId } {
  const diffMin = Math.max(0, Math.round((Date.now() - epochMs) / 60_000));
  if (diffMin < 2) return { when: 'just now', bucket: 'Today' };
  if (diffMin < 60) return { when: `${diffMin}m ago`, bucket: 'Today' };
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return { when: `${diffHr}h ago`, bucket: 'Today' };
  const diffDay = Math.round(diffHr / 24);
  if (diffDay === 1) return { when: 'yesterday', bucket: 'Yesterday' };
  if (diffDay <= 7) return { when: `${diffDay}d ago`, bucket: 'This week' };
  return { when: `${diffDay}d ago`, bucket: 'Earlier' };
}

function isFreshBucket(bucket: BucketId): boolean {
  return bucket === 'Today' || bucket === 'Yesterday';
}

export function Recently() {
  const navigate = useNavigate();
  const chat = useChat();
  useCoworkers();
  const [type, setType] = useState<FilterKind>('all');
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);

  const allItems = useMemo<UnifiedRecent[]>(() => {
    const base: UnifiedRecent[] = recent().map((r) => ({
      key: `${r.kind}-${r.id}`,
      kind: r.kind,
      id: r.id,
      label: r.label,
      meta: `${r.kind} · ${getWorkspace(r.wsId)?.name ?? r.wsId}`,
      when: r.when,
      bucket: bucketForWhen(r.when),
      route: r.route,
      fileKind: r.kind === 'file' ? inferFileKind(r.id, r.label) : undefined,
      state: r.state,
    }));

    const threadItems: UnifiedRecent[] = chat.conversations
      .filter((c) => !c.archivedAt)
      .slice(0, 10)
      .map((c) => {
        const lastAt = c.messages[c.messages.length - 1]?.at ?? c.createdAt;
        const rel = relativeTime(lastAt);
        return {
          key: `thread-${c.id}`,
          kind: 'thread',
          id: c.id,
          label: c.title || 'Untitled thread',
          meta: `thread · ${c.messages.length} message${c.messages.length === 1 ? '' : 's'}`,
          when: rel.when,
          bucket: rel.bucket,
          route: routes.chatConversation(c.id),
        };
      });

    const cwItems: UnifiedRecent[] = coworkersView()
      .slice(0, 6)
      .map((cw) => {
        const rel = relativeTime(cw.createdAt);
        return {
          key: `coworker-${cw.id}`,
          kind: 'coworker',
          id: cw.id,
          label: cw.name,
          meta: `coworker · ${cw.status} · ${cw.memberships.length} workspace${cw.memberships.length === 1 ? '' : 's'}`,
          when: rel.when,
          bucket: rel.bucket,
          route: routes.coworker(cw.id),
          coworkerId: cw.id,
        };
      });

    return [...threadItems, ...base, ...cwItems];
  }, [chat.conversations]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allItems.filter((item) => {
      if (type !== 'all' && item.kind !== type) return false;
      if (!q) return true;
      return `${item.label} ${item.meta}`.toLowerCase().includes(q);
    });
  }, [allItems, type, query]);

  const grouped = useMemo(() => {
    const map = new Map<BucketId, UnifiedRecent[]>();
    for (const bucket of BUCKET_ORDER) map.set(bucket, []);
    for (const item of filtered) {
      map.get(item.bucket)?.push(item);
    }
    return BUCKET_ORDER.map((bucket) => ({ bucket, items: map.get(bucket) ?? [] })).filter(
      (g) => g.items.length > 0,
    );
  }, [filtered]);

  const flatOrder = useMemo(() => grouped.flatMap((g) => g.items), [grouped]);

  useEffect(() => {
    if (cursor >= flatOrder.length) setCursor(Math.max(0, flatOrder.length - 1));
  }, [cursor, flatOrder.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'j' || e.key === 'ArrowDown') {
        e.preventDefault();
        setCursor((i) => Math.min(flatOrder.length - 1, i + 1));
      } else if (e.key === 'k' || e.key === 'ArrowUp') {
        e.preventDefault();
        setCursor((i) => Math.max(0, i - 1));
      } else if (e.key === 'Enter' && flatOrder[cursor]) {
        e.preventDefault();
        navigate(flatOrder[cursor]!.route);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cursor, flatOrder, navigate]);

  return (
    <PlainLayout wide>
      <header className={s.head}>
        <div>
          <h1 className={s.title}>Recently</h1>
          <p className={s.sub}>Threads, files, notes, boards, runs, and coworkers — grouped by recency.</p>
        </div>
        <div className={s.headRight}>
          <input
            type="search"
            className={s.search}
            aria-label="Filter recent items"
            placeholder="Filter recent…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </header>

      <div className={s.filters} role="tablist" aria-label="Filter by type">
        {TYPES.map((t) => {
          const count = t.id === 'all' ? allItems.length : allItems.filter((r) => r.kind === t.id).length;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={type === t.id}
              className={[s.filter, type === t.id ? s.filterOn : ''].join(' ').trim()}
              onClick={() => {
                setType(t.id);
                setCursor(0);
              }}
            >
              {t.label}
              <span className={s.filterCount}>{count}</span>
            </button>
          );
        })}
      </div>

      {grouped.length === 0 ? (
        <EmptyState
          title="Nothing matches this filter"
          hint={query ? `No recent items match “${query}”.` : `No ${type} items recorded recently.`}
        />
      ) : (
        <div className={s.buckets}>
          {grouped.map(({ bucket, items }) => {
            const fresh = isFreshBucket(bucket);
            return (
              <section key={bucket} className={s.bucket}>
                <div className={s.bucketHead}>
                  <span className={s.bucketTitle}>{bucket}</span>
                  <span className={s.bucketCount}>{items.length}</span>
                </div>
                <ul className={s.rows}>
                  {items.map((item) => {
                    const flatIndex = flatOrder.indexOf(item);
                    const active = flatIndex === cursor;
                    const dimmed = !fresh && !active;
                    return (
                      <li key={item.key}>
                        <button
                          type="button"
                          className={[
                            s.row,
                            active ? s.rowCursor : '',
                            dimmed ? s.rowDimmed : '',
                          ]
                            .join(' ')
                            .trim()}
                          onMouseEnter={() => setCursor(flatIndex)}
                          onClick={() => navigate(item.route)}
                        >
                          <span className={s.glyph}>
                            <RecentGlyph
                              kind={item.kind}
                              fileKind={item.fileKind}
                              state={item.state}
                              coworkerId={item.coworkerId}
                              size={19}
                              dimmed={dimmed}
                            />
                          </span>
                          <span className={s.label}>{item.label}</span>
                          {item.state ? (
                            <span className={s.stateInline} data-tone={STATE_TONE[item.state]}>
                              <StatusDot tone={STATE_TONE[item.state]} />
                              <span>{STATE_LABEL[item.state]}</span>
                            </span>
                          ) : null}
                          <span className={s.meta}>{item.meta}</span>
                          <span className={s.when}>{item.when}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      <footer className={s.foot}>
        <span>
          <Kbd>j</Kbd> <Kbd>k</Kbd> or <Kbd>↑</Kbd> <Kbd>↓</Kbd> to move · <Kbd>↵</Kbd> to open
        </span>
      </footer>
    </PlainLayout>
  );
}

import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { routes } from '../../lib/routes';
import { matchComputeSets, type ComputeSet } from '../../lib/compute-sets';
import { backendsView, useCompute } from '../../state/compute';
import {
  createCustomComputeSet,
  forkComputeSet,
  useComputeSets,
} from '../../state/computeSets';
import { pushToast } from '../../state/toast';
import { Button } from '../../components/ui';
import { IconBranch, IconClose, IconPlus } from '../../components/icons';
import { PlainLayout } from '../../shell/layouts';
import s from './computeSets.module.css';

type HomeMode = 'marketplace' | 'mybase';

function SparkIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden>
      <path
        d="M8 1.8 9.5 6.5 14.2 8 9.5 9.5 8 14.2 6.5 9.5 1.8 8 6.5 6.5 8 1.8Z"
        fill="currentColor"
      />
    </svg>
  );
}

/**
 * Compute v3 Home (`Compute 组合万物`):
 * - AI semantic demand-matching search bar with inline match reasons
 * - Marketplace (Official + Community) | MyBase (Custom + Forked) switcher
 * - Every Compute Set card supports one-click Fork / Remix (改造)
 * - Quiet footer links preserve full access to existing Compute v2 screens
 */
export function ComputeOverview() {
  const navigate = useNavigate();
  const { sets, instances } = useComputeSets();
  useCompute();
  const backends = backendsView();

  const [mode, setMode] = useState<HomeMode>('marketplace');
  const [query, setQuery] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newSub, setNewSub] = useState('');
  const [newBackendId, setNewBackendId] = useState(backends[0]?.id ?? 'b-local');

  const trimmedQuery = query.trim();
  const matches = useMemo(
    () => (trimmedQuery ? matchComputeSets(sets, trimmedQuery) : []),
    [sets, trimmedQuery],
  );

  const officialSets = useMemo(() => sets.filter((item) => item.origin === 'official'), [sets]);
  const communitySets = useMemo(() => sets.filter((item) => item.origin === 'community'), [sets]);
  const myBaseSets = useMemo(() => sets.filter((item) => item.origin === 'custom'), [sets]);

  const instanceCountBySet = useMemo(() => {
    const map = new Map<string, number>();
    for (const inst of instances) {
      map.set(inst.setId, (map.get(inst.setId) ?? 0) + 1);
    }
    return map;
  }, [instances]);

  const handleFork = (set: ComputeSet) => {
    const forked = forkComputeSet(set.id);
    if (!forked) return;
    pushToast({
      message: `Forked “${set.name}” to MyBase`,
      detail: 'Ready to customize nodes, prompts & devices',
      tone: 'ok',
    });
    navigate(routes.computeSetTab(forked.id, 'architecture'));
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const created = createCustomComputeSet(
      newName.trim() || trimmedQuery || 'Untitled Compute Set',
      newSub.trim(),
      newBackendId,
    );
    setNewName('');
    setNewSub('');
    setCreateOpen(false);
    pushToast({ message: `Created “${created.name}” in MyBase`, tone: 'ok' });
    navigate(routes.computeSet(created.id));
  };

  const renderCard = (set: ComputeSet, reason?: string) => {
    const instCount = instanceCountBySet.get(set.id) ?? 0;
    return (
      <article
        key={set.id}
        className={s.setCard}
        data-origin={set.origin}
        data-compute-set-card={set.id}
      >
        <div className={s.setCardTop}>
          <span className={s.originBadge}>
            <span className={s.originDot} data-origin={set.origin} aria-hidden />
            <span>
              {set.origin === 'official'
                ? 'Official'
                : set.origin === 'community'
                  ? 'Community'
                  : 'MyBase'}
            </span>
          </span>
          <span className={s.versionMono}>{set.version}</span>
        </div>

        <div className={s.setCardBody}>
          <button
            type="button"
            className={s.setCardTitle}
            onClick={() => navigate(routes.computeSet(set.id))}
          >
            {set.name}
          </button>
          <p className={s.setCardSub}>{set.subtitle}</p>
          {reason ? <span className={s.matchReason}>{reason}</span> : null}
          {set.forkedFrom ? (
            <span className={s.forkLineage}>forked from {set.forkedFrom.name}</span>
          ) : null}
        </div>

        <div className={s.setCardFoot}>
          <span className={s.setStats}>
            {set.nodes.length} nodes · {instCount} inst · {set.boundBackendIds.length} dev
          </span>
          <button
            type="button"
            className={s.forkBtn}
            onClick={(e) => {
              e.stopPropagation();
              handleFork(set);
            }}
            data-compute-fork={set.id}
          >
            <IconBranch size={12} />
            <span>{set.origin === 'custom' ? 'Duplicate' : 'Remix'}</span>
          </button>
        </div>
      </article>
    );
  };

  return (
    <PlainLayout size="console">
      <div className={s.homeWrap} data-compute-v3>
        {/* Top bar: Title · AI Semantic Search · Marketplace | MyBase */}
        <header className={s.homeHeader}>
          <div className={s.brandGroup}>
            <h1 className={s.homeTitle}>Compute</h1>
            <span className={s.homeTag}>组合万物</span>
          </div>

          <div className={s.searchShell} role="search">
            <span className={s.searchSpark} aria-hidden>
              <SparkIcon size={13} />
            </span>
            <input
              type="text"
              className={s.searchInput}
              placeholder="Describe what you need (e.g. 多卡训练, 文献综述, SSH)…"
              aria-label="Semantic search compute sets"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              data-compute-search
            />
            {query ? (
              <button
                type="button"
                className={s.searchClear}
                aria-label="Clear search"
                onClick={() => setQuery('')}
              >
                <IconClose size={11} />
              </button>
            ) : null}
          </div>

          <div className={s.modeSeg} role="tablist" aria-label="Compute catalog mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'marketplace'}
              className={[s.modeSegBtn, mode === 'marketplace' ? s.modeSegBtnOn : ''].join(' ').trim()}
              onClick={() => setMode('marketplace')}
              data-compute-mode="marketplace"
            >
              Marketplace
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'mybase'}
              className={[s.modeSegBtn, mode === 'mybase' ? s.modeSegBtnOn : ''].join(' ').trim()}
              onClick={() => setMode('mybase')}
              data-compute-mode="mybase"
            >
              MyBase
            </button>
          </div>
        </header>

        {/* AI Semantic Search Results View */}
        {trimmedQuery ? (
          <section className={s.section} aria-label="AI matched compute sets">
            <div className={s.sectionHead}>
              <div className={s.sectionTitleWrap}>
                <h2 className={s.sectionTitle}>AI matched Compute Sets</h2>
                <span className={s.sectionMeta}>{matches.length} found</span>
              </div>
              <Button
                size="sm"
                onClick={() => {
                  setNewName(trimmedQuery);
                  setNewSub(`Custom workflow synthesized for: ${trimmedQuery}`);
                  setCreateOpen(true);
                }}
              >
                + Build custom for “{trimmedQuery.slice(0, 18)}”
              </Button>
            </div>

            {matches.length === 0 ? (
              <div className={s.searchEmpty}>
                <p className={s.instName}>No exact match yet for “{trimmedQuery}”</p>
                <p className={s.setCardSub}>
                  Create a fresh MyBase Compute Set tailored to this workflow and bind any local,
                  SSH, or cluster device.
                </p>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    setNewName(trimmedQuery);
                    setNewSub(`Custom environment for ${trimmedQuery}`);
                    setCreateOpen(true);
                  }}
                >
                  Create custom Compute Set
                </Button>
              </div>
            ) : (
              <div className={s.setGrid} data-compute-search-results>
                {matches.map((m) => renderCard(m.set, m.reason))}
              </div>
            )}
          </section>
        ) : mode === 'marketplace' ? (
          <>
            <section className={s.section} aria-label="Official compute sets" data-compute-official>
              <div className={s.sectionHead}>
                <div className={s.sectionTitleWrap}>
                  <h2 className={s.sectionTitle}>官方计算集 · Official</h2>
                  <span className={s.sectionMeta}>
                    {officialSets.length} {officialSets.length === 1 ? 'set' : 'sets'}
                  </span>
                </div>
              </div>
              <div className={s.setGrid}>
                {officialSets.map((set) => renderCard(set))}
              </div>
            </section>

            <section className={s.section} aria-label="Community compute sets" data-compute-community>
              <div className={s.sectionHead}>
                <div className={s.sectionTitleWrap}>
                  <h2 className={s.sectionTitle}>第三方计算集 · Community</h2>
                  <span className={s.sectionMeta}>
                    {communitySets.length} {communitySets.length === 1 ? 'set' : 'sets'}
                  </span>
                </div>
              </div>
              <div className={s.setGrid}>
                {communitySets.map((set) => renderCard(set))}
              </div>
            </section>
          </>
        ) : (
          <section className={s.section} aria-label="MyBase custom compute sets" data-compute-mybase>
            <div className={s.sectionHead}>
              <div className={s.sectionTitleWrap}>
                <h2 className={s.sectionTitle}>MyBase · 自定义计算集</h2>
                <span className={s.sectionMeta}>
                  {myBaseSets.length} {myBaseSets.length === 1 ? 'set' : 'sets'}
                </span>
              </div>
              <Button
                size="sm"
                variant="primary"
                icon={<IconPlus size={13} />}
                onClick={() => {
                  setNewName('');
                  setNewSub('');
                  setCreateOpen(true);
                }}
                data-compute-new-set
              >
                New Compute Set
              </Button>
            </div>

            <div className={s.setGrid}>
              <button
                type="button"
                className={s.createCard}
                onClick={() => {
                  setNewName('');
                  setNewSub('');
                  setCreateOpen(true);
                }}
              >
                <span className={s.createIcon}>
                  <IconPlus size={15} />
                </span>
                <div>
                  <p className={s.instName}>Create custom Compute Set</p>
                  <p className={s.setCardSub}>
                    Assemble a new workflow DAG and bind local, SSH, or cloud backends.
                  </p>
                </div>
              </button>

              {myBaseSets.map((set) => renderCard(set))}
            </div>
          </section>
        )}

        {/* Quiet compatibility strip to existing Compute v2 screens */}
        <footer className={s.legacyStrip} aria-label="Infrastructure views">
          <span className={s.legacyLabel}>Infrastructure</span>
          <Link className={s.legacyLink} to={routes.computeBackends()}>
            Backends ({backends.length})
          </Link>
          <Link className={s.legacyLink} to={routes.computeInstances()}>
            Machines
          </Link>
          <Link className={s.legacyLink} to={routes.computeActivity()}>
            Activity log
          </Link>
          <Link className={s.legacyLink} to={routes.computeRun()}>
            Quick Run
          </Link>
        </footer>
      </div>

      {/* Create Custom Compute Set modal */}
      {createOpen ? (
        <div
          className={s.modalBackdrop}
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setCreateOpen(false);
          }}
        >
          <form className={s.modalCard} onSubmit={handleCreate} role="dialog" aria-label="Create Compute Set">
            <h2 className={s.modalTitle}>New MyBase Compute Set</h2>
            <label className={s.fieldLabel}>
              Name
              <input
                className={s.fieldInput}
                autoFocus
                placeholder="e.g. Audio Research Pipeline"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
            </label>
            <label className={s.fieldLabel}>
              Purpose &amp; summary
              <textarea
                className={s.fieldTextarea}
                rows={3}
                placeholder="What workflow or environment does this set provide?"
                value={newSub}
                onChange={(e) => setNewSub(e.target.value)}
              />
            </label>
            <label className={s.fieldLabel}>
              Default device / backend
              <select
                className={s.fieldSelect}
                value={newBackendId}
                onChange={(e) => setNewBackendId(e.target.value)}
              >
                {backends.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.type})
                  </option>
                ))}
              </select>
            </label>
            <div className={s.modalFoot}>
              <Button size="sm" variant="ghost" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button size="sm" variant="primary" type="submit">
                Create in MyBase
              </Button>
            </div>
          </form>
        </div>
      ) : null}
    </PlainLayout>
  );
}

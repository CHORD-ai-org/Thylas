import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { routes } from '../../lib/routes';
import {
  extractBlockedReason,
  extractSkillLicense,
  extractUpstreamShort,
  filterDisplaySections,
  humanizeSkillTitle,
  parseSkillSections,
  pickRelatedSkills,
  type SkillDetailTab,
} from '../../lib/skill-doc';
import {
  CATALOG_META,
  CATALOG_SKILLS,
  categoryLabelFor,
  duplicateMineSkill,
  findSkillById,
  forkOfficialSkill,
  isOfficialEnabled,
  removeSkill,
  repoUrlFor,
  toggleMine,
  toggleOfficial,
  useSkills,
} from '../../state/skills';
import { pushToast } from '../../state/toast';
import { Button, EmptyState } from '../../components/ui';
import { IconBranch, IconMore, IconSkill, IconTrash } from '../../components/icons';
import { SkillOverviewTab } from './SkillOverviewTab';
import { SkillTryTab } from './SkillTryTab';
import { SkillSpecTab } from './SkillSpecTab';
import { SkillLineageTab } from './SkillLineageTab';
import s from './skillDetail.module.css';

const STATUS_LABEL: Record<string, string> = {
  referenced: 'Referenced',
  draft: 'Draft',
  ready: 'Ready',
  reused: 'Reused',
  blocked: 'Blocked',
  mine: 'My Skill',
};

const TABS: ReadonlyArray<{ id: SkillDetailTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'try', label: 'Try It' },
  { id: 'spec', label: 'Spec' },
  { id: 'lineage', label: 'Lineage' },
];

function isValidTab(raw: string | undefined): raw is SkillDetailTab {
  return raw === 'overview' || raw === 'try' || raw === 'spec' || raw === 'lineage';
}

export function SkillDetailPage() {
  const { skillId = '', tab: rawTab } = useParams();
  const navigate = useNavigate();
  const state = useSkills();

  const activeTab: SkillDetailTab = isValidTab(rawTab) ? rawTab : 'overview';
  const resolved = useMemo(() => findSkillById(skillId, state), [skillId, state]);

  const [officialBody, setOfficialBody] = useState<string | null>(null);
  const [bodyError, setBodyError] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [verifyCopied, setVerifyCopied] = useState(false);
  const [activeSecId, setActiveSecId] = useState('');

  /* Load vendored markdown body for official skills lazily. */
  useEffect(() => {
    if (!resolved || resolved.kind !== 'official') {
      setOfficialBody('');
      setBodyError('');
      return;
    }
    let cancelled = false;
    setOfficialBody(null);
    setBodyError('');
    void import('../../data/skills-bodies.json')
      .then((mod) => {
        if (cancelled) return;
        const bodies = mod.default as Record<string, string>;
        setOfficialBody(bodies[resolved.skill.name] ?? '');
      })
      .catch(() => {
        if (!cancelled) setBodyError('Could not load skill documentation.');
      });
    return () => {
      cancelled = true;
    };
  }, [resolved?.kind, resolved?.skill.name]);

  const body = resolved?.kind === 'mine' ? (resolved.skill.body ?? '') : (officialBody ?? '');
  const bodyLoading = resolved?.kind === 'official' && officialBody === null && bodyError === '';

  const isBlocked = resolved?.kind === 'official' && resolved.skill.status === 'blocked';
  const isEnabled = resolved
    ? resolved.kind === 'official'
      ? isOfficialEnabled(resolved.skill, state)
      : resolved.skill.enabled
    : false;

  const allSections = useMemo(() => parseSkillSections(body), [body]);
  const blockedReason = useMemo(() => (isBlocked ? extractBlockedReason(body) : ''), [isBlocked, body]);
  const displaySections = useMemo(
    () =>
      filterDisplaySections(allSections, {
        hasBlockedBanner: isBlocked && Boolean(blockedReason),
        hasVerifyCommand: Boolean(resolved?.skill.verify?.trim()),
      }),
    [allSections, isBlocked, blockedReason, resolved?.skill.verify],
  );
  const license = useMemo(() => extractSkillLicense(body), [body]);

  /* Prev / Next navigation within the catalog for effortless browsing */
  const { prevSkill, nextSkill } = useMemo(() => {
    if (!resolved || resolved.kind !== 'official') return { prevSkill: null, nextSkill: null };
    const idx = CATALOG_SKILLS.findIndex((x) => x.name === resolved.skill.name);
    if (idx === -1) return { prevSkill: null, nextSkill: null };
    return {
      prevSkill: idx > 0 ? CATALOG_SKILLS[idx - 1] ?? null : null,
      nextSkill: idx < CATALOG_SKILLS.length - 1 ? CATALOG_SKILLS[idx + 1] ?? null : null,
    };
  }, [resolved]);

  const related = useMemo(() => {
    if (!resolved) return [];
    return pickRelatedSkills(
      {
        name: resolved.skill.name,
        category: resolved.skill.category,
        source: resolved.kind === 'official' ? resolved.skill.source : undefined,
      },
      CATALOG_SKILLS,
      3,
    );
  }, [resolved]);

  /* Keyboard shortcuts: Esc -> back to catalog, [ / ] -> prev / next */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Escape' && !menuOpen) {
        navigate(routes.skills());
      } else if (e.key === '[' && prevSkill) {
        navigate(routes.skill(prevSkill.name, activeTab));
      } else if (e.key === ']' && nextSkill) {
        navigate(routes.skill(nextSkill.name, activeTab));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate, prevSkill, nextSkill, activeTab, menuOpen]);

  /* Active TOC highlight while scrolling Overview */
  useEffect(() => {
    if (activeTab !== 'overview' || displaySections.length === 0) return;
    setActiveSecId(displaySections[0]?.id ?? '');
    if (typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((en) => en.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        const topId = visible[0]?.target.getAttribute('id');
        if (topId) setActiveSecId(topId);
      },
      { rootMargin: '-80px 0px -65% 0px', threshold: 0.05 },
    );
    for (const sec of displaySections) {
      const el = document.getElementById(sec.id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [activeTab, displaySections]);

  if (!resolved) {
    return (
      <div className={s.shell}>
        <header className={s.topBar}>
          <Link className={s.crumbLink} to={routes.skills()}>
            ← Skills
          </Link>
        </header>
        <div className={s.scroll}>
          <div style={{ maxWidth: 520, margin: '64px auto' }}>
            <EmptyState
              title="Skill not found"
              hint={`No skill matches “${skillId}”. It may have been removed from My skills.`}
              action={
                <Button size="sm" variant="primary" onClick={() => navigate(routes.skills())}>
                  Back to Skills
                </Button>
              }
            />
          </div>
        </div>
      </div>
    );
  }

  const isOfficial = resolved.kind === 'official';
  const skill = resolved.skill;
  const routeKey = isOfficial ? skill.name : resolved.skill.id;
  const statusKey = isOfficial ? resolved.skill.status : 'mine';
  const title = humanizeSkillTitle(skill.name, body);
  const categoryLabel = categoryLabelFor(skill.category);
  const upstreamShort = isOfficial ? extractUpstreamShort(resolved.skill.source) : null;

  const handleToggle = () => {
    if (isOfficial) {
      toggleOfficial(resolved.skill.name);
    } else {
      toggleMine(resolved.skill.id);
    }
  };

  const handleFork = () => {
    const created = isOfficial
      ? forkOfficialSkill(resolved.skill.name, body)
      : duplicateMineSkill(resolved.skill.id);
    if (!created) return;
    pushToast({
      message: isOfficial ? `Forked “${skill.name}” to My skills` : `Duplicated “${skill.name}”`,
      detail: 'Now editable in Spec',
      tone: 'ok',
    });
    navigate(routes.skill(created.id, 'spec'));
  };

  const handleCopyRef = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      pushToast({ message: `Copied ${label}`, tone: 'ok' });
    } catch {
      pushToast({ message: 'Clipboard unavailable', tone: 'warn' });
    }
  };

  const handleCopyVerify = async () => {
    const cmd = skill.verify?.trim();
    if (!cmd) return;
    try {
      await navigator.clipboard.writeText(cmd);
      setVerifyCopied(true);
      pushToast({ message: 'Copied verify command', tone: 'ok' });
      window.setTimeout(() => setVerifyCopied(false), 1600);
    } catch {
      pushToast({ message: 'Clipboard unavailable', tone: 'warn' });
    }
  };

  const handleDelete = () => {
    if (resolved.kind !== 'mine') return;
    removeSkill(resolved.skill.id);
    pushToast({ message: `Removed “${resolved.skill.name}”`, tone: 'ok' });
    navigate(routes.skills());
  };

  const jumpToTab = (next: SkillDetailTab) => {
    navigate(routes.skill(routeKey, next), { replace: true });
  };

  return (
    <div className={s.shell} data-skill-detail-page={skill.name}>
      {/* Sticky Top Bar */}
      <header className={s.topBar}>
        <nav className={s.breadcrumbs} aria-label="Breadcrumb">
          <Link className={s.crumbLink} to={routes.skills()}>
            ← Skills
          </Link>
          <span className={s.crumbSep} aria-hidden>/</span>
          <span className={s.crumbMuted}>{categoryLabel}</span>
          <span className={s.crumbSep} aria-hidden>/</span>
          <span className={s.crumbCurrent}>{skill.name}</span>
        </nav>

        <div className={s.topActions}>
          <span className={s.statusPill} data-status={statusKey}>
            <span className={s.statusDot} data-status={statusKey} aria-hidden />
            {STATUS_LABEL[statusKey] ?? statusKey}
          </span>

          <button
            type="button"
            className={[s.topActionBtn, s.topActionPrimary].join(' ')}
            disabled={isBlocked}
            title={isBlocked ? 'Blocked — unmet dependency' : 'Preview this skill in Try It'}
            onClick={() => jumpToTab('try')}
          >
            Try It
          </button>

          <button
            type="button"
            className={s.topActionBtn}
            onClick={handleFork}
            data-skill-fork
          >
            <IconBranch size={12} />
            <span>{isOfficial ? 'Fork' : 'Duplicate'}</span>
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={isEnabled}
            aria-label={`Enable ${skill.name}`}
            disabled={isBlocked}
            title={isBlocked ? 'Blocked — this skill declares unmet dependencies' : undefined}
            className={[s.switch, isEnabled ? s.switchOn : ''].join(' ').trim()}
            onClick={handleToggle}
            data-skill-detail-toggle
          >
            <span className={s.knob} />
          </button>

          {!isOfficial ? (
            <div className={s.dangerMenuWrap}>
              <button
                type="button"
                className={s.topActionBtn}
                aria-label="More actions"
                onClick={() => setMenuOpen((v) => !v)}
              >
                <IconMore size={14} />
              </button>
              {menuOpen ? (
                <div className={s.menuPop} role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    className={s.menuItem}
                    onClick={() => {
                      setMenuOpen(false);
                      jumpToTab('spec');
                    }}
                  >
                    Edit Spec
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className={[s.menuItem, s.menuDanger].join(' ')}
                    onClick={() => {
                      setMenuOpen(false);
                      handleDelete();
                    }}
                  >
                    <IconTrash size={13} />
                    <span>Delete skill</span>
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </header>

      {/* Main Scroll Canvas */}
      <div className={s.scroll}>
        <div className={s.container}>
          <main className={s.mainCol}>
            {/* Hero */}
            <header className={s.hero}>
              <div className={s.heroTopRow}>
                <span
                  className={s.heroGlyph}
                  data-origin={isOfficial ? 'official' : 'mine'}
                  data-status={statusKey}
                  aria-hidden
                >
                  <IconSkill size={18} />
                </span>
                <h1 className={s.heroTitle}>{title}</h1>
              </div>

              <div className={s.heroMeta}>
                <span className={s.heroSlug}>{skill.name}</span>
                <span className={s.metaDot} aria-hidden>·</span>
                <span>{categoryLabel}</span>
                {upstreamShort ? (
                  <>
                    <span className={s.metaDot} aria-hidden>·</span>
                    {resolved.kind === 'official' && /^https?:\/\//i.test(resolved.skill.source) ? (
                      <a
                        className={s.metaLink}
                        href={resolved.skill.source}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {upstreamShort} ↗
                      </a>
                    ) : (
                      <span>{upstreamShort}</span>
                    )}
                  </>
                ) : null}
                {license ? (
                  <>
                    <span className={s.metaDot} aria-hidden>·</span>
                    <span>{license}</span>
                  </>
                ) : null}
              </div>

              <p className={s.heroDesc}>
                {skill.description || 'No description provided yet.'}
              </p>

              {!isOfficial && resolved.skill.forkedFrom ? (
                <div className={s.lineageNote}>
                  <span>↳ forked from</span>
                  <Link to={routes.skill(resolved.skill.forkedFrom.name)}>
                    {resolved.skill.forkedFrom.name}
                  </Link>
                </div>
              ) : null}
            </header>

            {/* Blocked Banner (only when status === 'blocked') */}
            {isBlocked ? (
              <div className={s.blockedBanner} role="alert" data-skill-blocked-banner>
                <span className={s.blockedTitle}>Blocked — Unmet runtime dependency</span>
                <p className={s.blockedText}>
                  {blockedReason ||
                    'This skill is locked off because its required Thylas runtime capability is not yet enabled.'}
                </p>
              </div>
            ) : null}

            {/* 4-Cell Flat I/O Contract Strip */}
            <section className={s.contractStrip} aria-label="Skill contract">
              <div className={s.contractCell}>
                <span className={s.contractLabel}>Inputs</span>
                <span className={s.contractValue}>{skill.inputs || '—'}</span>
              </div>
              <div className={s.contractCell}>
                <span className={s.contractLabel}>Outputs</span>
                <span className={s.contractValue}>{skill.outputs || '—'}</span>
              </div>
              <div className={s.contractCell}>
                <span className={[s.contractLabel, s.contractLabelWarn].join(' ')}>
                  Fails when
                </span>
                <span className={s.contractValue}>{skill.failsWhen || '—'}</span>
              </div>
              <div className={s.contractCell}>
                <span className={s.contractLabel}>
                  <span>Verify</span>
                  {skill.verify ? (
                    <button type="button" className={s.copyMini} onClick={handleCopyVerify}>
                      {verifyCopied ? 'Copied' : 'Copy'}
                    </button>
                  ) : null}
                </span>
                <span className={s.contractMono} title={skill.verify || undefined}>
                  {skill.verify || '—'}
                </span>
              </div>
            </section>

            {/* Underline Tab Bar */}
            <div className={s.tabBar} role="tablist" aria-label="Skill sections">
              {TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  className={[s.tabBtn, activeTab === tab.id ? s.tabBtnOn : ''].join(' ').trim()}
                  onClick={() => jumpToTab(tab.id)}
                  data-skill-tab={tab.id}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Active Tab Content */}
            {activeTab === 'overview' ? (
              <SkillOverviewTab
                sections={displaySections}
                loading={bodyLoading}
                error={bodyError}
                isMine={!isOfficial}
                onEditSpec={() => jumpToTab('spec')}
              />
            ) : activeTab === 'try' ? (
              <SkillTryTab
                resolved={resolved}
                body={body}
                sections={allSections}
                blocked={isBlocked}
                blockedReason={blockedReason}
              />
            ) : activeTab === 'spec' ? (
              <SkillSpecTab resolved={resolved} body={body} />
            ) : (
              <SkillLineageTab resolved={resolved} enabled={isEnabled} blocked={isBlocked} />
            )}
          </main>

          {/* Right Sticky Metadata Rail */}
          <aside className={s.rail} aria-label="Skill metadata and navigation">
            {/* Access */}
            <div className={s.railGroup}>
              <span className={s.railLabel}>Status &amp; Access</span>
              <div className={s.railAccessRow}>
                <span className={s.railAccessText}>
                  {isBlocked ? 'Locked (Blocked)' : isEnabled ? 'Enabled globally' : 'Disabled'}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isEnabled}
                  aria-label={`Toggle ${skill.name}`}
                  disabled={isBlocked}
                  className={[s.switch, isEnabled ? s.switchOn : ''].join(' ').trim()}
                  onClick={handleToggle}
                >
                  <span className={s.knob} />
                </button>
              </div>
              <p className={s.railHint}>
                {isBlocked
                  ? 'Enable only after Thylas persists per-skill session state.'
                  : isOfficial
                    ? 'Read-only official entry. Fork to customize prompts or rules.'
                    : 'Stored locally in your browser. Editable directly in Spec.'}
              </p>
            </div>

            {/* Metadata KV */}
            <div className={s.railGroup}>
              <span className={s.railLabel}>Metadata</span>
              <dl className={s.kvList}>
                <dt>Origin</dt>
                <dd>{isOfficial ? 'Official' : 'My skills'}</dd>
                <dt>Category</dt>
                <dd title={categoryLabel}>{categoryLabel}</dd>
                <dt>Slug</dt>
                <dd>
                  <button
                    type="button"
                    className={s.kvClick}
                    onClick={() => void handleCopyRef(`/${skill.name}`, 'slug')}
                    title="Copy /slug reference"
                  >
                    {skill.name}
                  </button>
                </dd>
                {isOfficial ? (
                  <>
                    <dt>Snapshot</dt>
                    <dd>{CATALOG_META.commit.slice(0, 7)}</dd>
                    <dt>Fetched</dt>
                    <dd>{CATALOG_META.fetchedAt.slice(0, 10)}</dd>
                  </>
                ) : null}
                {license ? (
                  <>
                    <dt>License</dt>
                    <dd>{license}</dd>
                  </>
                ) : null}
              </dl>
            </div>

            {/* On This Page TOC (Overview only) */}
            {activeTab === 'overview' && displaySections.length > 1 ? (
              <div className={s.railGroup}>
                <span className={s.railLabel}>On this page</span>
                <ul className={s.tocList}>
                  {displaySections.map((sec) => (
                    <li key={sec.id}>
                      <button
                        type="button"
                        className={[s.tocLink, activeSecId === sec.id ? s.tocLinkOn : '']
                          .join(' ')
                          .trim()}
                        onClick={() => {
                          setActiveSecId(sec.id);
                          document.getElementById(sec.id)?.scrollIntoView({
                            behavior: 'smooth',
                            block: 'start',
                          });
                        }}
                      >
                        {sec.heading}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {/* Quick Actions */}
            <div className={s.railGroup}>
              <span className={s.railLabel}>Quick Actions</span>
              <div className={s.actionList}>
                <button type="button" className={s.railAction} onClick={handleFork}>
                  <span>{isOfficial ? 'Fork to My skills' : 'Duplicate skill'}</span>
                  <IconBranch size={12} />
                </button>
                <button
                  type="button"
                  className={s.railAction}
                  onClick={() => void handleCopyRef(`/${skill.name}`, `/${skill.name}`)}
                >
                  <span>Copy /{skill.name}</span>
                  <span>⌘</span>
                </button>
                {isOfficial ? (
                  <a
                    className={s.railAction}
                    href={repoUrlFor(resolved.skill.path)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <span>View in catalog repo</span>
                    <span>↗</span>
                  </a>
                ) : null}
              </div>
            </div>

            {/* Related Skills */}
            {related.length > 0 ? (
              <div className={s.railGroup}>
                <span className={s.railLabel}>Related Skills</span>
                <div className={s.relatedList}>
                  {related.map((item) => (
                    <Link
                      key={item.name}
                      className={s.relatedItem}
                      to={routes.skill(item.name)}
                    >
                      <span className={s.relatedName}>{humanizeSkillTitle(item.name)}</span>
                      <span className={s.relatedSlug}>{item.name}</span>
                    </Link>
                  ))}
                </div>
                {prevSkill || nextSkill ? (
                  <div className={s.prevNext}>
                    {prevSkill ? (
                      <Link
                        className={s.prevNextLink}
                        to={routes.skill(prevSkill.name, activeTab)}
                        title={prevSkill.name}
                      >
                        ← Prev
                      </Link>
                    ) : (
                      <span />
                    )}
                    {nextSkill ? (
                      <Link
                        className={s.prevNextLink}
                        to={routes.skill(nextSkill.name, activeTab)}
                        title={nextSkill.name}
                      >
                        Next →
                      </Link>
                    ) : (
                      <span />
                    )}
                  </div>
                ) : null}
              </div>
            ) : null}
          </aside>
        </div>
      </div>
    </div>
  );
}

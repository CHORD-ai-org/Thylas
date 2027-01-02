import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { routes } from '../lib/routes';
import { extractUpstreamShort, humanizeSkillTitle } from '../lib/skill-doc';
import { PlainLayout } from '../shell/layouts';
import { Button, EmptyState, SectionLabel } from '../components/ui';
import { IconPlus, IconSearch, IconSkill } from '../components/icons';
import {
  CATALOG_CATEGORIES,
  CATALOG_META,
  CATALOG_SKILLS,
  createSkill,
  isOfficialEnabled,
  removeSkill,
  repoUrlFor,
  setAllEnabled,
  toggleMine,
  toggleOfficial,
  useSkills,
  type MineSkill,
  type OfficialSkill,
} from '../state/skills';
import s from './skills.module.css';

const STATUS_LABEL: Record<string, string> = {
  referenced: 'Referenced',
  draft: 'Draft',
  ready: 'Ready',
  reused: 'Reused',
  blocked: 'Blocked',
};

export function SkillsPage() {
  const navigate = useNavigate();
  const state = useSkills();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('all');
  const [adding, setAdding] = useState(false);

  const needle = query.trim().toLowerCase();
  const match = (name: string, description: string, cat: string) =>
    (needle === '' || name.toLowerCase().includes(needle) || description.toLowerCase().includes(needle)) &&
    (category === 'all' || cat === category);

  const mine = useMemo(
    () => state.mine.filter((x) => match(x.name, x.description, x.category)),
    [state.mine, needle, category],
  );
  const official = useMemo(
    () => CATALOG_SKILLS.filter((x) => match(x.name, x.description, x.path.split('/')[1] ?? '')),
    [needle, category],
  );
  const enabledCount = CATALOG_SKILLS.filter((x) => isOfficialEnabled(x, state)).length;

  return (
    <PlainLayout wide>
      <div className={s.page} data-skills-page>
        <header className={s.head}>
          <div className={s.headText}>
            <h1 className={s.title}>Skills</h1>
            <p className={s.sub}>Reusable capabilities enabled across your workspaces and coworkers.</p>
          </div>
          <div className={s.headActions}>
            <span className={s.searchWrap}>
              <IconSearch size={14} />
              <input
                className={s.search}
                placeholder="Search skills…"
                aria-label="Search skills"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                data-skill-search
              />
            </span>
            <Button size="sm" variant="primary" icon={<IconPlus size={12} />} onClick={() => setAdding((v) => !v)} data-add-skill>
              Add skill
            </Button>
          </div>
        </header>

        {adding ? (
          <AddSkillForm
            onDone={() => setAdding(false)}
            onCreate={(input) => {
              const created = createSkill(input);
              setAdding(false);
              navigate(routes.skill(created.id, 'spec'));
            }}
          />
        ) : null}

        <section data-my-skills>
          <SectionLabel>My skills</SectionLabel>
          {mine.length === 0 ? (
            <EmptyState
              title="No custom skills yet"
              hint="Create your own skills or fork an official entry to customize its contract."
              action={
                <Button size="sm" onClick={() => setAdding(true)} data-add-skill-empty>
                  <IconPlus size={12} /> Add skill
                </Button>
              }
            />
          ) : (
            <ul className={s.grid}>
              {mine.map((skill) => (
                <MineCard
                  key={skill.id}
                  skill={skill}
                  onOpen={() => navigate(routes.skill(skill.id))}
                />
              ))}
            </ul>
          )}
        </section>

        <section data-official-skills>
          <div className={s.sectionHead}>
            <SectionLabel>Official catalog</SectionLabel>
            <span className={s.count}>
              {official.length} skills · {enabledCount} enabled
              {enabledCount > 0 ? (
                <>
                  {' · '}
                  <button
                    type="button"
                    className={s.link}
                    onClick={() => setAllEnabled(false)}
                    data-skill-disable-all
                  >
                    Disable all
                  </button>
                </>
              ) : null}
            </span>
          </div>

          <div className={s.cats} role="group" aria-label="Categories">
            {['all', ...CATALOG_CATEGORIES.map((c) => c.id)].map((cat) => {
              const label = cat === 'all' ? 'All' : CATALOG_CATEGORIES.find((c) => c.id === cat)?.label ?? cat;
              return (
                <button
                  key={cat}
                  type="button"
                  className={[s.cat, category === cat ? s.catOn : ''].join(' ').trim()}
                  aria-pressed={category === cat}
                  onClick={() => setCategory(cat)}
                  data-skill-cat={cat}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {official.length === 0 ? (
            <EmptyState title="No matching skills" hint="Try another keyword or category." />
          ) : (
            <ul className={s.grid}>
              {official.map((skill) => (
                <OfficialCard
                  key={skill.name}
                  skill={skill}
                  enabled={isOfficialEnabled(skill, state)}
                  onOpen={() => navigate(routes.skill(skill.name))}
                />
              ))}
            </ul>
          )}
          <p className={s.provenance}>
            Source: chord-ai-skills (MIT) · snapshot {CATALOG_META.fetchedAt.slice(0, 10)} · commit{' '}
            {CATALOG_META.commit.slice(0, 7)}
          </p>
        </section>
      </div>
    </PlainLayout>
  );
}

function SkillToggle({
  name,
  enabled,
  blocked,
  onToggle,
}: {
  name: string;
  enabled: boolean;
  blocked: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      aria-label={`Enable ${name}`}
      disabled={blocked}
      title={blocked ? 'Blocked — this skill declares unmet dependencies' : undefined}
      className={[s.switch, enabled ? s.switchOn : ''].join(' ').trim()}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      data-skill-toggle={name}
    >
      <span className={s.knob} />
    </button>
  );
}

function MineCard({ skill, onOpen }: { skill: MineSkill; onOpen: () => void }) {
  return (
    <li className={s.card} data-skill-card={skill.name} data-enabled={skill.enabled || undefined} data-origin="mine">
      <div className={s.cardTop}>
        <button
          type="button"
          className={s.cardOpen}
          onClick={onOpen}
          data-skill-open={skill.name}
        >
          <span className={[s.cardIcon, s.cardIconMine].join(' ')}>
            <IconSkill size={14} />
          </span>
          <span className={s.cardTitleStack}>
            <span className={s.cardName}>{skill.name}</span>
            {skill.forkedFrom ? (
              <span className={s.cardSlug}>↳ forked from {skill.forkedFrom.name}</span>
            ) : (
              <span className={s.cardSlug}>{skill.category}</span>
            )}
          </span>
        </button>
        <div className={s.cardControls}>
          <SkillToggle name={skill.name} enabled={skill.enabled} blocked={false} onToggle={() => toggleMine(skill.id)} />
        </div>
      </div>
      <p className={s.cardDesc}>{skill.description || '—'}</p>
      <div className={s.cardFoot}>
        <span className={[s.status, s.statusOn].join(' ')} data-skill-status="mine">
          My skill
        </span>
        <div className={s.cardFootActions}>
          <button
            type="button"
            className={s.link}
            onClick={(e) => {
              e.stopPropagation();
              removeSkill(skill.id);
            }}
            data-skill-remove={skill.name}
          >
            Remove
          </button>
          <span className={s.openArrow} aria-hidden>↗</span>
        </div>
      </div>
    </li>
  );
}

function OfficialCard({
  skill,
  enabled,
  onOpen,
}: {
  skill: OfficialSkill;
  enabled: boolean;
  onOpen: () => void;
}) {
  const blocked = skill.status === 'blocked';
  const upstream = extractUpstreamShort(skill.source);
  return (
    <li className={s.card} data-skill-card={skill.name} data-enabled={enabled || undefined}>
      <div className={s.cardTop}>
        <button
          type="button"
          className={s.cardOpen}
          onClick={onOpen}
          data-skill-open={skill.name}
        >
          <span className={[s.cardIcon, blocked ? s.cardIconBlocked : ''].join(' ').trim()}>
            <IconSkill size={14} />
          </span>
          <span className={s.cardTitleStack}>
            <span className={s.cardName}>{humanizeSkillTitle(skill.name)}</span>
            <span className={s.cardSlug}>{upstream || skill.name}</span>
          </span>
        </button>
        <div className={s.cardControls}>
          <SkillToggle name={skill.name} enabled={enabled} blocked={blocked} onToggle={() => toggleOfficial(skill.name)} />
        </div>
      </div>
      <p className={s.cardDesc}>{skill.description || '—'}</p>
      <div className={s.cardFoot}>
        <span className={[s.status, s.statusOn].join(' ')} data-skill-status={skill.status}>
          {STATUS_LABEL[skill.status] ?? skill.status}
        </span>
        <div className={s.cardFootActions}>
          <a
            className={s.link}
            href={repoUrlFor(skill.path)}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => e.stopPropagation()}
          >
            Source
          </a>
          <span className={s.openArrow} aria-hidden>↗</span>
        </div>
      </div>
    </li>
  );
}

function AddSkillForm({
  onCreate,
  onDone,
}: {
  onCreate: (input: { name: string; description?: string; category?: string }) => void;
  onDone: () => void;
}) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Custom');
  return (
    <form
      className={s.form}
      data-add-skill-form
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        onCreate({ name, description, category });
      }}
    >
      <SectionLabel>New skill</SectionLabel>
      <input
        className={s.formInput}
        placeholder="Skill name"
        aria-label="Skill name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        data-add-skill-name
      />
      <input
        className={s.formInput}
        placeholder="One-line summary of what it automates"
        aria-label="Skill description"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />
      <input
        className={s.formInput}
        placeholder="Category"
        aria-label="Category"
        value={category}
        onChange={(e) => setCategory(e.target.value)}
      />
      <div className={s.formActions}>
        <Button size="sm" onClick={onDone} variant="ghost" type="button">
          Cancel
        </Button>
        <Button size="sm" variant="primary" type="submit" data-add-skill-submit>
          Create &amp; Edit Spec
        </Button>
      </div>
    </form>
  );
}

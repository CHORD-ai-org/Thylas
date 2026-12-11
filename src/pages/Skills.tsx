import { useMemo, useState } from 'react';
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
  referenced: '外部引用',
  draft: '草稿',
  ready: '已实战',
  reused: '已复用',
  blocked: '受阻',
};

/**
 * Skills page (REPO-PLAN P0-2/P0-3): the official catalog is vendored from
 * the upstream chord-ai-skills repo (`data/skills-catalog.json`), my skills
 * live in the local store. Toggles really enable and disable; a blocked skill
 * is visibly locked with its status as the reason. Card click expands the
 * SKILL.md detail inline — no modal. Visual spec: REPO-PLAN §9.
 */
export function SkillsPage() {
  const state = useSkills();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('全部');
  const [adding, setAdding] = useState(false);
  const [openName, setOpenName] = useState<string>('');

  const needle = query.trim().toLowerCase();
  const match = (name: string, description: string, cat: string) =>
    (needle === '' || name.toLowerCase().includes(needle) || description.toLowerCase().includes(needle)) &&
    (category === '全部' || cat === category);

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
          <h1 className={s.title}>技能</h1>
          <span className={s.searchWrap}>
            <IconSearch size={13} />
            <input
              className={s.search}
              placeholder="搜索技能"
              aria-label="搜索技能"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              data-skill-search
            />
          </span>
          <Button size="sm" onClick={() => setAdding((v) => !v)} data-add-skill>
            <IconPlus size={12} /> 添加技能
          </Button>
        </header>

        {adding ? (
          <AddSkillForm
            onDone={() => setAdding(false)}
            onCreate={(input) => {
              createSkill(input);
              setAdding(false);
            }}
          />
        ) : null}

        <section data-my-skills>
          <SectionLabel>我的技能</SectionLabel>
          {mine.length === 0 ? (
            <EmptyState
              title="尚无我的技能"
              hint="创建你自己的技能来自动化重复工作"
              action={
                <Button size="sm" onClick={() => setAdding(true)} data-add-skill-empty>
                  <IconPlus size={12} /> 添加技能
                </Button>
              }
            />
          ) : (
            <ul className={s.grid}>
              {mine.map((skill) => (
                <MineCard key={skill.id} skill={skill} />
              ))}
            </ul>
          )}
        </section>

        <section data-official-skills>
          <div className={s.sectionHead}>
            <SectionLabel>官方技能</SectionLabel>
            <span className={s.count}>
              {official.length} 个技能 · {enabledCount} 个已启用
              {enabledCount > 0 ? (
                <>
                  {' · '}
                  <button
                    type="button"
                    className={s.link}
                    onClick={() => setAllEnabled(false)}
                    data-skill-disable-all
                  >
                    全部禁用
                  </button>
                </>
              ) : null}
            </span>
          </div>

          <div className={s.cats} role="group" aria-label="分类">
            {['全部', ...CATALOG_CATEGORIES.map((c) => c.id)].map((cat) => {
              const label = cat === '全部' ? '全部' : CATALOG_CATEGORIES.find((c) => c.id === cat)?.label ?? cat;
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
            <EmptyState title="没有匹配的技能" hint="换个关键词或分类。" />
          ) : (
            <ul className={s.grid}>
              {official.map((skill) => (
                <OfficialCard
                  key={skill.name}
                  skill={skill}
                  enabled={isOfficialEnabled(skill, state)}
                  open={openName === skill.name}
                  onOpen={() => setOpenName((v) => (v === skill.name ? '' : skill.name))}
                />
              ))}
            </ul>
          )}
          <p className={s.provenance}>
            来源 chord-ai-skills（MIT）· 快照 {CATALOG_META.fetchedAt.slice(0, 10)} · commit{' '}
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
      aria-label={`${name} 启用`}
      disabled={blocked}
      title={blocked ? 'status: blocked — 技能声明了未满足的依赖' : undefined}
      className={[s.switch, enabled ? s.switchOn : ''].join(' ').trim()}
      onClick={onToggle}
      data-skill-toggle={name}
    >
      <span className={s.knob} />
    </button>
  );
}

function MineCard({ skill }: { skill: MineSkill }) {
  return (
    <li className={s.card} data-skill-card={skill.name} data-enabled={skill.enabled || undefined}>
      <div className={s.cardTop}>
        <span className={s.cardIcon}>
          <IconSkill size={13} />
        </span>
        <span className={s.cardName}>{skill.name}</span>
        <SkillToggle name={skill.name} enabled={skill.enabled} blocked={false} onToggle={() => toggleMine(skill.id)} />
      </div>
      <p className={s.cardDesc}>{skill.description || '—'}</p>
      <div className={s.cardFoot}>
        <span className={s.cardCat}>{skill.category}</span>
        <button type="button" className={s.link} onClick={() => removeSkill(skill.id)} data-skill-remove={skill.name}>
          删除
        </button>
      </div>
    </li>
  );
}

function OfficialCard({
  skill,
  enabled,
  open,
  onOpen,
}: {
  skill: OfficialSkill;
  enabled: boolean;
  open: boolean;
  onOpen: () => void;
}) {
  const blocked = skill.status === 'blocked';
  return (
    <li className={s.card} data-skill-card={skill.name} data-enabled={enabled || undefined}>
      <div className={s.cardTop}>
        <button
          type="button"
          className={s.cardOpen}
          onClick={onOpen}
          aria-expanded={open}
          data-skill-open={skill.name}
        >
          <span className={s.cardIcon}>
            <IconSkill size={13} />
          </span>
          <span className={s.cardName}>{skill.name}</span>
        </button>
        <SkillToggle name={skill.name} enabled={enabled} blocked={blocked} onToggle={() => toggleOfficial(skill.name)} />
      </div>
      <p className={s.cardDesc}>{skill.description || '—'}</p>
      <div className={s.cardFoot}>
        <span className={[s.status, s.statusOn].join(' ')} data-skill-status={skill.status}>
          {STATUS_LABEL[skill.status] ?? skill.status}
        </span>
        <a className={s.link} href={repoUrlFor(skill.path)} target="_blank" rel="noreferrer">
          来源
        </a>
      </div>
      {open ? <SkillDetail skill={skill} /> : null}
    </li>
  );
}

/** SKILL.md body rendered as plain sections — no markdown dependency. */
function SkillDetail({ skill }: { skill: OfficialSkill }) {
  const [body, setBody] = useState<string | null>(null);
  const [error, setError] = useState('');
  if (body === null && error === '') {
    void import('../data/skills-bodies.json')
      .then((mod) => setBody((mod.default as Record<string, string>)[skill.name] ?? ''))
      .catch(() => setError('正文快照未能载入。'));
  }
  const sections = (body ?? '')
    .split(/\n(?=## )/)
    .map((chunk) => {
      const at = chunk.indexOf('\n');
      return {
        heading: chunk.slice(0, at === -1 ? undefined : at).replace(/^##\s*/, ''),
        text: at === -1 ? '' : chunk.slice(at + 1).trim(),
      };
    })
    .filter((sec) => sec.heading !== '');
  return (
    <div className={s.detail} data-skill-detail={skill.name}>
      <dl className={s.fields}>
        <dt>inputs</dt>
        <dd>{skill.inputs || '—'}</dd>
        <dt>outputs</dt>
        <dd>{skill.outputs || '—'}</dd>
        <dt>fails_when</dt>
        <dd>{skill.failsWhen || '—'}</dd>
        <dt>verify</dt>
        <dd>{skill.verify || '—'}</dd>
      </dl>
      {error !== '' ? (
        <p className={s.detailNote}>{error}</p>
      ) : body === null ? (
        <p className={s.detailNote}>载入正文…</p>
      ) : (
        sections.map((sec) => (
          <div key={sec.heading} className={s.detailSection}>
            <h3 className={s.detailHeading}>{sec.heading}</h3>
            <p className={s.detailText}>{sec.text}</p>
          </div>
        ))
      )}
    </div>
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
  const [category, setCategory] = useState('我的');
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
      <SectionLabel>新技能</SectionLabel>
      <input
        className={s.formInput}
        placeholder="名称"
        aria-label="技能名称"
        value={name}
        onChange={(e) => setName(e.target.value)}
        data-add-skill-name
      />
      <input
        className={s.formInput}
        placeholder="一句话说明它自动化什么"
        aria-label="技能描述"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />
      <input
        className={s.formInput}
        placeholder="分类"
        aria-label="分类"
        value={category}
        onChange={(e) => setCategory(e.target.value)}
      />
      <div className={s.formActions}>
        <Button size="sm" onClick={onDone} variant="ghost" type="button">
          取消
        </Button>
        <Button size="sm" variant="primary" type="submit" data-add-skill-submit>
          创建
        </Button>
      </div>
    </form>
  );
}

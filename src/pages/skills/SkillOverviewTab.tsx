import type { SkillDocSection } from '../../lib/skill-doc';
import { MarkdownBody } from '../chat/Markdown';
import { Button } from '../../components/ui';
import s from './skillDetail.module.css';

export type SkillOverviewTabProps = {
  sections: readonly SkillDocSection[];
  loading: boolean;
  error: string;
  isMine: boolean;
  onEditSpec: () => void;
};

/**
 * Structured Overview renderer for `SKILL.md`:
 * - `trigger`: quiet sky-bordered callout
 * - `steps`: numbered execution timeline
 * - `rules` / `failures`: restrained guard list
 * - Everything else (tables, prose, code): rendered safely via `MarkdownBody`
 */
export function SkillOverviewTab({
  sections,
  loading,
  error,
  isMine,
  onEditSpec,
}: SkillOverviewTabProps) {
  if (error) {
    return (
      <div className={s.blockedBanner}>
        <span className={s.blockedTitle}>Could not load documentation</span>
        <p className={s.blockedText}>{error}</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className={s.skeletonList} aria-label="Loading skill documentation">
        <div className={s.skeletonLine} style={{ width: '32%' }} />
        <div className={s.skeletonLine} style={{ width: '88%' }} />
        <div className={s.skeletonLine} style={{ width: '74%' }} />
        <div className={s.skeletonLine} style={{ width: '60%' }} />
      </div>
    );
  }

  if (sections.length === 0) {
    return (
      <div className={s.emptyBox}>
        <h3 className={s.emptyTitle}>
          {isMine ? 'No specification written yet' : 'No extended documentation'}
        </h3>
        <p className={s.emptyText}>
          {isMine
            ? 'Add trigger criteria, execution steps, and hard rules in Spec so coworkers know exactly when and how to invoke this skill.'
            : 'This catalog entry carries only frontmatter metadata in the current snapshot.'}
        </p>
        {isMine ? (
          <Button size="sm" variant="primary" onClick={onEditSpec}>
            Edit Spec (SKILL.md)
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <div className={s.docFlow}>
      {sections.map((sec, idx) => (
        <section key={sec.id} id={sec.id} className={s.docSection} data-skill-sec={sec.id}>
          <h2 className={s.secHeading}>
            <span className={s.secIndex}>{String(idx + 1).padStart(2, '0')}</span>
            <span>{sec.heading}</span>
          </h2>

          {sec.kind === 'trigger' ? (
            <div className={s.triggerBox}>
              <div className={s.mdWrap}>
                <MarkdownBody source={sec.rawText} />
              </div>
            </div>
          ) : sec.kind === 'steps' && sec.steps.length > 0 ? (
            <ol className={s.stepList}>
              {sec.steps.map((step, i) => (
                <li key={i} className={s.stepItem}>
                  <span className={s.stepNum}>{String(i + 1).padStart(2, '0')}</span>
                  <div className={s.stepBody}>
                    <MarkdownBody source={step} />
                  </div>
                </li>
              ))}
            </ol>
          ) : (sec.kind === 'rules' || sec.kind === 'failures') && sec.bullets.length > 0 ? (
            <ul className={s.guardList}>
              {sec.bullets.map((item, i) => (
                <li key={i} className={s.guardItem}>
                  <span
                    className={[s.guardMark, sec.kind === 'failures' ? s.guardMarkWarn : '']
                      .join(' ')
                      .trim()}
                    aria-hidden
                  >
                    {sec.kind === 'failures' ? '!' : '⊘'}
                  </span>
                  <div className={s.mdWrap}>
                    <MarkdownBody source={item} />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className={s.mdWrap}>
              <MarkdownBody source={sec.rawText} />
            </div>
          )}
        </section>
      ))}
    </div>
  );
}

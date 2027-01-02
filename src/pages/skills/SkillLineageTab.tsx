import { useState } from 'react';
import { Link } from 'react-router-dom';
import { routes } from '../../lib/routes';
import { extractUpstreamShort } from '../../lib/skill-doc';
import { CATALOG_META, type ResolvedSkill } from '../../state/skills';
import { pushToast } from '../../state/toast';
import s from './skillDetail.module.css';

export type SkillLineageTabProps = {
  resolved: ResolvedSkill;
  enabled: boolean;
  blocked: boolean;
};

/**
 * Honest provenance, snapshot lineage blueprint, and local enablement scope.
 * Never fabricates invocation counts, ratings, or fake coworker bindings.
 */
export function SkillLineageTab({ resolved, enabled, blocked }: SkillLineageTabProps) {
  const [copied, setCopied] = useState(false);

  const isOfficial = resolved.kind === 'official';
  const skill = resolved.skill;
  const upstreamLabel = isOfficial
    ? extractUpstreamShort(resolved.skill.source) ?? 'Catalog source'
    : resolved.skill.forkedFrom?.name ?? 'Custom draft';

  const verifyCmd = skill.verify?.trim() ?? '';

  const handleCopyVerify = async () => {
    if (!verifyCmd) return;
    try {
      await navigator.clipboard.writeText(verifyCmd);
      setCopied(true);
      pushToast({ message: 'Copied verify command', tone: 'ok' });
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      pushToast({ message: 'Clipboard unavailable', tone: 'warn' });
    }
  };

  return (
    <div className={s.lineageWrap}>
      {/* Blueprint lineage flow (mirrors Compute card geometry) */}
      <section className={s.docSection}>
        <h2 className={s.secHeading}>
          <span className={s.secIndex}>01</span>
          <span>Provenance Lineage</span>
        </h2>

        <div className={s.lineageBay}>
          <div className={s.lineageRow}>
            <div className={s.lineageNode}>
              <span className={s.lineageKicker}>{isOfficial ? 'Upstream' : 'Origin'}</span>
              <span className={s.lineageName}>
                {isOfficial
                  ? upstreamLabel
                  : resolved.skill.forkedFrom
                    ? resolved.skill.forkedFrom.name
                    : 'Created locally'}
              </span>
              <span className={s.lineageSub}>
                {isOfficial ? 'External repository' : resolved.skill.forkedFrom ? 'Forked parent' : 'My skills'}
              </span>
            </div>

            <span className={s.lineageLinkLine} aria-hidden />

            <div className={s.lineageNode}>
              <span className={s.lineageKicker}>Catalog Snapshot</span>
              <span className={s.lineageName}>chord-ai-skills</span>
              <span className={s.lineageSub}>
                {CATALOG_META.commit.slice(0, 7)} · {CATALOG_META.fetchedAt.slice(0, 10)}
              </span>
            </div>

            <span className={s.lineageLinkLine} aria-hidden />

            <div className={[s.lineageNode, !isOfficial ? s.lineageNodeActive : ''].join(' ').trim()}>
              <span className={s.lineageKicker}>{isOfficial ? 'Local State' : 'My Skill Copy'}</span>
              <span className={s.lineageName}>
                {blocked ? 'Blocked' : enabled ? 'Enabled globally' : 'Disabled'}
              </span>
              <span className={s.lineageSub}>
                {isOfficial ? 'Read-only catalog entry' : 'Editable in browser storage'}
              </span>
            </div>
          </div>
        </div>

        {!isOfficial && resolved.skill.forkedFrom ? (
          <p className={s.lineageNote}>
            <span>↳ Forked from official entry</span>
            <Link to={routes.skill(resolved.skill.forkedFrom.name)}>
              {resolved.skill.forkedFrom.name}
            </Link>
          </p>
        ) : null}
      </section>

      {/* Honest enablement scope */}
      <section className={s.docSection}>
        <h2 className={s.secHeading}>
          <span className={s.secIndex}>02</span>
          <span>Scope &amp; Bindings</span>
        </h2>

        <div className={s.scopeCard}>
          <div className={s.scopeRow}>
            <div>
              <div className={s.scopeTitle}>Global local toggle</div>
              <div className={s.scopeDesc}>
                {blocked
                  ? 'Locked off until Thylas supports persistent per-skill session state.'
                  : enabled
                    ? 'Available across workspaces and Try It previews in this browser.'
                    : 'Turned off locally. Enable the switch in the header or rail to activate.'}
              </div>
            </div>
            <span className={s.statusPill} data-status={blocked ? 'blocked' : !isOfficial ? 'mine' : enabled ? 'ready' : 'referenced'}>
              <span className={s.statusDot} data-status={blocked ? 'blocked' : !isOfficial ? 'mine' : enabled ? 'ready' : 'referenced'} />
              {blocked ? 'Blocked' : enabled ? 'On' : 'Off'}
            </span>
          </div>

          <div className={s.scopeRow}>
            <div>
              <div className={s.scopeTitle}>Per-coworker &amp; workspace bindings</div>
              <div className={s.scopeDesc}>
                Not yet persisted separately. Use Try It to run this skill against any configured model today.
              </div>
            </div>
            <span style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--ink-3)' }}>
              Global only
            </span>
          </div>
        </div>
      </section>

      {/* Local verify command */}
      <section className={s.docSection}>
        <h2 className={s.secHeading}>
          <span className={s.secIndex}>03</span>
          <span>Verification Command</span>
        </h2>

        {verifyCmd ? (
          <div className={s.verifyCard}>
            <code className={s.verifyCmd}>{verifyCmd}</code>
            <button type="button" className={s.copyMini} onClick={handleCopyVerify}>
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        ) : (
          <div className={s.emptyBox}>
            <p className={s.emptyText}>No verification command declared for this skill.</p>
          </div>
        )}
      </section>
    </div>
  );
}

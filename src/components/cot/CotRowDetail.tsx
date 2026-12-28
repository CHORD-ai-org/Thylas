import type { CotDetail, CotLocale } from './types';
import s from './coworker-cot.module.css';

const COPY = {
  zh: {
    provenance: '来源',
    revision: '版本',
    budget: '预算',
    truncated: '已截断',
    drifted: '已漂移',
    command: '命令',
    undo: '撤销句柄',
    result: '返回',
    envelope: '信封',
    route: '协作路由',
    refs: '上下文引用',
    health: '健康状态',
    risk: '风险分级',
    op: '操作',
    target: '目标',
    approve: '模拟批准',
    reject: '模拟拒绝',
    approved: '已在本地原型中标记为批准',
    rejected: '已在本地原型中标记为拒绝',
    protoNote: '原型模拟 · 不会向 WAM 发送真实审批',
  },
  en: {
    provenance: 'Provenance',
    revision: 'Rev',
    budget: 'Budget',
    truncated: 'trimmed',
    drifted: 'drifted',
    command: 'Command',
    undo: 'Undo token',
    result: 'Result',
    envelope: 'Envelope',
    route: 'Route',
    refs: 'Refs',
    health: 'Health',
    risk: 'Risk',
    op: 'Op',
    target: 'Target',
    approve: 'Simulate approve',
    reject: 'Simulate reject',
    approved: 'Marked approved in local prototype',
    rejected: 'Marked rejected in local prototype',
    protoNote: 'Simulated · nothing is sent to WAM',
  },
} as const;

export function CotRowDetail({
  itemId,
  detail,
  locale,
  approvalDecision,
  onApprovalDecision,
}: {
  itemId: string;
  detail: CotDetail;
  locale: CotLocale;
  approvalDecision?: 'pending' | 'approved' | 'rejected';
  onApprovalDecision?: (id: string, decision: 'approved' | 'rejected') => void;
}) {
  const t = COPY[locale];

  switch (detail.kind) {
    case 'thought':
      return (
        <div className={s.detailBody}>
          <p className={s.detailProse}>{detail.text}</p>
          {detail.bullets && detail.bullets.length > 0 ? (
            <ul className={s.detailBullets}>
              {detail.bullets.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          ) : null}
        </div>
      );

    case 'diff':
      return (
        <div className={s.detailBody}>
          <div className={s.detailMetaRow}>
            <span className={s.detailMono}>{detail.target}</span>
            {detail.provenance ? (
              <span className={s.detailMuted}>
                {t.provenance} · {detail.provenance}
              </span>
            ) : null}
          </div>
          <pre className={s.diffBlock}>
            {detail.lines.map((line, i) => (
              <span
                key={i}
                className={
                  line.type === 'add'
                    ? s.diffLineAdd
                    : line.type === 'del'
                      ? s.diffLineDel
                      : s.diffLineCtx
                }
              >
                <span className={s.diffPrefix}>
                  {line.type === 'add' ? '+' : line.type === 'del' ? '-' : ' '}
                </span>
                {line.text}
              </span>
            ))}
          </pre>
        </div>
      );

    case 'snapshot':
      return (
        <div className={s.detailBody}>
          <div className={s.detailMetaRow}>
            <span className={s.detailMono}>
              {t.revision} {detail.revision}
            </span>
            <span className={s.detailMuted}>
              {t.budget} · {detail.budgetUsed}
            </span>
          </div>
          <ul className={s.kvList}>
            {detail.entries.map((entry, i) => (
              <li key={i} className={s.snapshotRow}>
                <span className={s.snapshotSource}>{entry.source}</span>
                <span className={s.detailMonoMuted}>{entry.revision}</span>
                <span className={s.detailMonoMuted}>{entry.budget}</span>
                {entry.truncated ? <span className={s.tagWarn}>{t.truncated}</span> : null}
                {entry.drifted ? <span className={s.tagWarn}>{t.drifted}</span> : null}
                {entry.note ? <span className={s.snapshotNote}>{entry.note}</span> : null}
              </li>
            ))}
          </ul>
        </div>
      );

    case 'command':
      return (
        <div className={s.detailBody}>
          <div className={s.kvGrid}>
            <div className={s.kvPair}>
              <span className={s.kvKey}>{t.command}</span>
              <span className={s.detailMono}>{detail.commandId}</span>
            </div>
            {Object.entries(detail.args).map(([k, v]) => (
              <div key={k} className={s.kvPair}>
                <span className={s.kvKey}>{k}</span>
                <span className={s.detailMonoMuted}>{v}</span>
              </div>
            ))}
            {detail.revision ? (
              <div className={s.kvPair}>
                <span className={s.kvKey}>{t.revision}</span>
                <span className={s.detailMonoMuted}>{detail.revision}</span>
              </div>
            ) : null}
            {detail.undoToken ? (
              <div className={s.kvPair}>
                <span className={s.kvKey}>{t.undo}</span>
                <span className={s.detailMonoMuted}>{detail.undoToken}</span>
              </div>
            ) : null}
            <div className={s.kvPair}>
              <span className={s.kvKey}>{t.result}</span>
              <span className={s.detailProseInline}>{detail.resultSummary}</span>
            </div>
          </div>
        </div>
      );

    case 'envelope':
      return (
        <div className={s.detailBody}>
          <div className={s.kvGrid}>
            <div className={s.kvPair}>
              <span className={s.kvKey}>{t.envelope}</span>
              <span className={s.detailMono}>
                {detail.envelopeId} · {detail.primitive}
              </span>
            </div>
            <div className={s.kvPair}>
              <span className={s.kvKey}>{t.route}</span>
              <span className={s.detailProseInline}>
                {detail.from} → {detail.to}
              </span>
            </div>
            {detail.contextRefs.length > 0 ? (
              <div className={s.kvPair}>
                <span className={s.kvKey}>{t.refs}</span>
                <span className={s.detailMonoMuted}>{detail.contextRefs.join(' · ')}</span>
              </div>
            ) : null}
            {detail.budget ? (
              <div className={s.kvPair}>
                <span className={s.kvKey}>{t.budget}</span>
                <span className={s.detailMonoMuted}>{detail.budget}</span>
              </div>
            ) : null}
          </div>
          <p className={s.detailProse}>{detail.note}</p>
        </div>
      );

    case 'health':
      return (
        <div className={s.detailBody}>
          <div className={s.detailMetaRow}>
            <span className={s.detailMono}>{detail.component}</span>
            <span
              className={
                detail.status === 'active'
                  ? s.tagOk
                  : detail.status === 'degraded'
                    ? s.tagWarn
                    : s.tagError
              }
            >
              {detail.status}
            </span>
            {detail.reasonCode ? <span className={s.detailMonoMuted}>{detail.reasonCode}</span> : null}
          </div>
          <p className={s.detailProse}>{detail.message}</p>
        </div>
      );

    case 'approval': {
      const effectiveDecision = approvalDecision ?? detail.decision ?? 'pending';
      return (
        <div className={s.detailBody}>
          <div className={s.kvGrid}>
            <div className={s.kvPair}>
              <span className={s.kvKey}>{t.risk}</span>
              <span className={detail.riskTier === 'L3' ? s.tagError : s.tagWarn}>
                {detail.riskTier}
              </span>
            </div>
            <div className={s.kvPair}>
              <span className={s.kvKey}>{t.op}</span>
              <span className={s.detailMono}>{detail.operation}</span>
            </div>
            <div className={s.kvPair}>
              <span className={s.kvKey}>{t.target}</span>
              <span className={s.detailProseInline}>{detail.target}</span>
            </div>
          </div>
          <p className={s.detailProse}>{detail.summary}</p>
          <div className={s.approvalBar}>
            {effectiveDecision === 'pending' ? (
              <>
                <button
                  type="button"
                  className={s.approvalBtn}
                  onClick={() => onApprovalDecision?.(itemId, 'approved')}
                >
                  {t.approve}
                </button>
                <button
                  type="button"
                  className={s.approvalBtnGhost}
                  onClick={() => onApprovalDecision?.(itemId, 'rejected')}
                >
                  {t.reject}
                </button>
              </>
            ) : (
              <span className={effectiveDecision === 'approved' ? s.tagOk : s.tagError}>
                {effectiveDecision === 'approved' ? t.approved : t.rejected}
              </span>
            )}
            <span className={s.approvalNote}>{t.protoNote}</span>
          </div>
        </div>
      );
    }
  }
}

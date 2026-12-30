import { useState } from 'react';
import type { ComputeSet, ComputeSetInstance, ComputeSetTab } from '../../lib/compute-sets';
import { COMPUTE_CADENCE_LABEL } from '../../lib/compute-sets';
import type { Backend } from '../../data/compute';
import { ComputeBrandIcon } from '../../components/ComputeBrandIcon';
import { IconChevron, IconPlus } from '../../components/icons';
import s from './computeTopology.module.css';

export type ComputeTopologyCardProps = {
  set: ComputeSet;
  instances: ComputeSetInstance[];
  backends: Backend[];
  onGoTab: (tab: ComputeSetTab) => void;
};

/**
 * Cloudflare Workers–grade 3-column architectural topology card:
 * - Left: double-framed collapsible accordions (Inputs / Stages / Queues)
 * - Center: Hero Compute Set node with Observability dotted leader rows & live halo dot
 * - Right: collapsible Bindings / Devices card showing authentic third-party logos
 * - Connected via smooth rounded orthogonal SVG bus connectors with crisp arrowheads
 */
export function ComputeTopologyCard({
  set,
  instances,
  backends,
  onGoTab,
}: ComputeTopologyCardProps) {
  const [openLeft, setOpenLeft] = useState<'inputs' | 'stages' | 'queues' | null>(null);
  const [bindOpen, setBindOpen] = useState(true);
  const [hoverSide, setHoverSide] = useState<'inputs' | 'stages' | 'queues' | 'bind' | null>(null);

  const inputNodes = set.nodes.filter((n) => n.role === 'input');
  const stageNodes = set.nodes.filter((n) => n.role !== 'input');
  const activeInstances = instances.filter((i) => i.state === 'running' || i.state === 'queued');
  const runningCount = instances.filter((i) => i.state === 'running').length;
  const boundBackends = backends.filter((b) => set.boundBackendIds.includes(b.id));

  const toggleLeft = (key: 'inputs' | 'stages' | 'queues') => {
    setOpenLeft((cur) => (cur === key ? null : key));
  };

  const lineColor = (active: boolean) =>
    active ? '#3b82f6' : 'color-mix(in srgb, var(--ink) 28%, transparent)';

  return (
    <section className={s.canvas} aria-label="Compute Set topology" data-compute-topology>
      <div className={s.grid}>
        {/* ================= LEFT: Inputs / Stages / Queues ================= */}
        <div className={s.leftStack}>
          {/* Inputs accordion */}
          <div
            className={[s.tray, hoverSide === 'inputs' || openLeft === 'inputs' ? s.trayActive : '']
              .join(' ')
              .trim()}
            onMouseEnter={() => setHoverSide('inputs')}
            onMouseLeave={() => setHoverSide(null)}
          >
            <div className={s.innerCard}>
              <button
                type="button"
                className={s.accHeader}
                aria-expanded={openLeft === 'inputs'}
                onClick={() => toggleLeft('inputs')}
                data-topo-acc="inputs"
              >
                <span className={s.accLeft}>
                  <span>Inputs</span>
                  <span className={[s.countPill, inputNodes.length > 0 ? s.countPillActive : ''].join(' ').trim()}>
                    {inputNodes.length}
                  </span>
                </span>
                <span className={[s.chevron, openLeft === 'inputs' ? s.chevronOpen : ''].join(' ').trim()}>
                  <IconChevron size={12} dir="down" />
                </span>
              </button>
              {openLeft === 'inputs' ? (
                <div className={s.accBody}>
                  {inputNodes.length === 0 ? (
                    <span className={s.accEmpty}>No input nodes yet</span>
                  ) : (
                    inputNodes.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        className={s.accRow}
                        onClick={() => onGoTab('architecture')}
                      >
                        <span className={s.accRowLabel}>{n.label}</span>
                        <span className={s.accRowMeta}>{n.code}</span>
                      </button>
                    ))
                  )}
                </div>
              ) : null}
            </div>
          </div>

          {/* Stages accordion */}
          <div
            className={[s.tray, hoverSide === 'stages' || openLeft === 'stages' ? s.trayActive : '']
              .join(' ')
              .trim()}
            onMouseEnter={() => setHoverSide('stages')}
            onMouseLeave={() => setHoverSide(null)}
          >
            <div className={s.innerCard}>
              <button
                type="button"
                className={s.accHeader}
                aria-expanded={openLeft === 'stages'}
                onClick={() => toggleLeft('stages')}
                data-topo-acc="stages"
              >
                <span className={s.accLeft}>
                  <span>Stages</span>
                  <span className={[s.countPill, stageNodes.length > 0 ? s.countPillActive : ''].join(' ').trim()}>
                    {stageNodes.length}
                  </span>
                </span>
                <span className={[s.chevron, openLeft === 'stages' ? s.chevronOpen : ''].join(' ').trim()}>
                  <IconChevron size={12} dir="down" />
                </span>
              </button>
              {openLeft === 'stages' ? (
                <div className={s.accBody}>
                  {stageNodes.length === 0 ? (
                    <span className={s.accEmpty}>No stages yet</span>
                  ) : (
                    stageNodes.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        className={s.accRow}
                        onClick={() => onGoTab('architecture')}
                      >
                        <span className={s.accRowLabel}>{n.label}</span>
                        <span className={s.accRowMeta}>{n.role}</span>
                      </button>
                    ))
                  )}
                </div>
              ) : null}
            </div>
          </div>

          {/* Queues accordion */}
          <div
            className={[s.tray, hoverSide === 'queues' || openLeft === 'queues' ? s.trayActive : '']
              .join(' ')
              .trim()}
            onMouseEnter={() => setHoverSide('queues')}
            onMouseLeave={() => setHoverSide(null)}
          >
            <div className={s.innerCard}>
              <button
                type="button"
                className={s.accHeader}
                aria-expanded={openLeft === 'queues'}
                onClick={() => toggleLeft('queues')}
                data-topo-acc="queues"
              >
                <span className={s.accLeft}>
                  <span>Queues</span>
                  <span className={[s.countPill, activeInstances.length > 0 ? s.countPillActive : ''].join(' ').trim()}>
                    {activeInstances.length}
                  </span>
                </span>
                <span className={[s.chevron, openLeft === 'queues' ? s.chevronOpen : ''].join(' ').trim()}>
                  <IconChevron size={12} dir="down" />
                </span>
              </button>
              {openLeft === 'queues' ? (
                <div className={s.accBody}>
                  {activeInstances.length === 0 ? (
                    <span className={s.accEmpty}>Queue is idle</span>
                  ) : (
                    activeInstances.map((inst) => (
                      <button
                        key={inst.id}
                        type="button"
                        className={s.accRow}
                        onClick={() => onGoTab('instances')}
                      >
                        <span className={s.accRowLabel}>{inst.name}</span>
                        <span className={s.accRowMeta}>{inst.state}</span>
                      </button>
                    ))
                  )}
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {/* ================= LEFT ORTHOGONAL BUS CONNECTORS ================= */}
        <div className={s.connectorCol} aria-hidden>
          <svg className={s.connectorSvg} viewBox="0 0 44 166" preserveAspectRatio="none">
            {/* Top bus: Inputs -> center arrow */}
            <path
              d="M 0 24 H 14 Q 22 24 22 32 V 75 Q 22 83 30 83 H 40"
              fill="none"
              stroke={lineColor(hoverSide === 'inputs')}
              strokeWidth={hoverSide === 'inputs' ? 1.8 : 1.25}
              vectorEffect="non-scaling-stroke"
            />
            {/* Middle straight line: Stages -> center */}
            <path
              d="M 0 83 H 40"
              fill="none"
              stroke={lineColor(hoverSide === 'stages')}
              strokeWidth={hoverSide === 'stages' ? 1.8 : 1.25}
              vectorEffect="non-scaling-stroke"
            />
            {/* Bottom bus: Queues -> center */}
            <path
              d="M 0 142 H 14 Q 22 142 22 134 V 91 Q 22 83 30 83 H 40"
              fill="none"
              stroke={lineColor(hoverSide === 'queues')}
              strokeWidth={hoverSide === 'queues' ? 1.8 : 1.25}
              vectorEffect="non-scaling-stroke"
            />
            {/* Crisp arrowhead entering core node */}
            <path
              d="M 38 79.5 L 43 83 L 38 86.5 Z"
              fill={lineColor(hoverSide === 'inputs' || hoverSide === 'stages' || hoverSide === 'queues')}
            />
          </svg>
        </div>

        {/* ================= CENTER: Core Compute Set Node ================= */}
        <div className={s.tray}>
          <div className={s.innerCard}>
            <div className={s.coreHeader}>
              <div className={s.coreIdentity}>
                <span className={s.coreGlyph} aria-hidden>
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5.5 4.2 2.2 8l3.3 3.8M10.5 4.2 13.8 8l-3.3 3.8" />
                  </svg>
                </span>
                <span className={s.coreTitle}>{set.name}</span>
              </div>
              <span className={s.corePulseWrap} title="Active topology">
                <span className={s.corePulseDot} />
              </span>
            </div>

            <div className={s.coreBody}>
              <span className={s.obsEyebrow}>Observability</span>

              <div className={s.leaderRow}>
                <span className={s.leaderLabel}>Agent Brief</span>
                <span className={s.leaderLine} aria-hidden />
                <span className={[s.statusPill, s.statusPillOn].join(' ')}>
                  <span className={s.pillDotGreen} aria-hidden />
                  <span>{COMPUTE_CADENCE_LABEL[set.agentBrief.cadence]}</span>
                </span>
              </div>

              <div className={s.leaderRow}>
                <span className={s.leaderLabel}>Run Telemetry</span>
                <span className={s.leaderLine} aria-hidden />
                <span className={[s.statusPill, runningCount > 0 ? s.statusPillOn : ''].join(' ').trim()}>
                  <span
                    className={runningCount > 0 ? s.pillDotBlue : undefined}
                    aria-hidden
                  />
                  <span>{runningCount > 0 ? `${runningCount} running` : 'Idle'}</span>
                </span>
              </div>

              <div className={s.leaderRow}>
                <span className={s.leaderLabel}>Parity Rate</span>
                <span className={s.leaderLine} aria-hidden />
                <span className={[s.statusPill, s.statusPillOn].join(' ')}>
                  <span className={s.pillDotGreen} aria-hidden />
                  <span>{set.successRatePct}%</span>
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* ================= RIGHT STRAIGHT CONNECTOR ================= */}
        <div className={s.connectorCol} aria-hidden>
          <svg className={s.connectorRightSvg} viewBox="0 0 44 24">
            <path
              d="M 0 12 H 39"
              fill="none"
              stroke={lineColor(hoverSide === 'bind')}
              strokeWidth={hoverSide === 'bind' ? 1.8 : 1.25}
            />
            <path
              d="M 37 8.5 L 43 12 L 37 15.5 Z"
              fill={lineColor(hoverSide === 'bind')}
            />
          </svg>
        </div>

        {/* ================= RIGHT: Bound Devices / Targets ================= */}
        <div
          className={[s.tray, hoverSide === 'bind' ? s.trayActive : ''].join(' ').trim()}
          onMouseEnter={() => setHoverSide('bind')}
          onMouseLeave={() => setHoverSide(null)}
        >
          <div className={s.innerCard}>
            <button
              type="button"
              className={s.bindHeaderBtn}
              aria-expanded={bindOpen}
              onClick={() => setBindOpen((v) => !v)}
              data-topo-bind-toggle
            >
              <span className={s.accLeft}>
                <span>Bindings</span>
                <span className={[s.countPill, boundBackends.length > 0 ? s.countPillActive : ''].join(' ').trim()}>
                  {boundBackends.length}
                </span>
              </span>
              <span className={[s.chevron, bindOpen ? s.chevronOpen : ''].join(' ').trim()}>
                <IconChevron size={12} dir="down" />
              </span>
            </button>

            {bindOpen ? (
              <>
                <button
                  type="button"
                  className={s.bindActionRow}
                  onClick={() => onGoTab('devices')}
                >
                  <span>Bind device</span>
                  <IconPlus size={13} />
                </button>

                <div className={s.bindSection}>
                  <span className={s.bindGroupLabel}>TARGETS</span>
                  {boundBackends.length === 0 ? (
                    <span className={s.accEmpty}>No devices bound yet</span>
                  ) : (
                    boundBackends.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        className={s.bindDeviceRow}
                        onClick={() => onGoTab('devices')}
                      >
                        <span className={s.bindDeviceLeft}>
                          <ComputeBrandIcon kind={b.type} size={14} framed />
                          <span className={s.bindDeviceName}>{b.name}</span>
                        </span>
                        {b.id === set.defaultBackendId ? (
                          <span className={s.bindDefaultTag}>DEFAULT</span>
                        ) : null}
                      </button>
                    ))
                  )}
                </div>
              </>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}

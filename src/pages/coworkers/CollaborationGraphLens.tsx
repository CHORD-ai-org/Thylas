import { useState } from 'react';
import type { Coworker } from '../../data/coworkers';
import { coworkersView } from '../../state/coworkers';
import { CoworkerAvatar } from '../../components/CoworkerAvatar';
import { IconButton } from '../../components/ui';
import { IconClose } from '../../components/icons';
import s from './coworkerStudio.module.css';

type TopologyId =
  | 'orchestrator'
  | 'verifier'
  | 'teams'
  | 'bus'
  | 'blackboard'
  | 'dag';

const TOPOLOGIES: readonly { id: TopologyId; label: string; mediator: string; edges: string[] }[] = [
  {
    id: 'orchestrator',
    label: 'Orchestrator–Subagent',
    mediator: 'Coordinator Dispatch · Structured Delegation Envelopes',
    edges: ['Delegate → Subtask', 'Deliver → Synthesis', 'Ask (No control transfer)'],
  },
  {
    id: 'verifier',
    label: 'Generator–Verifier',
    mediator: 'Bounded Verification Loop · Max 3 Revisions',
    edges: ['Publish → Draft', 'Review / Challenge ↺', 'Approve → Commit'],
  },
  {
    id: 'teams',
    label: 'Agent Teams',
    mediator: 'Parallel Specialist Tracks · Owned Partitions',
    edges: ['Milestone Sync', 'Handoff (Signed)', 'Shared Context Ref'],
  },
  {
    id: 'bus',
    label: 'Message Bus',
    mediator: 'Topic Event Spine · Filter → Coalesce → Wake-up Budget',
    edges: ['Subscribe (Filtered)', 'Publish Event', 'Cycle Breaker Active'],
  },
  {
    id: 'blackboard',
    label: 'Shared Blackboard',
    mediator: 'Versioned Hypothesis Board · CAS Optimistic Lock',
    edges: ['CAS Read / Write', 'Partition Claim', 'Convergence Checkpoint'],
  },
  {
    id: 'dag',
    label: 'Dynamic Task DAG',
    mediator: 'Runtime Task Graph · Shared Env Dependencies & Checkpoints',
    edges: ['Depends-On Edge', 'Parallel Fork / Join', 'Runtime Node Mutation'],
  },
];

export function CollaborationGraphLens({ coworker }: { coworker: Coworker }) {
  const [topology, setTopology] = useState<TopologyId>('orchestrator');
  const [selectedPeer, setSelectedPeer] = useState<Coworker | null>(null);

  const peers = coworkersView().filter((c) => c.id !== coworker.id).slice(0, 4);
  const currentTopo = TOPOLOGIES.find((t) => t.id === topology) ?? TOPOLOGIES[0]!;

  return (
    <div className={s.stage} data-coworker-lens="collaboration">
      <div className={s.stageToolbar}>
        <div className={s.topoPills} role="group" aria-label="Collaboration topology">
          {TOPOLOGIES.map((t) => (
            <button
              key={t.id}
              type="button"
              className={[s.topoPill, topology === t.id ? s.topoPillOn : ''].join(' ').trim()}
              onClick={() => setTopology(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <span className={s.chunkMeta}>Declared topology · live AMOD coordinator pending</span>
      </div>

      <div className={s.stageCanvas}>
        <div className={s.graphArena}>
          {/* Top / Lead tier */}
          <div className={s.graphRow}>
            <button
              type="button"
              className={[
                s.peerNode,
                s.peerNodeSelf,
                selectedPeer?.id === coworker.id ? s.peerNodeSelected : '',
              ]
                .join(' ')
                .trim()}
              onClick={() => setSelectedPeer(selectedPeer?.id === coworker.id ? null : coworker)}
            >
              <CoworkerAvatar id={coworker.id} size={40} />
              <span className={s.peerMeta}>
                <span className={s.peerName}>{coworker.name}</span>
                <span className={s.peerRole}>
                  {topology === 'orchestrator'
                    ? 'Current · Coordinator / Lead'
                    : topology === 'verifier'
                      ? 'Current · Generator'
                      : 'Current colleague'}
                </span>
              </span>
            </button>
          </div>

          {/* Topology structural spine / mediator */}
          <div className={s.mediatorNode}>
            <span>{currentTopo.mediator}</span>
          </div>

          {/* Semantic protocol edges */}
          <div className={s.edgeStrip}>
            {currentTopo.edges.map((edge) => (
              <span key={edge} className={s.edgeChip}>
                {edge}
              </span>
            ))}
          </div>

          {/* Peer tier */}
          <div className={s.graphRow}>
            {peers.length > 0 ? (
              peers.map((peer, idx) => (
                <button
                  key={peer.id}
                  type="button"
                  className={[
                    s.peerNode,
                    selectedPeer?.id === peer.id ? s.peerNodeSelected : '',
                  ]
                    .join(' ')
                    .trim()}
                  onClick={() => setSelectedPeer(selectedPeer?.id === peer.id ? null : peer)}
                >
                  <CoworkerAvatar id={peer.id} size={36} />
                  <span className={s.peerMeta}>
                    <span className={s.peerName}>{peer.name}</span>
                    <span className={s.peerRole}>
                      {topology === 'verifier' && idx === 0
                        ? 'Independent Verifier'
                        : peer.status === 'paused'
                          ? 'Paused peer'
                          : 'Standing peer'}
                    </span>
                  </span>
                </button>
              ))
            ) : (
              <p className={s.objEmpty}>
                Create a second Coworker to inspect peer relationships and Crew topologies.
              </p>
            )}
          </div>
        </div>

        {selectedPeer ? (
          <aside className={[s.inspector, 'glass'].join(' ')} aria-label="Peer relationship inspector">
            <div className={s.inspectorHead}>
              <span className={s.inspectorTitle}>{selectedPeer.name}</span>
              <IconButton label="Close inspector" onClick={() => setSelectedPeer(null)}>
                <IconClose size={12} />
              </IconButton>
            </div>
            <p className={s.inspectorText}>
              {selectedPeer.responsibilities.forWork || selectedPeer.description}
            </p>
            <div className={s.grantFormula}>
              <strong>Transactive profile (AMOD)</strong>
              <br />
              Awaiting first reviewed collaboration run — telemetry populates strictly from verified
              deliveries and never from self-rating.
            </div>
          </aside>
        ) : null}
      </div>
    </div>
  );
}

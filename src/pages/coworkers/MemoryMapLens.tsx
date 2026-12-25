import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Coworker } from '../../data/coworkers';
import { routes } from '../../lib/routes';
import { artifactById } from '../../state/artifacts';
import { CoworkerAvatar } from '../../components/CoworkerAvatar';
import { Button, IconButton } from '../../components/ui';
import { IconClose } from '../../components/icons';
import s from './coworkerStudio.module.css';

type MemoryOrbit = 'all' | 'personal' | 'shared' | 'reference' | 'transactive';

type MemoryNode = {
  id: string;
  orbit: Exclude<MemoryOrbit, 'all'>;
  name: string;
  version: string;
  policies: string[];
  retrievedInLastRun: boolean;
  detail: string;
  route?: string;
  pendingProposal?: boolean;
};

export function MemoryMapLens({ coworker }: { coworker: Coworker }) {
  const [orbitFilter, setOrbitFilter] = useState<MemoryOrbit>('all');
  const [highlightSnapshot, setHighlightSnapshot] = useState(false);
  const [selected, setSelected] = useState<MemoryNode | null>(null);

  const pinnedNodes: MemoryNode[] = coworker.pinnedArtifactIds
    .map((id) => artifactById(id))
    .filter(Boolean)
    .map((art) => ({
      id: `art-${art!.id}`,
      orbit: 'shared',
      name: art!.name,
      version: `pinned · ${art!.kind}`,
      policies: ['Read', 'Propose'],
      retrievedInLastRun: true,
      detail: 'Pinned artifact reference declared in this Coworker’s working scope (reference, not a copy).',
      route: routes.artifact(art!.id),
    }));

  const personalNodes: MemoryNode[] = [
    {
      id: 'personal-mind',
      orbit: 'personal',
      name: 'Mind Framework & Heuristics',
      version: `v${coworker.mindFramework?.version ?? 1}`,
      policies: ['Direct Write'],
      retrievedInLastRun: true,
      detail: coworker.mindFramework?.contextPolicy ?? 'Uses only declared context sources.',
    },
    {
      id: 'personal-episodic',
      orbit: 'personal',
      name: 'Episodic Work Log',
      version: 'awaiting GSC',
      policies: ['Append'],
      retrievedInLastRun: false,
      detail: 'Reviewed task lessons populate here once GSC Chunk storage is connected.',
    },
  ];

  const outerNodes: MemoryNode[] = [
    ...coworker.memberships.map((m) => ({
      id: `ref-${m.wsId}`,
      orbit: 'reference' as const,
      name: `Workspace scope · ${m.wsId}`,
      version: 'read-only',
      policies: ['Read'],
      retrievedInLastRun: false,
      detail: `Role: ${m.role}. Access follows explicit Workspace and Project grant intersection.`,
    })),
    {
      id: 'transactive-dir',
      orbit: 'transactive',
      name: 'Transactive Directory',
      version: 'AMOD · read-only',
      policies: ['Read'],
      retrievedInLastRun: false,
      detail: 'Who knows what across your Coworkers. Updated strictly from reviewed collaboration runs.',
    },
  ];

  const allNodes = [...personalNodes, ...pinnedNodes, ...outerNodes];
  const retrievedCount = allNodes.filter((n) => n.retrievedInLastRun).length;

  const isVisible = (node: MemoryNode) => orbitFilter === 'all' || node.orbit === orbitFilter;
  const isDimmed = (node: MemoryNode) =>
    !isVisible(node) || (highlightSnapshot && !node.retrievedInLastRun);

  return (
    <div className={s.stage} data-coworker-lens="memory">
      <div className={s.stageToolbar}>
        <div className={s.stageToolGroup}>
          {(['all', 'personal', 'shared', 'reference', 'transactive'] as const).map((orb) => (
            <button
              key={orb}
              type="button"
              className={[s.topoPill, orbitFilter === orb ? s.topoPillOn : ''].join(' ').trim()}
              onClick={() => setOrbitFilter(orb)}
            >
              {orb[0]!.toUpperCase() + orb.slice(1)}
            </button>
          ))}
        </div>
        <div className={s.stageToolGroup}>
          <Button
            size="sm"
            variant={highlightSnapshot ? 'primary' : 'quiet'}
            onClick={() => setHighlightSnapshot((v) => !v)}
          >
            {highlightSnapshot ? 'Showing retrieved subset' : 'Highlight snapshot'}
          </Button>
        </div>
      </div>

      <div className={s.stageCanvas}>
        <div className={s.memoryLayout}>
          <div className={s.memoryCol}>
            <span className={s.orbitHeading}>Inner Orbit · Personal Core</span>
            {personalNodes.map((node) => (
              <button
                key={node.id}
                type="button"
                className={[
                  s.chunkNode,
                  selected?.id === node.id ? s.chunkNodeSelected : '',
                  isDimmed(node) ? s.chunkNodeDimmed : '',
                ]
                  .join(' ')
                  .trim()}
                onClick={() => setSelected(selected?.id === node.id ? null : node)}
              >
                <div className={s.chunkHead}>
                  <span className={s.chunkName}>{node.name}</span>
                  <span className={s.chunkMeta}>{node.version}</span>
                </div>
                <div className={s.policyRow}>
                  {node.policies.map((p) => (
                    <span key={p} className={s.policyTag}>
                      {p}
                    </span>
                  ))}
                </div>
              </button>
            ))}

            <span className={s.orbitHeading} style={{ marginTop: 8 }}>
              Middle Orbit · Shared GSC Chunks
            </span>
            {pinnedNodes.length > 0 ? (
              pinnedNodes.map((node) => (
                <button
                  key={node.id}
                  type="button"
                  className={[
                    s.chunkNode,
                    selected?.id === node.id ? s.chunkNodeSelected : '',
                    isDimmed(node) ? s.chunkNodeDimmed : '',
                  ]
                    .join(' ')
                    .trim()}
                  onClick={() => setSelected(selected?.id === node.id ? null : node)}
                >
                  <div className={s.chunkHead}>
                    <span className={s.chunkName}>{node.name}</span>
                    <span className={s.chunkMeta}>{node.version}</span>
                  </div>
                  <div className={s.policyRow}>
                    {node.policies.map((p) => (
                      <span
                        key={p}
                        className={[s.policyTag, p === 'Propose' ? s.policyWarn : ''].join(' ').trim()}
                      >
                        {p}
                      </span>
                    ))}
                  </div>
                </button>
              ))
            ) : (
              <div className={[s.chunkNode, s.chunkNodeEmpty].join(' ')}>
                <span className={s.objEmpty}>No shared chunks pinned yet.</span>
              </div>
            )}
          </div>

          <div className={s.memoryCore}>
            <div
              className={[s.snapshotRing, highlightSnapshot ? s.snapshotRingActive : ''].join(' ').trim()}
            >
              <CoworkerAvatar id={coworker.id} size={64} />
            </div>
            <div className={s.hubName}>{coworker.name}</div>
            <div className={s.hubSub}>
              {allNodes.length} bound · {retrievedCount} in snapshot
            </div>
            <p className={s.drawerNote}>
              Binding defines authorized scope — never automatic full-context injection.
            </p>
          </div>

          <div className={s.memoryCol}>
            <span className={s.orbitHeading}>Outer Orbit · Reference & Transactive</span>
            {outerNodes.map((node) => (
              <button
                key={node.id}
                type="button"
                className={[
                  s.chunkNode,
                  selected?.id === node.id ? s.chunkNodeSelected : '',
                  isDimmed(node) ? s.chunkNodeDimmed : '',
                ]
                  .join(' ')
                  .trim()}
                onClick={() => setSelected(selected?.id === node.id ? null : node)}
              >
                <div className={s.chunkHead}>
                  <span className={s.chunkName}>{node.name}</span>
                  <span className={s.chunkMeta}>{node.version}</span>
                </div>
                <div className={s.policyRow}>
                  {node.policies.map((p) => (
                    <span key={p} className={s.policyTag}>
                      {p}
                    </span>
                  ))}
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className={s.isolationWall}>
          <span>
            <strong>User Memory Boundary · Isolated</strong> — {coworker.name} cannot implicitly read
            or overwrite your personal User Memory.
          </span>
          <span className={s.chunkMeta}>GSC Chunk server pending</span>
        </div>

        {selected ? (
          <aside className={[s.inspector, 'glass'].join(' ')} aria-label="Memory chunk inspector">
            <div className={s.inspectorHead}>
              <span className={s.inspectorTitle}>{selected.name}</span>
              <IconButton label="Close inspector" onClick={() => setSelected(null)}>
                <IconClose size={12} />
              </IconButton>
            </div>
            <div className={s.policyRow}>
              <span className={s.policyTag}>{selected.orbit}</span>
              {selected.policies.map((p) => (
                <span key={p} className={s.policyTag}>
                  {p}
                </span>
              ))}
            </div>
            <p className={s.inspectorText}>{selected.detail}</p>
            {selected.route ? (
              <Link to={selected.route} className={s.objChip}>
                Open referenced object ↗
              </Link>
            ) : null}
          </aside>
        ) : null}
      </div>
    </div>
  );
}

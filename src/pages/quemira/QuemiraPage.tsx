import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  isValidGridSection,
  sectionForNode,
  type QuemiraGridSection,
  type QuemiraViewMode,
} from '../../lib/quemira';
import {
  getQuemiraClusters,
  getQuemiraEdges,
  getQuemiraNodes,
  useQuemira,
} from '../../state/quemira';
import { StarfieldView } from './StarfieldView';
import { GridView } from './GridView';

export function QuemiraPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const store = useQuemira();

  const clusters = useMemo(() => getQuemiraClusters(store), [store]);
  const nodes = useMemo(() => getQuemiraNodes(store), [store]);
  const edges = useMemo(() => getQuemiraEdges(), []);

  const view: QuemiraViewMode = searchParams.get('view') === 'grid' ? 'grid' : 'starfield';
  const rawSection = searchParams.get('section');
  const section: QuemiraGridSection = isValidGridSection(rawSection) ? rawSection : 'clusters';
  const clusterParam = searchParams.get('cluster') ?? undefined;
  const nodeParam = searchParams.get('node') ?? undefined;

  const updateParams = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams(searchParams);
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined || v === '') next.delete(k);
      else next.set(k, v);
    }
    setSearchParams(next, { replace: true });
  };

  const switchToGrid = (nodeId?: string) => {
    const target = nodeId ? nodes.find((n) => n.id === nodeId) : undefined;
    updateParams({
      view: 'grid',
      section: target ? sectionForNode(target) : section,
      cluster: undefined,
      node: nodeId,
    });
  };

  const switchToStarfield = (nodeId?: string) => {
    updateParams({
      view: 'starfield',
      node: nodeId ?? nodeParam,
    });
  };

  if (view === 'starfield') {
    return (
      <StarfieldView
        clusters={clusters}
        initialNodes={nodes}
        edges={edges}
        initialFocusId={nodeParam ?? 'mem-launch-date'}
        onSwitchToGrid={switchToGrid}
      />
    );
  }

  return (
    <GridView
      section={section}
      selectedClusterId={clusterParam}
      selectedNodeId={nodeParam}
      onChangeSection={(nextSection) => updateParams({ section: nextSection, cluster: undefined })}
      onOpenCluster={(clId) => updateParams({ cluster: clId })}
      onSelectNode={(nId) => updateParams({ node: nId })}
      onSwitchToStarfield={switchToStarfield}
    />
  );
}

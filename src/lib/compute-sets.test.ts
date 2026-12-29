import { describe, expect, it } from 'vitest';
import {
  buildCustomComputeSet,
  buildForkedComputeSet,
  matchComputeSets,
  type ComputeSet,
} from './compute-sets';

const SAMPLE: ComputeSet[] = [
  {
    ...buildCustomComputeSet('cs-gpu', 'Paper Ablation Pipeline', 'Multi-GPU sweep & metrics archive', 'b-slurm', 100),
    origin: 'official',
    tags: ['training', 'gpu', 'ablation', 'slurm'],
    keywords: ['h100', 'sweep', 'metrics'],
  },
  {
    ...buildCustomComputeSet('cs-lit', 'Literature Synthesis Desk', 'Retrieve, compare, and cite papers', 'b-local', 100),
    origin: 'official',
    tags: ['research', 'literature', 'citations'],
    keywords: ['pdf', 'survey', 'synthesis'],
  },
  {
    ...buildCustomComputeSet('cs-ssh', 'Hybrid SSH Runner', 'Low-cost remote box execution', 'b-ssh', 100),
    origin: 'community',
    tags: ['ssh', 'hybrid', 'cost-aware'],
    keywords: ['remote', 'laptop'],
  },
];

describe('compute-sets pure domain logic', () => {
  it('matches bilingual natural-language needs with clear match reasons', () => {
    const gpuHits = matchComputeSets(SAMPLE, '我想跑多卡消融实验');
    expect(gpuHits[0]?.set.id).toBe('cs-gpu');
    expect(gpuHits[0]?.reason).toContain('GPU training');

    const litHits = matchComputeSets(SAMPLE, 'summarize pdf papers with citations');
    expect(litHits[0]?.set.id).toBe('cs-lit');

    const sshHits = matchComputeSets(SAMPLE, '省钱远程跑任务');
    expect(sshHits[0]?.set.id).toBe('cs-ssh');
  });

  it('forks an official set into an independent custom MyBase copy with lineage', () => {
    const fork = buildForkedComputeSet(SAMPLE[0]!, 'cs-custom-1', 500, 'My Ablation v2');
    expect(fork.origin).toBe('custom');
    expect(fork.name).toBe('My Ablation v2');
    expect(fork.forkedFrom).toEqual({ id: 'cs-gpu', name: 'Paper Ablation Pipeline' });
    // Deep copy: mutating fork nodes does not alter source
    fork.nodes[0]!.label = 'Changed';
    expect(SAMPLE[0]!.nodes[0]!.label).toBe('Inputs');
  });

  it('creates a valid 3-stage custom starter set from scratch', () => {
    const created = buildCustomComputeSet('cs-new', 'Audio Notes ETL', 'Batch transcribe recordings', 'b-local', 200);
    expect(created.nodes.length).toBe(3);
    expect(created.edges.length).toBe(2);
    expect(created.boundBackendIds).toEqual(['b-local']);
  });
});

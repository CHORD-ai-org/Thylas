import { describe, expect, it } from 'vitest';
import { routes, switchWorkspace, workspaceRoom } from './routes';

/* The route builders are the only place a URL is constructed. If one drifts
   from the router table, every link to that surface breaks silently — which is
   exactly the class of bug this test exists to prevent. */
describe('routes', () => {
  it('builds every workspace-scoped path', () => {
    expect(routes.workspace('ws-1')).toBe('/w/ws-1');
    expect(routes.files('ws-1')).toBe('/w/ws-1/files');
    expect(routes.file('ws-1', 'f-1')).toBe('/w/ws-1/files/f-1');
    expect(routes.boards('ws-1')).toBe('/w/ws-1/boards');
    expect(routes.board('ws-1', 'b-1')).toBe('/w/ws-1/boards/b-1');
    expect(routes.processes('ws-1')).toBe('/w/ws-1/processes');
    expect(routes.run('ws-1', 'r-1')).toBe('/w/ws-1/processes/r-1');
  });

  it('builds global paths', () => {
    expect(routes.login()).toBe('/login');
    expect(routes.onboarding()).toBe('/onboarding');
    expect(routes.overview()).toBe('/overview');
    expect(routes.inbox()).toBe('/inbox');
    expect(routes.inboxItem('ib-1')).toBe('/inbox/ib-1');
    expect(routes.recently()).toBe('/recently');
    expect(routes.calendar()).toBe('/calendar');
    expect(routes.notes()).toBe('/notes');
    expect(routes.note('n-1')).toBe('/notes/n-1');
    expect(routes.user()).toBe('/user/identity');
    expect(routes.user('environment')).toBe('/user/environment');
    expect(routes.connect()).toBe('/connect');
    expect(routes.connectDiscover()).toBe('/connect/discover');
    expect(routes.connectCustom()).toBe('/connect/custom');
    expect(routes.connectIntegration('int-1')).toBe('/connect/i/int-1');
    expect(routes.connectApp('app-1')).toBe('/connect/apps/app-1');
    expect(routes.preview()).toBe('/preview');
    expect(routes.previewItem('coworkercot')).toBe('/preview/coworkercot');
    expect(routes.compute()).toBe('/compute');
    expect(routes.computeSet('cs-ablation')).toBe('/compute/sets/cs-ablation');
    expect(routes.computeSetTab('cs-ablation', 'devices')).toBe('/compute/sets/cs-ablation/devices');
  });

  it('names the room behind a path, including object details', () => {
    /* The room root is the workspace's home, not "no room". */
    expect(workspaceRoom('/w/ws-1')).toBe('home');
    expect(workspaceRoom('/w/ws-1/')).toBe('home');
    expect(workspaceRoom('/w/ws-1/files')).toBe('files');
    expect(workspaceRoom('/w/ws-1/files/f-1')).toBe('files');
    expect(workspaceRoom('/w/ws-1/boards/b-1')).toBe('boards');
    expect(workspaceRoom('/w/ws-1/processes/r-1')).toBe('processes');
    expect(workspaceRoom('/notes/n-1')).toBeNull();
    expect(workspaceRoom('/w/ws-1/settings')).toBeNull();
  });

  it('switching workspace keeps the room and never carries an object id', () => {
    expect(switchWorkspace('/w/ws-research/processes', 'ws-onda')).toBe('/w/ws-onda/processes');
    expect(switchWorkspace('/w/ws-research/files/f-1', 'ws-onda')).toBe('/w/ws-onda/files');
    expect(switchWorkspace('/w/ws-research/boards/b-1', 'ws-onda')).toBe('/w/ws-onda/boards');
    expect(switchWorkspace('/w/ws-research', 'ws-onda')).toBe('/w/ws-onda');
  });

  it('entering a workspace from outside lands on its home, not its files', () => {
    /* A place needs a front door; the file browser is a cabinet inside it. */
    expect(switchWorkspace('/notes/n-1', 'ws-onda')).toBe('/w/ws-onda');
    expect(switchWorkspace('/overview', 'ws-onda')).toBe('/w/ws-onda');
    expect(switchWorkspace('/recently', 'ws-onda')).toBe('/w/ws-onda');
  });

  it('never produces a double slash, which is how a route silently stops matching', () => {
    const all = [
      routes.files('ws-1'),
      routes.file('ws-1', 'f-1'),
      routes.board('ws-1', 'b-1'),
      routes.run('ws-1', 'r-1'),
      routes.note('n-1'),
      routes.user('preferences'),
      routes.connectIntegration('int-1'),
      routes.connectApp('app-1'),
      routes.preview(),
      routes.previewItem('coworkercot'),
      routes.inbox(),
      routes.inboxItem('ib-1'),
      routes.calendar(),
      routes.computeSet('cs-ablation'),
      routes.computeSetTab('cs-ablation', 'architecture'),
    ];
    for (const path of all) expect(path).not.toMatch(/\/\//);
  });
});

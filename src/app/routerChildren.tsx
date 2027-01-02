import { Navigate } from 'react-router-dom';
import { routes } from '../lib/routes';
import { landingPath, useUser } from '../state/user';
import { Overview } from '../pages/Overview';
import { InboxPage } from '../pages/inbox/InboxPage';
import { WorkspaceHomePage } from '../pages/WorkspaceHome';
import { ThreadDetailPage } from '../pages/threads/ThreadDetailPage';
import { Recently } from '../pages/Recently';
import { CalendarPage } from '../pages/calendar/CalendarPage';
import { QuemiraPage } from '../pages/quemira/QuemiraPage';
import { FilesPage, FileDetailPage } from '../pages/Files';
import { ProjectsPage } from '../pages/Projects';
import { ProjectDetailPage } from '../pages/ProjectDetail';
import { BoardsPage, BoardDetailPage } from '../pages/Boards';
import { ProcessesPage, RunDetailPage } from '../pages/Processes';
import { NotesPage } from '../pages/Notes';
import { SkillsPage } from '../pages/Skills';
import { SkillDetailPage } from '../pages/skills/SkillDetailPage';
import { ChatPage } from '../pages/chat/ChatPage';
import { ArtifactLibrary } from '../pages/artifacts/ArtifactLibrary';
import { CoworkerDirectory } from '../pages/coworkers/CoworkerDirectory';
import { CoworkerNew } from '../pages/coworkers/CoworkerNew';
import { CoworkerDetail } from '../pages/coworkers/CoworkerDetail';
import { ArtifactNew } from '../pages/artifacts/ArtifactNew';
import { ArtifactDetail } from '../pages/artifacts/ArtifactDetail';
import { UserPage } from '../pages/user/UserPage';
import { ProfileInit } from '../pages/user/ProfileInit';
import { SettingsPage } from '../pages/settings/SettingsPage';
import { ComputeOverview } from '../pages/compute/ComputeOverview';
import { ComputeSetPage } from '../pages/compute/ComputeSetPage';
import { ComputeBackends } from '../pages/compute/ComputeBackends';
import { ComputeAddBackend } from '../pages/compute/ComputeAddBackend';
import { ComputeBackendDetail } from '../pages/compute/ComputeBackendDetail';
import { ComputeRun } from '../pages/compute/ComputeRun';
import { ComputeInstances } from '../pages/compute/ComputeInstances';
import { ComputeInstanceDetail } from '../pages/compute/ComputeInstanceDetail';
import { ComputeActivity } from '../pages/compute/ComputeActivity';
import { ComputeWorkloadDetail } from '../pages/compute/ComputeWorkloadDetail';
import { ComputeMarketplace, ComputeListingDetail } from '../pages/compute/ComputeMarketplace';
import {
  ConnectConnected,
  ConnectCustom,
  ConnectDiscover,
  ConnectAppDetail,
  ConnectIntegrationDetail,
} from '../pages/connect/ConnectPages';
import { NotFound } from '../pages/NotFound';

/** The index route goes where the person asked to land. One read per visit:
    the redirect is a navigation, not a subscription. */
function LandingRedirect() {
  const user = useUser();
  return <Navigate to={landingPath(user)} replace />;
}

export const routerChildren = [
  { index: true, element: <LandingRedirect /> },
  { path: 'overview', element: <Overview /> },
  { path: 'inbox', element: <InboxPage /> },
  { path: 'inbox/:itemId', element: <InboxPage /> },
  { path: 'recently', element: <Recently /> },
  { path: 'calendar', element: <CalendarPage /> },
  { path: 'quemira', element: <QuemiraPage /> },
  { path: 'w/:wsId', element: <WorkspaceHomePage /> },
  { path: 'w/:wsId/t/:threadId', element: <ThreadDetailPage /> },
  { path: 'w/:wsId/projects', element: <ProjectsPage /> },
  { path: 'w/:wsId/p/:projectId', element: <ProjectDetailPage /> },
  { path: 'w/:wsId/files', element: <FilesPage /> },
  { path: 'w/:wsId/files/:fileId', element: <FileDetailPage /> },
  { path: 'w/:wsId/boards', element: <BoardsPage /> },
  { path: 'w/:wsId/boards/:boardId', element: <BoardDetailPage /> },
  { path: 'w/:wsId/processes', element: <ProcessesPage /> },
  { path: 'w/:wsId/processes/:runId', element: <RunDetailPage /> },
  { path: 'notes', element: <NotesPage /> },
  { path: 'notes/:noteId', element: <NotesPage /> },
  { path: 'chat', element: <ChatPage /> },
  { path: 'chat/:conversationId', element: <ChatPage /> },
  { path: 'coworkers', element: <CoworkerDirectory /> },
  { path: 'coworkers/new', element: <CoworkerNew /> },
  { path: 'coworkers/:coworkerId', element: <CoworkerDetail /> },
  { path: 'coworkers/:coworkerId/:lens', element: <CoworkerDetail /> },
  { path: 'skills', element: <SkillsPage /> },
  { path: 'skills/:skillId', element: <SkillDetailPage /> },
  { path: 'skills/:skillId/:tab', element: <SkillDetailPage /> },
  { path: 'artifacts', element: <ArtifactLibrary /> },
  { path: 'artifacts/new', element: <ArtifactNew /> },
  { path: 'artifacts/:artifactId', element: <ArtifactDetail /> },
  /* `backends/new` before the dynamic detail route: React Router prefers a
     static segment, but the order says what was meant. */
  { path: 'compute', element: <ComputeOverview /> },
  { path: 'compute/sets/:setId', element: <ComputeSetPage /> },
  { path: 'compute/sets/:setId/:tab', element: <ComputeSetPage /> },
  { path: 'compute/backends', element: <ComputeBackends /> },
  { path: 'compute/backends/new', element: <ComputeAddBackend /> },
  { path: 'compute/backends/:backendId', element: <ComputeBackendDetail /> },
  { path: 'compute/run', element: <ComputeRun /> },
  { path: 'compute/instances', element: <ComputeInstances /> },
  { path: 'compute/instances/:instanceId', element: <ComputeInstanceDetail /> },
  { path: 'compute/activity', element: <ComputeActivity /> },
  { path: 'compute/activity/:workloadId', element: <ComputeWorkloadDetail /> },
  { path: 'compute/marketplace', element: <ComputeMarketplace /> },
  { path: 'compute/marketplace/:listingId', element: <ComputeListingDetail /> },
  { path: 'account', element: <Navigate to={routes.user()} replace /> },
  { path: 'account/:section', element: <Navigate to={routes.user()} replace /> },
  { path: 'user', element: <Navigate to={routes.user()} replace /> },
  { path: 'user/profile', element: <ProfileInit /> },
  { path: 'user/:section', element: <UserPage /> },
  { path: 'settings', element: <Navigate to={routes.settings()} replace /> },
  { path: 'settings/:section', element: <SettingsPage /> },
  { path: 'connect', element: <ConnectConnected /> },
  { path: 'connect/discover', element: <ConnectDiscover /> },
  { path: 'connect/custom', element: <ConnectCustom /> },
  { path: 'connect/apps/:appId', element: <ConnectAppDetail /> },
  { path: 'connect/i/:integrationId', element: <ConnectIntegrationDetail /> },
  { path: '*', element: <NotFound /> },
];

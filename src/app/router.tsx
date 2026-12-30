import { createBrowserRouter } from 'react-router-dom';
import { AppShell } from '../shell/AppShell';
import { LoginPage } from '../pages/auth/LoginPage';
import { OnboardingPage } from '../pages/onboarding/OnboardingPage';
import { PreviewLayout } from '../pages/preview/PreviewLayout';
import { PreviewIndex } from '../pages/preview/PreviewIndex';
import { CoworkerCotPreview } from '../pages/preview/coworkercot/CoworkerCotPreview';
import { MoveUpPreview } from '../pages/preview/moveup/MoveUpPreview';
import { ArtifactCreationPreview } from '../pages/preview/artifacts/ArtifactCreationPreview';
import { InboxPreview } from '../pages/preview/inbox/InboxPreview';
import { RouteError } from './RouteError';
import { routerChildren } from './routerChildren';

export const router = createBrowserRouter([
  /* Sign in is the only page outside the shell: no rail, no dock, its own
     two-column surface (docs/development/auth/LOGIN-PLAN.md). */
  {
    path: '/login',
    element: <LoginPage />,
    errorElement: <RouteError />,
  },
  /* First run is a composed sequence, not a page in the shell: the rail would
     compete with the progress column and imply the environment already exists. */
  {
    path: '/onboarding',
    element: <OnboardingPage />,
    errorElement: <RouteError />,
  },
  /* Standalone visual prototype workbench: no rail, no dock, isolated theme. */
  {
    path: '/preview',
    element: <PreviewLayout />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <PreviewIndex /> },
      { path: 'inbox', element: <InboxPreview /> },
      { path: 'coworkercot', element: <CoworkerCotPreview /> },
      { path: 'moveup', element: <MoveUpPreview /> },
      { path: 'artifacts', element: <ArtifactCreationPreview /> },
    ],
  },
  {
    path: '/',
    element: <AppShell />,
    errorElement: <RouteError />,
    children: routerChildren,
  },
]);

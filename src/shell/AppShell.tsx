import { Outlet, useLocation } from 'react-router-dom';
import { useApp } from '../state/app';
import { useChat } from '../state/chat';
import { Rail } from './Rail';
import { CommandPalette } from './CommandPalette';
import { ScrollRestoration } from './ScrollRestoration';
import { ChatDock } from '../pages/chat/ChatDock';
import { ToastStack } from '../components/ToastStack';
import s from './shell.module.css';

function routeStageKey(pathname: string): string {
  /* Split-pane Inbox owns item switching internally: keying by full pathname
     tore down the left queue and replayed `routeIn` on every message click. */
  if (pathname === '/inbox' || pathname.startsWith('/inbox/')) return 'inbox';
  if (pathname === '/quemira' || pathname.startsWith('/quemira/')) return 'quemira';
  const skillMatch = /^\/skills\/([^/]+)/.exec(pathname);
  if (skillMatch) return `skill:${skillMatch[1]}`;
  const threadMatch = /^\/w\/([^/]+)\/t\/[^/]+$/.exec(pathname);
  if (threadMatch) return `thread:${threadMatch[1]}`;
  return pathname;
}

export function AppShell() {
  const { railCollapsed, paletteOpen } = useApp();
  const { dock } = useChat();
  const location = useLocation();

  return (
    <div
      className={s.app}
      data-rail={railCollapsed ? 'collapsed' : 'open'}
      data-palette={paletteOpen || undefined}
      data-dock={dock.open || undefined}
    >
      <ScrollRestoration />
      <Rail />
      <div className={s.work}>
        <div className={s.dockRow}>
          <div className={s.dockMain}>
            {/* Keyed on the stage: entering a surface replays the enter
                transition, while switching items inside Inbox stays mounted. */}
            <div className={s.routeStage} key={routeStageKey(location.pathname)} data-route-stage>
              <Outlet />
            </div>
          </div>
          <ChatDock />
        </div>
      </div>
      <CommandPalette />
      <ToastStack />
    </div>
  );
}

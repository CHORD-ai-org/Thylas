import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { IconPlus } from '../../components/icons';
import type { CatalogApp, ConnectShelfMeta, Integration } from '../../data/connect';
import type { LiveIntegration } from '../../lib/integrations';
import { routes } from '../../lib/routes';
import { disconnectIntegration } from '../../state/connect';
import { disconnectLiveIntegration } from '../../state/integrations';
import { pushToast } from '../../state/toast';
import { AppBrandIcon } from './AppBrandIcon';
import s from './connect.module.css';

function IconDotsVertical({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" aria-hidden>
      <circle cx="8" cy="3.5" r="1.15" />
      <circle cx="8" cy="8" r="1.15" />
      <circle cx="8" cy="12.5" r="1.15" />
    </svg>
  );
}

type ConnectedRecord =
  | { kind: 'live'; live: LiveIntegration }
  | { kind: 'sample'; sample: Integration };

type ActiveMenu = {
  app: CatalogApp;
  conn: ConnectedRecord;
  top: number;
  left: number;
};

/**
 * Editorial, borderless 2-column shelf gallery matching the pure dark aesthetic:
 * - Zero card frames or divider lines; floating 40px full-color vector icons
 * - Single quiet glyph on the right: `+` (connect) or `⋮` (connected menu)
 * - `+ See N more` collapse per shelf
 */
export function ConnectShelfGrid({
  shelves,
  liveItems,
  sampleItems,
  forceExpand = false,
}: {
  shelves: Array<{ shelf: ConnectShelfMeta; apps: CatalogApp[] }>;
  liveItems: LiveIntegration[];
  sampleItems: Integration[];
  forceExpand?: boolean;
}) {
  const navigate = useNavigate();
  const [expandedShelves, setExpandedShelves] = useState<Set<string>>(() => new Set());
  const [menu, setMenu] = useState<ActiveMenu | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const connectionFor = (appId: string): ConnectedRecord | null => {
    const live = liveItems.find((i) => i.appId === appId);
    if (live) return { kind: 'live', live };
    const sample = sampleItems.find((i) => i.appId === appId);
    if (sample) return { kind: 'sample', sample };
    return null;
  };

  useEffect(() => {
    if (!menu) return undefined;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current?.contains(e.target as Node)) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-shelf-menu-btn]')) return;
      setMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenu(null);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menu]);

  const openMenu = (app: CatalogApp, conn: ConnectedRecord, btn: HTMLButtonElement) => {
    if (menu?.app.id === app.id) {
      setMenu(null);
      return;
    }
    const rect = btn.getBoundingClientRect();
    const menuWidth = 196;
    const left = Math.max(12, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 12));
    const top = Math.min(rect.bottom + 6, window.innerHeight - 160);
    setMenu({ app, conn, top, left });
  };

  const handleDisconnect = async (target: ActiveMenu) => {
    setMenu(null);
    if (target.conn.kind === 'live') {
      const res = await disconnectLiveIntegration(target.conn.live.id);
      if (res.ok) {
        pushToast({ message: `Disconnected ${target.app.name}`, tone: 'plain' });
      } else {
        pushToast({ message: res.message, tone: 'error' });
      }
      return;
    }
    disconnectIntegration(target.conn.sample.id);
    pushToast({ message: `Disconnected ${target.app.name}`, tone: 'plain' });
  };

  const toggleShelf = (id: string) => {
    setExpandedShelves((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className={s.shelves}>
      {shelves.map(({ shelf, apps }) => {
        const isExpanded = forceExpand || expandedShelves.has(shelf.id);
        const visibleApps = isExpanded ? apps : apps.slice(0, shelf.defaultLimit);
        const hiddenCount = Math.max(0, apps.length - shelf.defaultLimit);

        return (
          <section key={shelf.id} className={s.shelf} aria-labelledby={`shelf-${shelf.id}`}>
            <header className={s.shelfHead}>
              <h2 className={s.shelfTitle} id={`shelf-${shelf.id}`}>
                {shelf.title}
              </h2>
              <p className={s.shelfSub}>{shelf.subtitle}</p>
            </header>

            <ul className={s.shelfGrid}>
              {visibleApps.map((app) => {
                const conn = connectionFor(app.id);
                const isLive = conn?.kind === 'live';
                const liveTone =
                  isLive && conn.live.status === 'connected'
                    ? 'ok'
                    : isLive
                      ? 'warn'
                      : null;
                const detailPath = conn
                  ? routes.connectIntegration(
                      conn.kind === 'live' ? conn.live.id : conn.sample.id,
                    )
                  : app.tier === 'available'
                    ? routes.connectApp(app.id)
                    : null;

                return (
                  <li key={app.id} className={s.shelfItem} data-app-row={app.id} data-tier={app.tier}>
                    <div
                      role={detailPath ? 'button' : undefined}
                      tabIndex={detailPath ? 0 : undefined}
                      className={[s.shelfTile, detailPath ? s.shelfTileClickable : s.shelfTileMuted]
                        .filter(Boolean)
                        .join(' ')}
                      onClick={() => detailPath && navigate(detailPath)}
                      onKeyDown={(e) => {
                        if (detailPath && (e.key === 'Enter' || e.key === ' ')) {
                          e.preventDefault();
                          navigate(detailPath);
                        }
                      }}
                    >
                      <span className={s.tileIcon}>
                        <AppBrandIcon appId={app.id} size={40} />
                      </span>

                      <span className={s.tileText}>
                        <span className={s.tileNameRow}>
                          <span className={s.tileName}>{app.name}</span>
                          {liveTone ? (
                            <span
                              className={[
                                s.liveDot,
                                liveTone === 'warn' ? s.liveDotWarn : '',
                              ]
                                .filter(Boolean)
                                .join(' ')}
                              title={
                                liveTone === 'ok'
                                  ? 'Live OAuth connected'
                                  : `Live OAuth ${conn?.kind === 'live' ? conn.live.status : ''}`
                              }
                            />
                          ) : null}
                        </span>
                        <span className={s.tileBlurb}>{app.blurb}</span>
                      </span>

                      <span
                        className={s.tileAction}
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') e.stopPropagation();
                        }}
                      >
                        {conn ? (
                          <button
                            type="button"
                            className={[
                              s.glyphBtn,
                              menu?.app.id === app.id ? s.glyphBtnActive : '',
                            ]
                              .filter(Boolean)
                              .join(' ')}
                            aria-label={`Manage ${app.name}`}
                            aria-haspopup="menu"
                            aria-expanded={menu?.app.id === app.id}
                            data-shelf-menu-btn={app.id}
                            onClick={(e) => openMenu(app, conn, e.currentTarget)}
                          >
                            <IconDotsVertical size={16} />
                          </button>
                        ) : app.tier === 'available' ? (
                          <button
                            type="button"
                            className={s.glyphBtn}
                            aria-label={`Connect ${app.name}`}
                            data-app-open={app.id}
                            onClick={() => navigate(routes.connectApp(app.id))}
                          >
                            <IconPlus size={16} />
                          </button>
                        ) : (
                          <span className={s.tileStatusLabel}>
                            {app.tier === 'coming-soon' ? 'Soon' : '—'}
                          </span>
                        )}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>

            {!forceExpand && hiddenCount > 0 ? (
              <button
                type="button"
                className={s.seeMoreBtn}
                onClick={() => toggleShelf(shelf.id)}
              >
                {isExpanded ? 'Show less' : `+ See ${hiddenCount} more`}
              </button>
            ) : null}
          </section>
        );
      })}

      {menu
        ? createPortal(
            <div
              ref={menuRef}
              className={[s.tileMenu, 'glass'].join(' ')}
              role="menu"
              aria-label={`${menu.app.name} options`}
              style={{ top: menu.top, left: menu.left }}
            >
              <button
                type="button"
                role="menuitem"
                className={s.tileMenuRow}
                onClick={() => {
                  const targetPath = routes.connectIntegration(
                    menu.conn.kind === 'live' ? menu.conn.live.id : menu.conn.sample.id,
                  );
                  setMenu(null);
                  navigate(targetPath);
                }}
              >
                {menu.conn.kind === 'live' ? 'Inspect live connection' : 'Inspect details'}
              </button>

              <button
                type="button"
                role="menuitem"
                className={s.tileMenuRow}
                onClick={() => {
                  const appPath = routes.connectApp(menu.app.id);
                  setMenu(null);
                  navigate(appPath);
                }}
              >
                View scopes &amp; setup
              </button>

              <div className={s.tileMenuSep} />

              <button
                type="button"
                role="menuitem"
                className={[s.tileMenuRow, s.tileMenuDanger].join(' ')}
                onClick={() => void handleDisconnect(menu)}
              >
                Disconnect
              </button>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

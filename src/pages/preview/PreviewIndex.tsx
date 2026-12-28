import { Link } from 'react-router-dom';
import { routes } from '../../lib/routes';
import { PREVIEW_ENTRIES } from './registry';
import s from './preview.module.css';

export function PreviewIndex() {
  return (
    <div className={s.indexWrap}>
      <header className={s.indexHead}>
        <span className={s.eyebrow}>UI Prototype Sandbox</span>
        <h1 className={s.indexTitle}>Component Previews</h1>
        <p className={s.indexHint}>
          Isolated visual prototypes for testing layout rhythm, density, motion, and theme contrast
          before promoting components into the main app shell.
        </p>
      </header>

      <ul className={s.entryList}>
        {PREVIEW_ENTRIES.map((entry) => (
          <li key={entry.slug}>
            <Link to={routes.previewItem(entry.slug)} className={s.entryRow}>
              <div className={s.entryMain}>
                <div className={s.entryTitleLine}>
                  <span className={s.entryTitle}>{entry.title}</span>
                  <span className={s.entrySlug}>/preview/{entry.slug}</span>
                </div>
                <p className={s.entrySub}>{entry.subtitle}</p>
                <div className={s.entryTags}>
                  {entry.tags.map((tag) => (
                    <span key={tag} className={s.entryTag}>
                      #{tag}
                    </span>
                  ))}
                </div>
              </div>
              <div className={s.entryMeta}>
                <span className={s.entryStatus}>{entry.status}</span>
                <span>{entry.updated}</span>
              </div>
            </Link>
          </li>
        ))}
      </ul>

      <p className={s.indexFootnote}>
        Register new prototypes in <code>src/pages/preview/registry.ts</code> and mount their route
        under <code>/preview</code> in <code>src/app/router.tsx</code>.
      </p>
    </div>
  );
}

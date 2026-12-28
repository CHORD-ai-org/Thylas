import { createContext, useContext, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { routes } from '../../lib/routes';
import { PREVIEW_ENTRIES } from './registry';
import s from './preview.module.css';

export type PreviewTheme = 'dark' | 'warm' | 'light';

type PreviewCtx = {
  theme: PreviewTheme;
  setTheme: (next: PreviewTheme) => void;
};

const PreviewContext = createContext<PreviewCtx>({
  theme: 'dark',
  setTheme: () => {},
});

export function usePreviewTheme() {
  return useContext(PreviewContext);
}

const THEMES: PreviewTheme[] = ['dark', 'warm', 'light'];

export function PreviewLayout() {
  /* Dark-first by default to match the visual prototype reference;
     scoped locally so global user theme preferences stay untouched. */
  const [theme, setTheme] = useState<PreviewTheme>('dark');
  const location = useLocation();
  const slug = location.pathname.replace(/^\/preview\/?/, '').split('/')[0] || '';
  const entry = PREVIEW_ENTRIES.find((item) => item.slug === slug);

  return (
    <PreviewContext.Provider value={{ theme, setTheme }}>
      <div className={s.shell} data-preview-theme={theme}>
        <header className={s.topbar}>
          <nav className={s.breadcrumb} aria-label="Preview navigation">
            <Link to={routes.overview()} className={s.backLink}>
              ← App
            </Link>
            <span className={s.sep}>/</span>
            <Link to={routes.preview()} className={entry ? s.crumbLink : s.crumbActive}>
              Preview
            </Link>
            {entry ? (
              <>
                <span className={s.sep}>/</span>
                <span className={s.crumbActive}>{entry.slug}</span>
              </>
            ) : null}
          </nav>

          <div className={s.themeSwitch} role="radiogroup" aria-label="Preview theme">
            {THEMES.map((mode) => (
              <button
                key={mode}
                type="button"
                role="radio"
                aria-checked={theme === mode}
                className={[s.themeBtn, theme === mode ? s.themeBtnActive : ''].filter(Boolean).join(' ')}
                onClick={() => setTheme(mode)}
              >
                {mode}
              </button>
            ))}
          </div>
        </header>

        <main className={s.content}>
          <Outlet />
        </main>
      </div>
    </PreviewContext.Provider>
  );
}

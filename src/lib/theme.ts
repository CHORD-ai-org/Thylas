/** Applies a palette to the document. One place owns the attribute and the
    browser chrome colour, so the store, the command palette and the inline
    pre-paint script can never disagree about what is painted. */
import type { Theme } from '../state/user';

const GROUND: Record<Theme, string> = {
  warm: '#F1EBDD',
  dark: '#08080A',
  light: '#FBFBFA',
};

export const THEME_LABEL: Record<Theme, string> = {
  warm: 'Warm paper',
  dark: 'Black',
  light: 'White',
};

export function applyTheme(theme: Theme | undefined): void {
  /* No stored choice means the default theme, not "warm": the two must agree
     or a first visit paints one palette and hydrates into another. */
  const value: Theme = theme === 'warm' || theme === 'light' ? theme : 'dark';
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.theme = value;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', GROUND[value]);
}

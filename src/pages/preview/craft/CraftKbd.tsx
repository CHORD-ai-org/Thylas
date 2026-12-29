import s from './craft.module.css';

export function CraftKbd({ children }: { children: string }) {
  return <kbd className={s.kbd}>{children}</kbd>;
}

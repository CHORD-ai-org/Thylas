import { useMemo, useState, type ReactNode } from 'react';
import { CraftKbd } from './CraftKbd';
import s from './craft.module.css';

export type CascadeOption = {
  id: string;
  label: string;
  meta?: string;
  metaTone?: 'muted' | 'warn' | 'error';
  description?: string;
  selectable: boolean;
  checked?: boolean;
};

export type CascadeGroup = {
  id: string;
  icon: ReactNode;
  label: string;
  options: CascadeOption[];
};

export function CascadingMenu({
  groups,
  searchPlaceholder,
  shortcutKey = 'F',
  selectedIds,
  onToggleOption,
  emptyLabel = 'No matching objects',
}: {
  groups: CascadeGroup[];
  searchPlaceholder: string;
  shortcutKey?: string;
  selectedIds: ReadonlySet<string>;
  onToggleOption: (optionId: string) => void;
  emptyLabel?: string;
}) {
  const [query, setQuery] = useState('');
  const [activeGroupId, setActiveGroupId] = useState<string>(groups[0]?.id ?? '');

  const normalized = query.trim().toLowerCase();

  const visibleGroups = useMemo(() => {
    if (!normalized) return groups;
    return groups
      .map((g) => {
        const groupMatch = g.label.toLowerCase().includes(normalized);
        const options = groupMatch
          ? g.options
          : g.options.filter(
              (o) =>
                o.label.toLowerCase().includes(normalized) ||
                o.description?.toLowerCase().includes(normalized),
            );
        return { ...g, options };
      })
      .filter((g) => g.options.length > 0);
  }, [groups, normalized]);

  const activeIndex = Math.max(
    0,
    visibleGroups.findIndex((g) => g.id === activeGroupId),
  );
  const activeGroup = visibleGroups[activeIndex] ?? visibleGroups[0];
  /* Align cascading submenu vertically with the active row, matching Linear. */
  const submenuTopOffset = Math.max(0, 44 + activeIndex * 35 - 12);

  return (
    <div className={s.cascadeWrap}>
      <div className={s.menuPanel} role="menu" aria-label={searchPlaceholder}>
        <div className={s.menuSearch}>
          <input
            type="text"
            className={s.menuSearchInput}
            placeholder={searchPlaceholder}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={searchPlaceholder}
          />
          <CraftKbd>{shortcutKey}</CraftKbd>
        </div>

        <div className={s.menuList}>
          {visibleGroups.length === 0 ? (
            <div className={s.submenuEmpty}>{emptyLabel}</div>
          ) : (
            visibleGroups.map((group) => {
              const isActive = group.id === activeGroup?.id;
              return (
                <button
                  key={group.id}
                  type="button"
                  role="menuitem"
                  aria-expanded={isActive}
                  className={[s.menuRow, isActive ? s.menuRowActive : ''].filter(Boolean).join(' ')}
                  onMouseEnter={() => setActiveGroupId(group.id)}
                  onFocus={() => setActiveGroupId(group.id)}
                  onClick={() => setActiveGroupId(group.id)}
                >
                  <span className={s.menuRowIcon} aria-hidden>
                    {group.icon}
                  </span>
                  <span className={s.menuRowLabel}>{group.label}</span>
                  <span className={s.menuRowCount}>{group.options.length}</span>
                  <span className={s.menuCaret} aria-hidden />
                </button>
              );
            })
          )}
        </div>
      </div>

      {activeGroup ? (
        <div
          className={s.submenuPanel}
          style={{ marginTop: `${submenuTopOffset}px` }}
          role="menu"
          aria-label={activeGroup.label}
        >
          {activeGroup.options.length === 0 ? (
            <div className={s.submenuEmpty}>{emptyLabel}</div>
          ) : (
            activeGroup.options.map((opt) => {
              const checked = opt.selectable && selectedIds.has(opt.id);
              const metaCls =
                opt.metaTone === 'error'
                  ? s.submenuMetaError
                  : opt.metaTone === 'warn'
                    ? s.submenuMetaWarn
                    : '';

              return (
                <button
                  key={opt.id}
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={checked}
                  disabled={!opt.selectable}
                  className={[s.submenuRow, !opt.selectable ? s.submenuRowDisabled : '']
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => opt.selectable && onToggleOption(opt.id)}
                >
                  <span
                    className={[s.checkbox, checked ? s.checkboxChecked : '']
                      .filter(Boolean)
                      .join(' ')}
                    aria-hidden
                  >
                    {checked ? (
                      <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                        <path
                          d="M2.2 5.2 4.1 7.1 7.8 3.2"
                          stroke="currentColor"
                          strokeWidth="1.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    ) : null}
                  </span>
                  <span className={s.submenuBody}>
                    <span className={s.submenuTitleRow}>
                      <span className={s.submenuTitle}>{opt.label}</span>
                      {opt.meta ? (
                        <span className={[s.submenuMeta, metaCls].filter(Boolean).join(' ')}>
                          {opt.meta}
                        </span>
                      ) : null}
                    </span>
                    {opt.description ? <span className={s.submenuDesc}>{opt.description}</span> : null}
                  </span>
                </button>
              );
            })
          )}
        </div>
      ) : null}
    </div>
  );
}

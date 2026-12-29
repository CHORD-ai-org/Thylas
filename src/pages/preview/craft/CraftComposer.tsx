import type { ReactNode } from 'react';
import { IconArrow, IconPlus } from '../../../components/icons';
import { CraftKbd } from './CraftKbd';
import s from './craft.module.css';

export type ModePillOption = {
  id: string;
  label: string;
  icon: ReactNode;
};

export type ComposerChipOption = {
  id: string;
  icon: ReactNode;
  label: string;
  active?: boolean;
  onClick?: () => void;
};

export function CraftComposer({
  modes,
  activeMode,
  onSelectMode,
  prompt,
  placeholder,
  chips,
  shortcutHint,
  onPlus,
  onSubmit,
}: {
  modes: ModePillOption[];
  activeMode: string;
  onSelectMode: (id: string) => void;
  prompt?: string;
  placeholder: string;
  chips: ComposerChipOption[];
  shortcutHint?: string;
  onPlus?: () => void;
  onSubmit?: () => void;
}) {
  return (
    <div className={s.composerWrap}>
      <div className={s.pillBar} role="tablist" aria-label="Work form level">
        {modes.map((mode) => {
          const active = mode.id === activeMode;
          return (
            <button
              key={mode.id}
              type="button"
              role="tab"
              aria-selected={active}
              className={[s.modePill, active ? s.modePillActive : ''].filter(Boolean).join(' ')}
              onClick={() => onSelectMode(mode.id)}
            >
              <span className={s.modePillIcon} aria-hidden>
                {mode.icon}
              </span>
              <span>{mode.label}</span>
            </button>
          );
        })}
      </div>

      <div className={s.composerBox}>
        <div className={s.composerBody}>
          {prompt ? prompt : <span className={s.composerPlaceholder}>{placeholder}</span>}
        </div>

        <div className={s.composerFoot}>
          <div className={s.composerMetaGroup}>
            {chips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                className={[s.composerChip, chip.active ? s.composerChipActive : '']
                  .filter(Boolean)
                  .join(' ')}
                onClick={chip.onClick}
              >
                <span aria-hidden>{chip.icon}</span>
                <span>{chip.label}</span>
                <span className={s.composerChipCaret} aria-hidden>
                  ▾
                </span>
              </button>
            ))}
          </div>

          <div className={s.composerActions}>
            {shortcutHint ? <CraftKbd>{shortcutHint}</CraftKbd> : null}
            <button
              type="button"
              className={s.composerIconBtn}
              aria-label="Attach component or context"
              onClick={onPlus}
            >
              <IconPlus size={15} />
            </button>
            <button
              type="button"
              className={s.composerSendBtn}
              aria-label="Apply level or submit"
              onClick={onSubmit}
            >
              <span style={{ display: 'inline-flex', transform: 'rotate(-90deg)' }}>
                <IconArrow size={14} />
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

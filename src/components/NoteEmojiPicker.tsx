import { useState } from 'react';
import s from './note-emoji-picker.module.css';

const EMOJI_GROUPS: ReadonlyArray<{ label: string; items: readonly string[] }> = [
  {
    label: 'Research & Science',
    items: ['🔬', '🧪', '📐', '📊', '📈', '🧠', '🔭', '⚛️', '🧬', '🛰️', '🧮', '📏', '🗂️', '🧭', '📚', '🎓'],
  },
  {
    label: 'Writing & Ideas',
    items: ['📝', '✨', '💡', '🎯', '📌', '🔖', '🗒️', '📖', '✍️', '🧩', '🪶', '🗞️', '🗺️', '🏷️', '💭', '🎨'],
  },
  {
    label: 'Systems & Status',
    items: ['⚡', '🚀', '🔥', '✅', '⏳', '🚧', '🛠️', '⚙️', '🖥️', '🌐', '🔐', '📦', '🌿', '🌙', '⭐', '💎'],
  },
];

const ALL_EMOJIS = EMOJI_GROUPS.flatMap((g) => g.items);

export type NoteEmojiPickerProps = {
  value?: string;
  align?: 'left' | 'right';
  onSelect: (emoji: string) => void;
  onClear: () => void;
  onClose: () => void;
};

/**
 * Pure Notion-style emoji icon picker popover (dark obsidian matte surface,
 * zero external network fetches).
 */
export function NoteEmojiPicker({
  value,
  align = 'left',
  onSelect,
  onClear,
  onClose,
}: NoteEmojiPickerProps) {
  const [custom, setCustom] = useState('');

  const handleRandom = () => {
    const pick = ALL_EMOJIS[Math.floor(Math.random() * ALL_EMOJIS.length)] ?? '📝';
    onSelect(pick);
    onClose();
  };

  const applyCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = custom.trim();
    if (!trimmed) return;
    onSelect(trimmed);
    onClose();
  };

  return (
    <>
      <div className={s.scrim} aria-hidden onClick={onClose} />
      <div
        className={[s.popover, align === 'right' ? s.popoverRight : ''].join(' ').trim()}
        role="dialog"
        aria-label="Choose note emoji"
        data-emoji-picker
      >
        <div className={s.head}>
          <span className={s.title}>Note icon</span>
          <div className={s.headActions}>
            <button type="button" className={s.ghostBtn} onClick={handleRandom}>
              Random
            </button>
            {value ? (
              <button
                type="button"
                className={[s.ghostBtn, s.removeBtn].join(' ')}
                onClick={() => {
                  onClear();
                  onClose();
                }}
              >
                Remove
              </button>
            ) : null}
          </div>
        </div>

        <form className={s.customRow} onSubmit={applyCustom}>
          <input
            type="text"
            className={s.customInput}
            placeholder="Type or paste any emoji…"
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            aria-label="Custom emoji"
            data-emoji-custom-input
          />
          <button type="submit" className={s.ghostBtn} disabled={!custom.trim()}>
            Use
          </button>
        </form>

        <div className={s.groups}>
          {EMOJI_GROUPS.map((group) => (
            <div key={group.label} className={s.group}>
              <span className={s.groupLabel}>{group.label}</span>
              <div className={s.grid}>
                {group.items.map((em) => (
                  <button
                    key={em}
                    type="button"
                    className={[s.emojiBtn, value === em ? s.emojiBtnActive : ''].join(' ').trim()}
                    onClick={() => {
                      onSelect(em);
                      onClose();
                    }}
                    aria-label={`Set emoji ${em}`}
                    data-emoji-option={em}
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

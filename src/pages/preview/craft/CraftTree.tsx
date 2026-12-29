import type { ReactNode } from 'react';
import { StatusGlyph, type GlyphState } from './StatusGlyph';
import s from './craft.module.css';

export type CraftTreeNode = {
  id: string;
  index?: string;
  label: string;
  status: GlyphState;
  hasPatch?: boolean;
};

export function CraftTree({
  eyebrow,
  parentIcon,
  parentLabel,
  parentMeta,
  nodes,
  selectedId,
  onSelect,
}: {
  eyebrow?: string;
  parentIcon: ReactNode;
  parentLabel: string;
  parentMeta?: string;
  nodes: CraftTreeNode[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
}) {
  return (
    <div className={s.treeRoot}>
      {eyebrow ? <div className={s.treeEyebrow}>{eyebrow}</div> : null}

      <div className={s.treeParent}>
        <span className={s.treeParentIcon} aria-hidden>
          {parentIcon}
        </span>
        <span>{parentLabel}</span>
        {parentMeta ? <span className={s.treeParentMeta}>{parentMeta}</span> : null}
      </div>

      <ul className={s.treeChildren}>
        {nodes.map((node, idx) => {
          const isLast = idx === nodes.length - 1;
          const active = node.id === selectedId;
          return (
            <li
              key={node.id}
              className={[s.treeChildRow, isLast ? s.treeChildLast : ''].filter(Boolean).join(' ')}
            >
              <button
                type="button"
                className={[s.treeChildBtn, active ? s.treeChildActive : '']
                  .filter(Boolean)
                  .join(' ')}
                aria-current={active ? 'true' : undefined}
                onClick={() => onSelect?.(node.id)}
              >
                {node.index ? <span className={s.treeChildIndex}>{node.index}</span> : null}
                <span className={s.treeChildLabel}>{node.label}</span>
                <span className={s.treeChildRight}>
                  {node.hasPatch ? <span className={s.treePatchDot} aria-label="Patch proposed" /> : null}
                  <StatusGlyph state={node.status} size={13} />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

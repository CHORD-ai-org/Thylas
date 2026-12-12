import type { ReactElement } from 'react';
import type { FileKind } from '../lib/types';
import s from './artifact-cover.module.css';

export type CoverKind = FileKind | 'board' | 'run' | 'note' | 'conversation';

type Hue = 'blue' | 'green' | 'clay' | 'violet' | 'teal' | 'amber';

const HUE_OF: Record<CoverKind, Hue> = {
  pdf: 'clay',
  csv: 'teal',
  parquet: 'teal',
  md: 'blue',
  txt: 'blue',
  json: 'amber',
  png: 'violet',
  board: 'green',
  run: 'amber',
  note: 'blue',
  conversation: 'violet',
};

/**
 * A material-true preview of what a file, board or run actually is, drawn in
 * CSS instead of shipped as a bitmap.
 *
 * clawsgo benchmark B-05. The reference's strongest single idea is that every
 * card contains the artifact itself, rendered at its own material and cropped
 * by the card edge. Before this, a 190×190 file card held one 9px word — the
 * most expensive empty space in the product.
 *
 * Paper stays paper in every theme: a PDF on a black workspace is a white
 * sheet, which is exactly why the reference's PDF cards read as objects.
 *
 * Every element is a `span`: a cover usually lives inside a card button, and a
 * div inside a button is invalid HTML even though React will render it.
 *
 *   <ArtifactCover kind="csv" size="lg" />
 *
 * `size` sets the height band only; width always follows the card.
 */
export function ArtifactCover({
  kind,
  size = 'md',
  hue,
  lines = 6,
  className,
}: {
  kind: CoverKind;
  size?: 'sm' | 'md' | 'lg';
  hue?: Hue;
  lines?: number;
  className?: string;
}) {
  const h = (hue ?? HUE_OF[kind]) as Hue;
  const shape = SHAPE[kind] ?? null;
  return (
    <span
      className={[s.cover, s[size], className ?? ''].join(' ').trim()}
      data-hue={h}
      data-kind={kind}
      aria-hidden="true"
    >
      <span className={s.inner}>{shape ? shape(lines) : null}</span>
    </span>
  );
}

/* Each shape is a small function so the same cover can vary line count without
   a second component. Nothing here reads data: it is a material, not a preview
   of one specific file — the title below the cover carries the specifics. */

const paper = (rows: number, opts: { head?: boolean; rule?: boolean } = {}) => (
  <span className={[s.sheet, opts.rule ? s.ruled : ''].join(' ')}>
    {opts.head ? <span className={s.sheetHead} /> : null}
    <span className={s.sheetBody}>
      {Array.from({ length: rows }).map((_, i) => (
        <span
          key={i}
          className={s.sheetLine}
          style={{ width: `${[100, 92, 96, 74, 88, 62, 94, 70][i % 8]}%` }}
        />
      ))}
    </span>
  </span>
);

const table = (rows: number) => (
  <span className={s.table}>
    <span className={s.tableHead}>
      <span />
      <span />
      <span />
      <span />
    </span>
    {Array.from({ length: rows }).map((_, r) => (
      <span key={r} className={s.tableRow}>
        {Array.from({ length: 4 }).map((__, c) => (
          <span key={c} className={c === 0 ? s.cellStrong : undefined} />
        ))}
      </span>
    ))}
  </span>
);

const code = (rows: number) => (
  <span className={s.code}>
    <span className={s.codeBar}>
      <i />
      <i />
      <i />
    </span>
    <span className={s.codeBody}>
      {Array.from({ length: rows }).map((_, i) => (
        <span key={i} className={s.codeLine}>
          <em>{String(i + 1).padStart(2, '0')}</em>
          <span style={{ width: `${[64, 82, 46, 78, 58, 88, 40, 70][i % 8]}%` }} />
        </span>
      ))}
    </span>
  </span>
);

const grid = (rows: number) => (
  <span className={s.board}>
    <span className={s.boardGrid} />
    <span className={s.boardCards}>
      {Array.from({ length: Math.min(rows, 5) }).map((_, i) => (
        <span key={i} className={s.boardCard} style={{ height: `${28 + ((i * 13) % 34)}px` }} />
      ))}
    </span>
  </span>
);

const log = (rows: number) => (
  <span className={s.log}>
    {Array.from({ length: rows }).map((_, i) => (
      <span key={i} className={s.logRow}>
        <i className={i === 1 ? s.logWarn : i === 4 ? s.logOk : undefined} />
        <span style={{ width: `${[52, 70, 44, 62, 80, 38, 66, 56][i % 8]}%` }} />
        <em>{`${(i * 7 + 3) % 59}s`}</em>
      </span>
    ))}
    <span className={s.logCursor} />
  </span>
);

const image = (rows: number) => (
  <span className={s.image}>
    <span className={s.imageWash} />
    <span className={s.imageShape} />
    <span className={s.imageCaption}>
      {Array.from({ length: Math.min(rows, 3) }).map((_, i) => (
        <span key={i} style={{ width: `${[80, 56, 68][i]}%` }} />
      ))}
    </span>
  </span>
);

const text = (rows: number) => paper(rows, { head: true });

const SHAPE: Partial<Record<CoverKind, (rows: number) => ReactElement>> = {
  pdf: () => paper(7, { head: true }),
  md: (n) => text(n),
  txt: (n) => paper(n, { rule: true }),
  note: (n) => paper(n, { rule: true }),
  csv: (n) => table(n),
  parquet: (n) => table(n),
  json: (n) => code(n),
  png: (n) => image(n),
  board: (n) => grid(n),
  run: (n) => log(n),
  conversation: (n) => log(n),
};

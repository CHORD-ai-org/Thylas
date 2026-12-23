import type { FileItem, FileKind } from '../../data/types';
import { useUploadObjectUrl } from '../../state/uploads';
import s from '../files.module.css';

const KIND_COLOR: Record<FileKind, string> = {
  pdf: '#E85D4A',
  txt: '#3B82F6',
  md: '#3B82F6',
  csv: '#4F9E68',
  parquet: '#8B7AE0',
  json: '#D8A657',
  png: '#5FA8A5',
};

function CenterGlyph({ kind }: { kind: FileKind }) {
  const color = KIND_COLOR[kind];
  if (kind === 'pdf') {
    return (
      <span className={s.coverGlyph} style={{ color }} aria-hidden>
        <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <path d="M14 2v6h6" />
        </svg>
        <span className={s.coverGlyphLabel}>PDF</span>
      </span>
    );
  }
  if (kind === 'txt' || kind === 'md') {
    return (
      <span className={s.coverGlyph} style={{ color }} aria-hidden>
        <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <path d="M14 2v6h6M8 13h8M8 17h5" />
        </svg>
        <span className={s.coverGlyphLabel}>{kind.toUpperCase()}</span>
      </span>
    );
  }
  if (kind === 'png') {
    return (
      <span className={s.coverGlyph} style={{ color }} aria-hidden>
        <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="18" height="18" rx="3" />
          <circle cx="9" cy="9" r="1.5" />
          <path d="M21 15l-5-5L5 21" />
        </svg>
        <span className={s.coverGlyphLabel}>PNG</span>
      </span>
    );
  }
  return (
    <span className={s.coverGlyph} style={{ color }} aria-hidden>
      <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M3 10h18M9 4v16" />
      </svg>
      <span className={s.coverGlyphLabel}>{kind.toUpperCase()}</span>
    </span>
  );
}

/**
 * Square library cover matching the founder's dark Material Library target:
 * - Image uploads fill the square edge-to-edge (`object-fit: cover`).
 * - Document cards show a small colored badge + filename inside top-left and
 *   a crisp 34px centered semantic icon; zero text below the card.
 */
export function FileCover({
  file,
  showName = true,
  selected = false,
  favorite = false,
  onOpen,
  onToggleFavorite,
}: {
  file: FileItem;
  showName?: boolean;
  selected?: boolean;
  favorite?: boolean;
  onOpen: () => void;
  onToggleFavorite: () => void;
}) {
  const isLocalUpload = file.id.startsWith('up-');
  const objectUrl = useUploadObjectUrl(isLocalUpload && file.kind === 'png' ? file.id : undefined);
  const imageSrc = file.kind === 'png' ? (objectUrl ?? (file.preview?.kind === 'png' ? file.preview.url : null)) : null;

  return (
    <div className={[s.cardWrap, selected ? s.cardWrapSelected : ''].join(' ').trim()}>
      <button
        type="button"
        className={[s.card, imageSrc ? s.cardImage : ''].join(' ').trim()}
        data-file-card={file.id}
        aria-selected={selected}
        onClick={onOpen}
        title={file.name}
      >
        {imageSrc ? (
          <img className={s.cardPhoto} src={imageSrc} alt={file.name} />
        ) : (
          <>
            {showName ? (
              <div className={s.cardHead}>
                <span className={s.cardDot} style={{ color: KIND_COLOR[file.kind] }} aria-hidden>
                  {file.kind.toUpperCase()}
                </span>
                <span className={s.cardName}>{file.name}</span>
              </div>
            ) : null}
            <div className={s.cardCenter}>
              <CenterGlyph kind={file.kind} />
            </div>
          </>
        )}
      </button>

      <button
        type="button"
        className={[s.cardStar, favorite ? s.cardStarOn : ''].join(' ').trim()}
        aria-label={favorite ? `Remove ${file.name} from favorites` : `Favorite ${file.name}`}
        aria-pressed={favorite}
        data-file-star={file.id}
        onClick={(e) => {
          e.stopPropagation();
          onToggleFavorite();
        }}
      >
        <svg width="13" height="13" viewBox="0 0 16 16" fill={favorite ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.3" aria-hidden>
          <path d="M8 2.2l1.8 3.6 4 .6-2.9 2.8.7 4L8 11.3l-3.6 1.9.7-4-2.9-2.8 4-.6z" />
        </svg>
      </button>
    </div>
  );
}

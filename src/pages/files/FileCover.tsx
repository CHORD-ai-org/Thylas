import type { FileItem, Folder } from '../../data/types';
import { useUploadObjectUrl } from '../../state/uploads';
import s from '../files.module.css';

function variantOf(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 2;
}

function shortTitle(name: string): string {
  return name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').slice(0, 26);
}

/** Tactile 3D warm folder with subtle peeking paper sheets (Finder / Craft aesthetic). */
export function FolderCover({
  folder,
  itemCount,
  onOpen,
}: {
  folder: Folder;
  itemCount: number;
  onOpen: () => void;
}) {
  return (
    <div className={s.itemWrap}>
      <button
        type="button"
        className={s.itemBtn}
        data-folder-card={folder.id}
        onClick={onOpen}
        title={folder.name}
      >
        <span className={s.objectStage}>
          <span className={s.folderObject} aria-hidden>
            <svg width="118" height="94" viewBox="0 0 118 94" fill="none">
              <defs>
                <linearGradient id={`fback-${folder.id}`} x1="0" y1="6" x2="0" y2="86" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#F5CFA0" />
                  <stop offset="100%" stopColor="#E6B87A" />
                </linearGradient>
                <linearGradient id={`ffront-${folder.id}`} x1="0" y1="22" x2="0" y2="88" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#FDE7C4" />
                  <stop offset="100%" stopColor="#F7D399" />
                </linearGradient>
              </defs>
              {/* Back flap + tab */}
              <path
                d="M10 14C10 9.6 13.6 6 18 6H42.5C45.3 6 47.9 7.4 49.4 9.7L53.2 15.2C54.3 16.9 56.2 18 58.3 18H100C104.4 18 108 21.6 108 26V78C108 82.4 104.4 86 100 86H18C13.6 86 10 82.4 10 78V14Z"
                fill={`url(#fback-${folder.id})`}
              />
              {/* Peeking crisp paper sheets only when folder contains items */}
              {itemCount > 0 ? (
                <>
                  <g transform="rotate(-4 58 28)">
                    <rect x="20" y="13" width="76" height="44" rx="4" fill="#FFFFFF" stroke="rgba(0,0,0,0.06)" />
                    <rect x="28" y="21" width="24" height="3" rx="1.5" fill="#C4C9CE" />
                    <rect x="28" y="27" width="44" height="2" rx="1" fill="#E3E6E8" />
                  </g>
                  <g transform="rotate(2.5 60 28)">
                    <rect x="24" y="15" width="72" height="42" rx="4" fill="#FCFBF8" stroke="rgba(0,0,0,0.05)" />
                    <rect x="32" y="23" width="32" height="2.5" rx="1.2" fill="#D5D0C6" />
                  </g>
                </>
              ) : null}
              {/* Front sunlit pocket */}
              <path
                d="M10 28C10 24.7 12.7 22 16 22H102C105.3 22 108 24.7 108 28V78C108 82.4 104.4 86 100 86H18C13.6 86 10 82.4 10 78V28Z"
                fill={`url(#ffront-${folder.id})`}
              />
              {/* Subtle top highlight on pocket lip */}
              <path d="M16 22.8H102" stroke="rgba(255,255,255,0.65)" strokeWidth="1.2" strokeLinecap="round" />
            </svg>
          </span>
        </span>
        <span className={s.itemTitle}>{folder.name}</span>
        <span className={s.itemSub}>
          Folder{itemCount > 0 ? ` · ${itemCount}` : ''}
        </span>
      </button>
    </div>
  );
}

/** Miniature editorial SVG previews tailored to each file kind & aspect ratio. */
function MiniaturePreview({ file }: { file: FileItem }) {
  const v = variantOf(file.id);
  const title = shortTitle(file.name);

  // 1. Portrait PDF: Sage Report (v=0) or Crisp Financial/Protocol Table (v=1)
  if (file.kind === 'pdf') {
    if (v === 0) {
      return (
        <svg className={s.miniSvg} viewBox="0 0 104 138" fill="none" aria-hidden>
          <rect width="104" height="138" rx="7" fill="#C6D9C0" />
          <text x="10" y="16" fill="#233224" fontSize="5.6" fontWeight="600" fontFamily="Inter, sans-serif">
            {title.slice(0, 18)}
          </text>
          <line x1="10" y1="21" x2="94" y2="21" stroke="rgba(35,50,36,0.18)" strokeWidth="0.7" />
          <text x="10" y="38" fill="#182319" fontSize="13.5" fontWeight="700" fontFamily="Inter, sans-serif">
            18.4
          </text>
          <rect x="10" y="44" width="28" height="2" rx="1" fill="rgba(24,35,25,0.35)" />
          <rect x="10" y="49" width="22" height="2" rx="1" fill="rgba(24,35,25,0.22)" />
          {/* Mini bar chart */}
          <rect x="52" y="42" width="5" height="22" rx="1" fill="#1E2C20" />
          <rect x="60" y="38" width="5" height="26" rx="1" fill="#1E2C20" />
          <rect x="68" y="34" width="5" height="30" rx="1" fill="#1E2C20" />
          <rect x="76" y="30" width="5" height="34" rx="1" fill="#1E2C20" />
          <rect x="84" y="26" width="5" height="38" rx="1" fill="#1E2C20" />
          <line x1="10" y1="74" x2="94" y2="74" stroke="rgba(35,50,36,0.18)" strokeWidth="0.7" />
          <text x="10" y="92" fill="#182319" fontSize="9.5" fontWeight="600" fontFamily="Inter, sans-serif">
            38.6%
          </text>
          <rect x="10" y="98" width="34" height="2" rx="1" fill="rgba(24,35,25,0.28)" />
          <rect x="10" y="103" width="26" height="2" rx="1" fill="rgba(24,35,25,0.2)" />
          {/* Mini pie */}
          <circle cx="72" cy="96" r="13" fill="#233224" />
          <path d="M72 96 L72 83 A13 13 0 0 1 84.3 100.2 Z" fill="#9BB694" />
          <rect x="10" y="122" width="84" height="2" rx="1" fill="rgba(24,35,25,0.18)" />
        </svg>
      );
    }
    return (
      <svg className={s.miniSvg} viewBox="0 0 104 138" fill="none" aria-hidden>
        <rect width="104" height="138" rx="7" fill="#FFFFFF" />
        <rect x="10" y="10" width="44" height="3.2" rx="1.5" fill="#1F2429" />
        <rect x="10" y="16" width="66" height="1.8" rx="0.9" fill="#C6CCD2" />
        <rect x="10" y="24" width="84" height="7" rx="1.5" fill="#F1F3F5" />
        <rect x="14" y="26.5" width="20" height="2" rx="1" fill="#495057" />
        <rect x="64" y="26.5" width="10" height="2" rx="1" fill="#495057" />
        <rect x="79" y="26.5" width="11" height="2" rx="1" fill="#495057" />
        {[36, 44, 52, 60, 68, 82, 90, 98, 106, 114].map((y, idx) => (
          <g key={y}>
            <line x1="10" y1={y + 4} x2="94" y2={y + 4} stroke="#ECEFF2" strokeWidth="0.6" />
            <rect x="12" y={y} width={idx % 3 === 0 ? 34 : 26} height="2" rx="1" fill={idx === 4 ? '#1F2429' : '#8A939E'} />
            <rect x="64" y={y} width="9" height="2" rx="1" fill="#ADB5BD" />
            <rect x="79" y={y} width="12" height="2" rx="1" fill={idx === 4 ? '#1F2429' : '#6C757D'} />
          </g>
        ))}
        <rect x="10" y="74" width="84" height="5" rx="1" fill="#F5F7F9" />
      </svg>
    );
  }

  // 2. Portrait Markdown / Text: Ivory Research Brief (v=0) or Warm Cream Brief (v=1)
  if (file.kind === 'md' || file.kind === 'txt') {
    if (v === 0) {
      return (
        <svg className={s.miniSvg} viewBox="0 0 104 138" fill="none" aria-hidden>
          <rect width="104" height="138" rx="7" fill="#FDFBFA" />
          <rect x="0" y="0" width="104" height="3.5" fill="#8C3B4A" />
          <text x="10" y="16" fill="#2A2426" fontSize="5.4" fontWeight="600" fontFamily="Inter, sans-serif">
            {title.slice(0, 18)}
          </text>
          <rect x="10" y="21" width="78" height="2" rx="1" fill="#D9D2D4" />
          <rect x="10" y="26" width="64" height="2" rx="1" fill="#E6DFE1" />
          {/* Burgundy summary header band */}
          <rect x="10" y="34" width="84" height="8" rx="1.5" fill="#7A2D3D" />
          <rect x="14" y="37" width="28" height="2" rx="1" fill="#F8ECEE" />
          <rect x="10" y="45" width="84" height="18" rx="1.5" fill="#F7F1F2" />
          <rect x="14" y="49" width="66" height="1.8" rx="0.9" fill="#9E8B8F" />
          <rect x="14" y="54" width="54" height="1.8" rx="0.9" fill="#B5A4A8" />
          <rect x="14" y="59" width="42" height="1.8" rx="0.9" fill="#C7B9BC" />
          {/* Prose paragraphs */}
          <rect x="10" y="70" width="30" height="2.6" rx="1.2" fill="#7A2D3D" />
          {[77, 82, 87, 92, 102, 107, 112, 117].map((y, i) => (
            <rect
              key={y}
              x="10"
              y={y}
              width={i % 4 === 3 ? 52 : i % 2 === 0 ? 82 : 76}
              height="1.9"
              rx="0.9"
              fill="#B9B2B4"
            />
          ))}
        </svg>
      );
    }
    return (
      <svg className={s.miniSvg} viewBox="0 0 104 138" fill="none" aria-hidden>
        <rect width="104" height="138" rx="7" fill="#FAF8F2" />
        <rect x="0" y="0" width="104" height="3.5" fill="#4F6E5D" />
        <text x="10" y="16" fill="#222925" fontSize="5.4" fontWeight="600" fontFamily="Inter, sans-serif">
          {title.slice(0, 18)}
        </text>
        <rect x="10" y="21" width="56" height="1.8" rx="0.9" fill="#BFC7C1" />
        <rect x="10" y="29" width="84" height="1.8" rx="0.9" fill="#CDD3CE" />
        <rect x="10" y="34" width="72" height="1.8" rx="0.9" fill="#CDD3CE" />
        <rect x="10" y="42" width="84" height="7" rx="1.5" fill="#2D3C34" />
        <rect x="14" y="44.5" width="32" height="2" rx="1" fill="#E3ECE6" />
        {[55, 61, 67, 73, 85, 91, 97, 103, 115, 121].map((y, idx) => (
          <g key={y}>
            <circle cx="12.5" cy={y + 1} r="1.1" fill={idx < 4 ? '#4F6E5D' : '#9AA59F'} />
            <rect x="17" y={y} width={idx % 3 === 0 ? 72 : 60} height="1.9" rx="0.9" fill="#9AA59F" />
          </g>
        ))}
      </svg>
    );
  }

  // 3. Landscape CSV: Clean Spreadsheet (Operating data.xlsx style)
  if (file.kind === 'csv') {
    return (
      <svg className={s.miniSvg} viewBox="0 0 172 112" fill="none" aria-hidden>
        <rect width="172" height="112" rx="8" fill="#FFFFFF" />
        {/* Dark teal spreadsheet chrome */}
        <rect width="172" height="10" fill="#243B38" />
        <circle cx="8" cy="5" r="1.5" fill="#6D8B86" />
        <circle cx="14" cy="5" r="1.5" fill="#6D8B86" />
        <rect x="10" y="16" width="42" height="3.2" rx="1.5" fill="#212827" />
        <rect x="10" y="24" width="152" height="8" rx="1.5" fill="#EAF0EE" />
        {[14, 52, 84, 114, 140].map((x) => (
          <rect key={x} x={x} y="27" width="18" height="2" rx="1" fill="#3B534F" />
        ))}
        {[36, 45, 54, 63, 72, 81, 90, 99].map((y, r) => (
          <g key={y}>
            {r % 2 === 1 ? <rect x="10" y={y - 2} width="152" height="8" fill="#F8FAF9" /> : null}
            <line x1="10" y1={y + 6} x2="162" y2={y + 6} stroke="#E9EEEC" strokeWidth="0.6" />
            <rect x="14" y={y + 1} width="26" height="2" rx="1" fill="#4A5A57" />
            <rect x="52" y={y + 1} width="16" height="2" rx="1" fill="#94A3A0" />
            <rect x="84" y={y + 1} width="14" height="2" rx="1" fill="#94A3A0" />
            <rect x="114" y={y + 1} width="16" height="2" rx="1" fill={r === 2 ? '#2F6F5E' : '#94A3A0'} />
            <rect x="140" y={y + 1} width="16" height="2" rx="1" fill="#6D7D7A" />
          </g>
        ))}
        {/* Active selection cell highlight */}
        <rect x="111" y="51" width="24" height="10" rx="1" stroke="#3D8A74" strokeWidth="1" fill="rgba(61,138,116,0.08)" />
      </svg>
    );
  }

  // 4. Landscape Parquet: Dark Analytics Dashboard (Business analysis.xlsx style)
  if (file.kind === 'parquet') {
    return (
      <svg className={s.miniSvg} viewBox="0 0 172 112" fill="none" aria-hidden>
        <rect width="172" height="112" rx="8" fill="#171E1C" />
        {/* 4 KPI cards */}
        {[
          { x: 10, val: '18.4' },
          { x: 49, val: '38.6%' },
          { x: 88, val: '1.7x' },
          { x: 127, val: '8.2' },
        ].map((k) => (
          <g key={k.x}>
            <rect x={k.x} y="10" width="35" height="24" rx="4" fill="#202A27" stroke="rgba(255,255,255,0.06)" />
            <text x={k.x + 5} y="26" fill="#E6ECE9" fontSize="7.5" fontWeight="600" fontFamily="Inter, sans-serif">
              {k.val}
            </text>
            <rect x={k.x + 5} y="14" width="14" height="1.8" rx="0.9" fill="#5D7069" />
          </g>
        ))}
        {/* Area chart panel */}
        <rect x="10" y="40" width="98" height="62" rx="5" fill="#1D2624" stroke="rgba(255,255,255,0.06)" />
        <path
          d="M16 90 L32 82 L48 85 L66 72 L84 64 L102 54 L102 94 L16 94 Z"
          fill="rgba(127,176,137,0.22)"
        />
        <path
          d="M16 90 L32 82 L48 85 L66 72 L84 64 L102 54"
          stroke="#7FB089"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        {/* Warm donut panel */}
        <rect x="114" y="40" width="48" height="62" rx="5" fill="#1D2624" stroke="rgba(255,255,255,0.06)" />
        <circle cx="138" cy="72" r="15" stroke="#2D3935" strokeWidth="6" />
        <circle cx="138" cy="72" r="15" stroke="#E07D4F" strokeWidth="6" strokeDasharray="58 40" strokeDashoffset="14" />
        <circle cx="138" cy="72" r="15" stroke="#D8A657" strokeWidth="6" strokeDasharray="24 74" strokeDashoffset="-44" />
      </svg>
    );
  }

  // 5. Landscape JSON: Crisp Light Dashboard (Quarterly dashboard.html style)
  if (file.kind === 'json') {
    return (
      <svg className={s.miniSvg} viewBox="0 0 172 112" fill="none" aria-hidden>
        <rect width="172" height="112" rx="8" fill="#FFFFFF" />
        <rect x="0" y="0" width="28" height="112" fill="#F7F7F5" />
        <rect x="6" y="10" width="16" height="5" rx="2" fill="#DF6B3B" />
        {[24, 33, 42, 51].map((y) => (
          <rect key={y} x="6" y={y} width="14" height="2.4" rx="1.2" fill="#CFD4D8" />
        ))}
        {/* Top stat cards */}
        {[36, 80, 124].map((x, idx) => (
          <g key={x}>
            <rect x={x} y="10" width="38" height="24" rx="4" fill="#FAF9F7" stroke="#EAECEF" />
            <rect x={x + 6} y="16" width="16" height="2" rx="1" fill="#A5ADB4" />
            <rect x={x + 6} y="22" width="22" height="4" rx="1.5" fill={idx === 0 ? '#1F2429' : '#505860'} />
          </g>
        ))}
        {/* Column bars */}
        <rect x="36" y="42" width="78" height="58" rx="5" fill="#FAF9F7" stroke="#EAECEF" />
        {[
          { x: 46, h: 18, c: '#8BA893' },
          { x: 58, h: 24, c: '#8BA893' },
          { x: 70, h: 28, c: '#8BA893' },
          { x: 82, h: 32, c: '#8BA893' },
          { x: 94, h: 36, c: '#DF6B3B' },
        ].map((b) => (
          <rect key={b.x} x={b.x} y={90 - b.h} width="7" height={b.h} rx="1.5" fill={b.c} />
        ))}
        {/* Pie widget */}
        <rect x="120" y="42" width="42" height="58" rx="5" fill="#FAF9F7" stroke="#EAECEF" />
        <circle cx="141" cy="72" r="14" fill="#DF6B3B" />
        <path d="M141 72 L141 58 A14 14 0 0 1 153 79 Z" fill="#F0C09B" />
      </svg>
    );
  }

  // 6. Landscape PNG (Editorial Painterly Artwork fallback when no bitmap URL exists)
  return (
    <svg className={s.miniSvg} viewBox="0 0 172 112" fill="none" aria-hidden>
      <rect width="172" height="112" rx="8" fill="#F7F3EA" />
      <path d="M0 0 H88 C80 42 54 66 0 74 Z" fill="#E8571F" />
      <path d="M126 0 H172 V84 C142 74 118 48 126 0 Z" fill="#5E85D8" />
      <path d="M0 70 C24 58 46 82 54 112 H0 Z" fill="#1D2F57" />
      <path d="M40 112 C62 72 126 62 172 90 V112 H40 Z" fill="#F7C728" />
      <rect x="52" y="38" width="68" height="36" rx="3" fill="#FFFFFF" />
      <text x="60" y="54" fill="#1A1A1A" fontSize="7.2" fontWeight="600" fontFamily="Inter, sans-serif">
        {title.slice(0, 14)}
      </text>
      <rect x="60" y="60" width="32" height="2" rx="1" fill="#8C939A" />
    </svg>
  );
}

/**
 * Floating Tactile Library Object (Apple Finder / Craft / Editorial Artifact aesthetic).
 * Zero outer gray card container: the document, spreadsheet, dashboard, or artwork
 * floats directly on `--bg-paper` at its authentic natural aspect ratio with centered
 * title & quiet size metadata underneath.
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
  const imageSrc =
    file.kind === 'png' ? (objectUrl ?? (file.preview?.kind === 'png' ? file.preview.url : null)) : null;

  const isPortrait = file.kind === 'pdf' || file.kind === 'md' || file.kind === 'txt';

  return (
    <div className={[s.itemWrap, selected ? s.itemWrapSelected : ''].join(' ').trim()}>
      <button
        type="button"
        className={s.itemBtn}
        data-file-card={file.id}
        aria-selected={selected}
        onClick={onOpen}
        title={file.name}
      >
        <span className={s.objectStage}>
          <span
            className={[s.floatingObject, isPortrait ? s.objPortrait : s.objLandscape].join(' ')}
          >
            {imageSrc ? (
              <img className={s.cardPhoto} src={imageSrc} alt={file.name} />
            ) : (
              <MiniaturePreview file={file} />
            )}
          </span>
        </span>
        {showName ? (
          <>
            <span className={s.itemTitle}>{file.name}</span>
            <span className={s.itemSub}>{file.size}</span>
          </>
        ) : null}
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
        <svg
          width="13"
          height="13"
          viewBox="0 0 16 16"
          fill={favorite ? 'currentColor' : 'none'}
          stroke="currentColor"
          strokeWidth="1.3"
          aria-hidden
        >
          <path d="M8 2.2l1.8 3.6 4 .6-2.9 2.8.7 4L8 11.3l-3.6 1.9.7-4-2.9-2.8 4-.6z" />
        </svg>
      </button>
    </div>
  );
}

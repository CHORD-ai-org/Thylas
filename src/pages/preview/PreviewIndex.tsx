import {
  IconBranch,
  IconLayers,
  IconNote,
  IconSparkle,
  IconSwap,
} from '../../components/icons';
import { routes } from '../../lib/routes';
import {
  MiniArtifactVisual,
  MiniComponentVisual,
  MiniCotVisual,
  MiniInboxVisual,
  MiniMemoryVisual,
  MiniMoveUpVisual,
} from './craft/MiniVisuals';
import { SurfaceCard } from './craft/SurfaceCard';
import { PREVIEW_ENTRIES, type PreviewEntry } from './registry';
import s from './preview.module.css';

function renderIcon(visual: PreviewEntry['visual']) {
  switch (visual) {
    case 'inbox':
      return <IconNote size={16} />;
    case 'cot':
      return <IconSparkle size={16} />;
    case 'moveup':
      return <IconSwap size={16} />;
    case 'artifact':
      return <IconNote size={16} />;
    case 'component':
      return <IconLayers size={16} />;
    case 'memory':
      return <IconBranch size={16} />;
  }
}

function renderVisual(visual: PreviewEntry['visual']) {
  switch (visual) {
    case 'inbox':
      return <MiniInboxVisual />;
    case 'cot':
      return <MiniCotVisual />;
    case 'moveup':
      return <MiniMoveUpVisual />;
    case 'artifact':
      return <MiniArtifactVisual />;
    case 'component':
      return <MiniComponentVisual />;
    case 'memory':
      return <MiniMemoryVisual />;
  }
}

export function PreviewIndex() {
  const liveCount = PREVIEW_ENTRIES.filter((item) => item.status === 'live').length;

  return (
    <div className={s.indexWrap}>
      <header className={s.indexHead}>
        <div className={s.indexTitleGroup}>
          <h1 className={s.indexTitle}>Explore Thylas Previews</h1>
          <p className={s.indexHint}>
            Shared Linear-grade surface prototypes for testing interaction rhythm, optical depth,
            and layout craft before promoting into the app shell.
          </p>
        </div>
        <span className={s.indexCount}>
          {liveCount} live · {PREVIEW_ENTRIES.length - liveCount} planned
        </span>
      </header>

      <div className={s.grid}>
        {PREVIEW_ENTRIES.map((entry) => {
          const isLive = entry.status === 'live';
          return (
            <SurfaceCard
              key={entry.slug}
              icon={renderIcon(entry.visual)}
              visual={renderVisual(entry.visual)}
              title={entry.title}
              description={entry.subtitle}
              muted={!isLive}
              to={isLive ? routes.previewItem(entry.slug) : undefined}
            />
          );
        })}
      </div>

      <p className={s.indexFootnote}>
        Built with shared primitives in <code>src/pages/preview/craft/</code>. Register new
        prototypes in <code>src/pages/preview/registry.ts</code>.
      </p>
    </div>
  );
}

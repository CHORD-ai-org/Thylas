import { useEffect, useRef, useState } from 'react';
import {
  AVATAR_AI_STYLES,
  AVATAR_ARCHETYPE_COUNT,
  AVATAR_HUES,
  AVATAR_MOTIF_COUNT,
  AVATAR_STATUS_PATH,
  avatarStyleFor,
  type AvatarAiStyle,
  type AvatarConfig,
  type AvatarHue,
} from '../lib/coworker-avatar';
import { pushToast } from '../state/toast';
import { CoworkerAvatar } from './CoworkerAvatar';
import { Button } from './ui';
import s from './avatar-studio.module.css';

const HUE_COLORS: Record<AvatarHue, string> = {
  blue: 'var(--cover-blue)',
  green: 'var(--cover-green)',
  clay: 'var(--cover-clay)',
  violet: 'var(--cover-violet)',
  teal: 'var(--cover-teal)',
  amber: 'var(--cover-amber)',
};

const HUE_HEX_PRESETS: Record<AvatarHue, string> = {
  blue: '#7E9BC4',
  green: '#86A886',
  clay: '#C08A6E',
  violet: '#9C92C4',
  teal: '#79ABA8',
  amber: '#C6A55E',
};

const STYLE_LABELS: Record<AvatarAiStyle, string> = {
  'etched-ink': 'Etched ink',
  'woodcut-minimal': 'Woodcut',
  'architectural-line': 'Architectural',
};

type Props = {
  coworkerId: string;
  name: string;
  role?: string;
  description?: string;
  value?: AvatarConfig;
  onChange: (next: AvatarConfig | null) => void;
};

/**
 * Interactive Avatar Studio (Track 2 — E2-3).
 * Supports instant Layer 1 Parametric Vector customization (reroll seed,
 * archetype/motif cycle, hue swatches), local image upload, and opt-in Layer 2
 * style-locked AI portrait generation when a server image provider is set.
 */
export function AvatarStudio({ coworkerId, name, role, description, value, onChange }: Props) {
  const [aiStatus, setAiStatus] = useState<{ configured: boolean; provider: string | null } | null>(null);
  const [aiStyle, setAiStyle] = useState<AvatarAiStyle>(value?.aiStyle ?? 'etched-ink');
  const [generating, setGenerating] = useState(false);
  const [candidates, setCandidates] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const current: AvatarConfig = value ?? { mode: 'vector' };
  const resolved = avatarStyleFor(coworkerId, current);

  useEffect(() => {
    let alive = true;
    void fetch(AVATAR_STATUS_PATH)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ok?: boolean; configured?: boolean; provider?: string | null } | null) => {
        if (!alive || !data || !data.ok) return;
        setAiStatus({ configured: Boolean(data.configured), provider: data.provider ?? null });
      })
      .catch(() => {
        if (alive) setAiStatus({ configured: false, provider: null });
      });
    return () => {
      alive = false;
    };
  }, []);

  const updateVector = (patch: Partial<AvatarConfig>) => {
    setError(null);
    onChange({
      ...current,
      ...patch,
      mode: 'vector',
    });
  };

  const rerollVector = () => {
    const nextSeed = Math.random().toString(36).slice(2, 8);
    updateVector({ seed: nextSeed, archetype: undefined, motif: undefined, mark: undefined });
  };

  const cycleArchetype = (delta: number) => {
    const next = (resolved.archetype + delta + AVATAR_ARCHETYPE_COUNT) % AVATAR_ARCHETYPE_COUNT;
    updateVector({ archetype: next });
  };

  const cycleMotif = () => {
    const next = (resolved.motif + 1) % AVATAR_MOTIF_COUNT;
    updateVector({ motif: next });
  };

  const applyImage = async (dataUrl: string) => {
    setError(null);
    // Attempt server persistence when signed in; fall back to local validated data URL cleanly.
    try {
      const res = await fetch(`/api/coworkers/${encodeURIComponent(coworkerId)}/avatar`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ dataUrl }),
      });
      if (res.ok) {
        const saved = (await res.json()) as { ok?: boolean; imageUrl?: string };
        if (saved.ok && saved.imageUrl) {
          onChange({ ...current, mode: 'image', aiStyle, imageUrl: saved.imageUrl });
          pushToast({ message: 'Portrait updated', detail: 'Saved to local asset store', tone: 'ok' });
          return;
        }
      }
    } catch {
      /* Offline / local-only session — keep validated data URL locally. */
    }
    onChange({ ...current, mode: 'image', aiStyle, imageUrl: dataUrl });
    pushToast({ message: 'Portrait updated', detail: 'Stored locally for this Coworker', tone: 'ok' });
  };

  const handleGenerate = async () => {
    setGenerating(true);
    setError(null);
    try {
      const res = await fetch(`/api/coworkers/${encodeURIComponent(coworkerId)}/avatar/generate`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: name || 'Colleague',
          role,
          description,
          style: aiStyle,
          hue: resolved.hue,
          color: current.color,
          count: 3,
        }),
      });
      const body = (await res.json()) as { ok?: boolean; candidates?: string[]; message?: string };
      if (!res.ok || !body.ok || !Array.isArray(body.candidates)) {
        setError(body.message ?? 'Could not generate portraits.');
        return;
      }
      setCandidates(body.candidates);
      pushToast({ message: `Generated ${body.candidates.length} portrait candidates`, tone: 'ok' });
    } catch {
      setError('Could not reach avatar generation endpoint.');
    } finally {
      setGenerating(false);
    }
  };

  const handleUpload = (file: File | undefined) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      setError('Please upload a PNG, JPEG, or WebP image.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('Image must be 2 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        void applyImage(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className={s.studio} data-avatar-studio>
      <div className={s.topRow}>
        <div className={s.platePreview}>
          <CoworkerAvatar id={coworkerId} config={current} size={88} />
        </div>
        <div className={s.meta}>
          <div className={s.titleRow}>
            <span className={s.title}>Portrait Studio</span>
            <span className={s.modeBadge}>
              {current.mode === 'image' ? 'Image' : `Vector #${resolved.archetype + 1}`}
            </span>
            <span className={s.miniPair} aria-label="Dark and warm theme mini previews">
              <span className={[s.miniChip, s.miniDark].join(' ')}>
                <CoworkerAvatar id={coworkerId} config={current} size={22} />
              </span>
              <span className={[s.miniChip, s.miniLight].join(' ')}>
                <CoworkerAvatar id={coworkerId} config={current} size={22} />
              </span>
            </span>
          </div>
          <div className={s.controls}>
            <Button size="sm" onClick={rerollVector} data-avatar-reroll>
              Reroll
            </Button>
            <Button size="sm" onClick={() => cycleArchetype(-1)} aria-label="Previous silhouette">
              ◀
            </Button>
            <Button size="sm" onClick={() => cycleArchetype(1)} aria-label="Next silhouette">
              ▶
            </Button>
            <Button size="sm" onClick={cycleMotif}>
              Motif {resolved.motif + 1}/{AVATAR_MOTIF_COUNT}
            </Button>
            <Button size="sm" onClick={() => fileRef.current?.click()}>
              Upload
            </Button>
            {value ? (
              <Button size="sm" variant="ghost" onClick={() => onChange(null)}>
                Reset
              </Button>
            ) : null}
          </div>
          <div className={s.swatches} role="group" aria-label="Portrait ink tone">
            {AVATAR_HUES.map((hue) => {
              const hex = HUE_HEX_PRESETS[hue];
              const active =
                (current.color?.toLowerCase() === hex.toLowerCase()) ||
                (!current.color && resolved.hue === hue);
              return (
                <button
                  key={hue}
                  type="button"
                  className={[s.swatch, active ? s.swatchOn : ''].join(' ').trim()}
                  style={{ background: HUE_COLORS[hue] }}
                  aria-label={`Ink tone ${hue}`}
                  onClick={() => updateVector({ color: hex })}
                />
              );
            })}
          </div>
        </div>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className={s.hiddenInput}
        onChange={(e) => {
          handleUpload(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      <div className={s.divider} />

      <div className={s.aiSection}>
        <div className={s.aiHead}>
          <span className={s.aiLabel}>AI Editorial Portraits</span>
          <div className={s.stylePills} role="group" aria-label="Art direction style">
            {AVATAR_AI_STYLES.map((st) => (
              <button
                key={st}
                type="button"
                className={[s.stylePill, aiStyle === st ? s.stylePillOn : ''].join(' ').trim()}
                onClick={() => setAiStyle(st)}
              >
                {STYLE_LABELS[st]}
              </button>
            ))}
          </div>
        </div>
        <div className={s.controls}>
          <Button
            size="sm"
            variant={aiStatus?.configured ? 'primary' : 'quiet'}
            disabled={!aiStatus?.configured || generating}
            onClick={() => void handleGenerate()}
            data-avatar-generate
          >
            {generating ? 'Generating 3 candidates…' : 'Generate 3 AI portraits'}
          </Button>
          <span className={s.hint}>
            {aiStatus?.configured
              ? `Style-locked via ${aiStatus.provider} · click any candidate to apply`
              : 'Set GEMINI_API_KEY or OPENAI_API_KEY in .env.local to enable AI generation'}
          </span>
        </div>
        {error ? <p className={s.hint} style={{ color: 'var(--error)' }}>{error}</p> : null}
        {candidates.length > 0 ? (
          <div className={s.candidates} data-avatar-candidates>
            {candidates.map((src, idx) => (
              <button
                key={idx}
                type="button"
                className={s.candidate}
                aria-label={`Apply generated portrait ${idx + 1}`}
                onClick={() => void applyImage(src)}
              >
                <img src={src} alt={`Generated candidate ${idx + 1}`} />
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

import type { CSSProperties } from 'react';
import { providerMetaOf } from '../lib/models';

export type ProviderBrandIconProps = {
  provider: string | null | undefined;
  size?: number;
  tone?: 'brand' | 'mono';
  framed?: boolean;
  className?: string;
};

/**
 * Precision vector brand marks for Thylas model providers (DeepSeek, OpenAI,
 * Anthropic, OpenRouter, Kimi, Gemini, and fallback). Pure SVG, zero network
 * requests, crisp across dark, warm, and light themes.
 */
export function ProviderBrandIcon({
  provider,
  size = 15,
  tone = 'brand',
  framed = false,
  className,
}: ProviderBrandIconProps) {
  const id = (provider ?? '').toLowerCase();
  const meta = providerMetaOf(id || 'custom');
  const color = tone === 'mono' ? 'currentColor' : meta.accent;

  const glyph = renderProviderGlyph(id, size, color);

  if (!framed) {
    return (
      <span
        className={className}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: size,
          height: size,
          flex: '0 0 auto',
          color,
        }}
        aria-hidden
      >
        {glyph}
      </span>
    );
  }

  const boxSize = Math.round(size * 1.75);
  const frameStyle: CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: boxSize,
    height: boxSize,
    borderRadius: Math.max(6, Math.round(boxSize * 0.28)),
    background:
      tone === 'mono'
        ? 'var(--tint-hover)'
        : `color-mix(in srgb, ${meta.accent} 13%, transparent)`,
    boxShadow:
      tone === 'mono'
        ? 'inset 0 0 0 1px var(--rim)'
        : `inset 0 0 0 1px color-mix(in srgb, ${meta.accent} 24%, transparent)`,
    color,
    flex: '0 0 auto',
  };

  return (
    <span className={className} style={frameStyle} aria-hidden>
      {glyph}
    </span>
  );
}

function renderProviderGlyph(id: string, size: number, color: string) {
  if (id === 'deepseek') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
        <path
          d="M4.2 13.8c.4 3.5 3.4 6.2 7.2 6.2 4.3 0 7.7-3.1 8.4-7.4.2-1.1.1-2.2-.3-3.1-.5 1.1-1.6 1.8-2.9 1.7-1.5-.1-2.5-1.3-2.5-2.8 0-1.2.6-2.2 1.5-2.8C14.3 4.6 12.6 4 10.8 4 6.6 4 3.7 7.6 4.2 13.8Z"
          fill={color}
          fillOpacity="0.18"
          stroke={color}
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <path
          d="M17.2 6.2c1.2-.2 2.4.1 3.3.9-.3 1.2-1.1 2.2-2.2 2.6"
          stroke={color}
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="9.6" cy="11.6" r="1.35" fill={color} />
      </svg>
    );
  }

  if (id === 'openai') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
        <g stroke={color} strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 4.2a3.7 3.7 0 0 1 3.5 2.5l2.7 1.6a3.7 3.7 0 0 1 1.4 5l-1.5 2.7a3.7 3.7 0 0 1-4.8 1.6l-2.8 1.6a3.7 3.7 0 0 1-5-1.4L4 15.1a3.7 3.7 0 0 1 1.4-5l1.5-2.7A3.7 3.7 0 0 1 12 4.2Z" />
          <path d="M12 8.1 15.4 10v4L12 15.9 8.6 14v-4L12 8.1Z" />
          <path d="M12 4.2v3.9M18.6 8.3 15.4 10M18.1 16 15.4 14M12 19.8v-3.9M5.4 15.7 8.6 14M5.9 8 8.6 10" />
        </g>
      </svg>
    );
  }

  if (id === 'anthropic') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
        <g stroke={color} strokeWidth="1.9" strokeLinecap="round">
          <path d="M12 3.5v17" />
          <path d="M3.5 12h17" />
          <path d="m6 6 12 12" />
          <path d="m18 6-12 12" />
        </g>
        <circle cx="12" cy="12" r="2.2" fill={color} />
      </svg>
    );
  }

  if (id === 'openrouter') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
        <path
          d="M4.5 12h4.2c1.6 0 2.6-.9 3.6-2.4l1-1.5c.8-1.2 1.8-1.8 3.2-1.8h3"
          stroke={color}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <path
          d="M4.5 12h4.2c1.6 0 2.6.9 3.6 2.4l1 1.5c.8 1.2 1.8 1.8 3.2 1.8h3"
          stroke={color}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <path
          d="m17 3.8 2.8 2.5L17 8.8M17 15.2l2.8 2.5L17 20.2"
          stroke={color}
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="4.5" cy="12" r="1.8" fill={color} />
      </svg>
    );
  }

  if (id === 'kimi') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
        <path
          d="M17.8 15.2A7.2 7.2 0 0 1 8.8 6.2a7.4 7.4 0 1 0 9 9Z"
          fill={color}
          fillOpacity="0.2"
          stroke={color}
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M16.5 4.2 17.3 6.5 19.6 7.3 17.3 8.1 16.5 10.4 15.7 8.1 13.4 7.3 15.7 6.5 16.5 4.2Z"
          fill={color}
        />
      </svg>
    );
  }

  if (id === 'gemini') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
        <path
          d="M12 3c.7 4.9 4.1 8.3 9 9-4.9.7-8.3 4.1-9 9-.7-4.9-4.1-8.3-9-9 4.9-.7 8.3-4.1 9-9Z"
          fill={color}
          fillOpacity="0.22"
          stroke={color}
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  /* Crisp neutral fallback mark for custom/unknown providers */
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M12 4.2 14.3 9.7 19.8 12l-5.5 2.3L12 19.8l-2.3-5.5L4.2 12l5.5-2.3L12 4.2Z"
        stroke={color}
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
  );
}

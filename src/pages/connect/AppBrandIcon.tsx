import { appOf } from '../../data/connect';

/**
 * Crisp full-color floating brand icons (40×40 default, no grey box wrapper).
 * Monochrome marks (GitHub, Vercel, Notion) use `var(--ink)` so Dark, Warm,
 * and White themes all maintain razor-sharp contrast.
 */
export function AppBrandIcon({
  appId,
  size = 40,
}: {
  appId: string;
  size?: number;
}) {
  const title = appOf(appId)?.name ?? appId;

  switch (appId) {
    case 'app-gdrive':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden>
          <path d="M14.2 6.5h11.6l10.2 17.7-5.8 9.8H9.8L4 24.2 14.2 6.5Z" fill="#000" fillOpacity="0" />
          <path d="M14.2 6.8 3.8 24.8l5.8 9.9 10.4-18-5.8-9.9Z" fill="#00AC47" />
          <path d="M25.8 6.8H14.2l10.4 18h11.6L25.8 6.8Z" fill="#FFBA00" />
          <path d="M9.6 34.7h20.8l5.8-9.9H15.4l-5.8 9.9Z" fill="#2684FC" />
          <path d="M14.2 6.8 20 16.8l5.8-10H14.2Z" fill="#00832D" fillOpacity="0.28" />
          <path d="M36.2 24.8H24.6l5.8 9.9 5.8-9.9Z" fill="#0066DA" />
          <path d="M9.6 34.7 15.4 24.8 9.6 14.8 3.8 24.8l5.8 9.9Z" fill="#00AC47" />
        </svg>
      );

    case 'app-gsheets':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden>
          <rect x="6" y="7" width="28" height="26" rx="5.5" fill="#18A957" />
          <path d="M6 12.5C6 9.46 8.46 7 11.5 7h17C31.54 7 34 9.46 34 12.5V16H6v-3.5Z" fill="#34C770" />
          <path d="M12 22.5h16M22 15v15" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
          <rect x="11" y="15.5" width="18" height="13" rx="2" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="1.4" />
        </svg>
      );

    case 'app-gdocs':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden>
          <path d="M9 6.5A3.5 3.5 0 0 1 12.5 3h11.3L33 12.2v21.3a3.5 3.5 0 0 1-3.5 3.5h-17A3.5 3.5 0 0 1 9 33.5v-27Z" fill="#3B82F6" />
          <path d="M23.8 3v6.2a3 3 0 0 0 3 3H33L23.8 3Z" fill="#1D4ED8" />
          <path d="M14.5 21.5h11M14.5 26.5h7.5" stroke="#FFFFFF" strokeWidth="2.3" strokeLinecap="round" />
        </svg>
      );

    case 'app-gmail':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden>
          <rect x="4.5" y="8" width="31" height="24" rx="4.5" fill="#FFFFFF" fillOpacity="0.06" />
          <path d="M5.5 13.5v16a2.5 2.5 0 0 0 2.5 2.5h4.5V19.2L5.5 13.5Z" fill="#4285F4" />
          <path d="M34.5 13.5v16a2.5 2.5 0 0 1-2.5 2.5h-4.5V19.2l7-5.7Z" fill="#34A853" />
          <path d="M27.5 19.2V10l4.6 3.5a2.6 2.6 0 0 1 2.4 0v0l-7 5.7Z" fill="#FBBC04" />
          <path d="M12.5 19.2V10L20 15.8 27.5 10v9.2L20 25l-7.5-5.8Z" fill="#EA4335" />
          <path d="M5.5 13.5A3.4 3.4 0 0 1 11 10.8l1.5 1.1v7.3l-7-5.7Z" fill="#C5221F" />
          <path d="M34.5 13.5A3.4 3.4 0 0 0 29 10.8l-1.5 1.1v7.3l7-5.7Z" fill="#FBBC04" />
        </svg>
      );

    case 'app-gcal':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden>
          <rect x="6" y="6" width="28" height="28" rx="6.5" fill="#3B82F6" />
          <path d="M26 34h2a6 6 0 0 0 6-6v-2l-8 8Z" fill="#1D4ED8" />
          <rect x="11.5" y="11.5" width="17" height="17" rx="2.5" fill="#2563EB" fillOpacity="0.35" />
          <text
            x="20"
            y="25.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="15.5"
            fontWeight="700"
            fontFamily="var(--ui)"
          >
            31
          </text>
        </svg>
      );

    case 'app-gslides':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden>
          <rect x="5" y="8" width="30" height="24" rx="5.5" fill="#FABC05" />
          <rect x="7" y="10" width="26" height="20" rx="4" fill="#FFD13B" />
          <rect x="11.5" y="14.5" width="17" height="11" rx="2" stroke="#FFFFFF" strokeWidth="2.3" />
        </svg>
      );

    case 'app-github':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden>
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M20 4.5C11.4 4.5 4.5 11.5 4.5 20.2c0 6.9 4.5 12.8 10.6 14.9.8.1 1.1-.3 1.1-.8v-2.8c-4.3 1-5.2-2.1-5.2-2.1-.7-1.8-1.7-2.3-1.7-2.3-1.4-1 .1-1 .1-1 1.6.1 2.4 1.6 2.4 1.6 1.4 2.4 3.6 1.7 4.5 1.3.1-1 .5-1.7 1-2.1-3.4-.4-7.1-1.7-7.1-7.7 0-1.7.6-3.1 1.6-4.2-.2-.4-.7-2 .2-4.1 0 0 1.3-.4 4.3 1.6a14.8 14.8 0 0 1 7.8 0c3-2 4.3-1.6 4.3-1.6.9 2.1.3 3.7.2 4.1 1 1.1 1.6 2.5 1.6 4.2 0 6-3.7 7.3-7.1 7.7.6.5 1.1 1.4 1.1 2.9v4.3c0 .4.3.9 1.1.8 6.2-2.1 10.6-8 10.6-14.9C35.5 11.5 28.6 4.5 20 4.5Z"
            fill="var(--ink)"
          />
        </svg>
      );

    case 'app-linear':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden>
          <defs>
            <linearGradient id="linGrad" x1="6" y1="6" x2="34" y2="34" gradientUnits="userSpaceOnUse">
              <stop stopColor="#818CF8" />
              <stop offset="1" stopColor="#4F46E5" />
            </linearGradient>
          </defs>
          <circle cx="20" cy="20" r="15.5" fill="url(#linGrad)" />
          <line x1="7" y1="22" x2="18" y2="33" stroke="#08080A" strokeWidth="2.3" />
          <line x1="10" y1="16" x2="24" y2="30" stroke="#08080A" strokeWidth="2.3" />
          <line x1="15" y1="11" x2="29" y2="25" stroke="#08080A" strokeWidth="2.3" />
        </svg>
      );

    case 'app-gitlab':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden>
          <path d="M20 34.5 26 16H14l6 18.5Z" fill="#E24329" />
          <path d="M20 34.5 14 16H5.6L20 34.5Z" fill="#FC6D26" />
          <path d="M5.6 16 3.8 21.6a1.3 1.3 0 0 0 .5 1.4L20 34.5 5.6 16Z" fill="#FCA326" />
          <path d="M5.6 16H14L10.4 5a.65.65 0 0 0-1.2 0L5.6 16Z" fill="#E24329" />
          <path d="M20 34.5 26 16h8.4L20 34.5Z" fill="#FC6D26" />
          <path d="M34.4 16l1.8 5.6a1.3 1.3 0 0 1-.5 1.4L20 34.5 34.4 16Z" fill="#FCA326" />
          <path d="M34.4 16H26l3.6-11a.65.65 0 0 1 1.2 0L34.4 16Z" fill="#E24329" />
        </svg>
      );

    case 'app-supabase':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden>
          <path d="M22.2 35.2c-.9 1.1-2.7.5-2.7-.9V20.5h12.2c2.1 0 3.3 2.4 2 4.1L22.2 35.2Z" fill="#249361" />
          <path d="M17.8 4.8c.9-1.1 2.7-.5 2.7.9v13.8H8.3c-2.1 0-3.3-2.4-2-4.1L17.8 4.8Z" fill="#3ECF8E" />
        </svg>
      );

    case 'app-cloudflare':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden>
          <path
            d="M27.8 28.5H9.6a5.4 5.4 0 0 1-.8-10.7A8.8 8.8 0 0 1 25.4 15a6.8 6.8 0 0 1 2.4 13.5Z"
            fill="#F38020"
          />
          <path
            d="M28.4 19.6a5 5 0 0 1 4.6 8.9H25l3.4-8.9Z"
            fill="#FAAE40"
          />
        </svg>
      );

    case 'app-firebase':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden>
          <path d="M9.5 29.8 14 7.8c.2-1 1.6-1.2 2.1-.3l4.6 8.6-11.2 13.7Z" fill="#FFA000" />
          <path d="M9.5 29.8 24.4 15l4.4-5.4c.6-.8 1.9-.4 2.1.6l2.6 19.6L20 35.8 9.5 29.8Z" fill="#F57C00" />
          <path d="M9.5 29.8 25.4 14.3l8.1 15.5L20 35.8 9.5 29.8Z" fill="#FFCA28" />
          <path d="M20 35.8 9.5 29.8 22 18l-2 17.8Z" fill="#DD2C00" fillOpacity="0.35" />
        </svg>
      );

    case 'app-vercel':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden>
          <path d="M20 7.5 34.5 32.5H5.5L20 7.5Z" fill="var(--ink)" />
        </svg>
      );

    case 'app-sentry':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden>
          <path
            d="M21.4 7.6a2.3 2.3 0 0 0-4 0L6.6 26.2a2.3 2.3 0 0 0 2 3.5h4.2c0-5.4-2-9.6-4.4-11.5l1.8-3.1c4.4 2.8 6.4 8.2 6.4 14.6h4.2c0-7.6-2.9-14.2-8.2-18l3.5-6.1 10.6 18.4c.8 1.4-.2 3.2-1.8 3.2h-2.5v2.5h5.2a2.3 2.3 0 0 0 2-3.5L21.4 7.6Z"
            fill="#8B5CF6"
          />
        </svg>
      );

    case 'app-notion':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden>
          <rect x="6.5" y="6.5" width="27" height="27" rx="5.5" fill="var(--ink)" />
          <path
            d="M14.5 27.5v-15h3l7.2 10.2V12.5h2.8v15h-2.9l-7.3-10.4v10.4h-2.8Z"
            fill="var(--bg-app)"
          />
        </svg>
      );

    case 'app-slack':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden>
          <rect x="14.2" y="6" width="4.4" height="11" rx="2.2" fill="#36C5F0" />
          <circle cx="10.2" cy="14.8" r="2.2" fill="#36C5F0" />
          <rect x="23" y="14.2" width="11" height="4.4" rx="2.2" fill="#2EB67D" />
          <circle cx="25.2" cy="10.2" r="2.2" fill="#2EB67D" />
          <rect x="21.4" y="23" width="4.4" height="11" rx="2.2" fill="#ECB22E" />
          <circle cx="29.8" cy="25.2" r="2.2" fill="#ECB22E" />
          <rect x="6" y="21.4" width="11" height="4.4" rx="2.2" fill="#E01E5A" />
          <circle cx="14.8" cy="29.8" r="2.2" fill="#E01E5A" />
        </svg>
      );

    case 'app-dropbox':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden>
          <path d="M12.5 7.5 4.5 12.8l8 5.3 7.5-5.3-7.5-5.3Z" fill="#0061FF" />
          <path d="M27.5 7.5 20 12.8l7.5 5.3 8-5.3-8-5.3Z" fill="#2684FF" />
          <path d="M4.5 23.4l8 5.3 7.5-5.3-7.5-5.3-8 5.3Z" fill="#2684FF" />
          <path d="M27.5 18.1 20 23.4l7.5 5.3 8-5.3-8-5.3Z" fill="#0061FF" />
          <path d="M20 25.4 12.5 30.5 20 35l7.5-4.5L20 25.4Z" fill="#0052D9" />
        </svg>
      );

    case 'app-obsidian':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden>
          <path d="M23.5 5.5 11.2 13.8l-3 12.2 10.6 8.5 11.4-6.4 1.8-13.5L23.5 5.5Z" fill="#7C3AED" />
          <path d="M23.5 5.5 18.8 19.5l11.4 8.6 1.8-13.5L23.5 5.5Z" fill="#A78BFA" />
          <path d="M11.2 13.8 18.8 19.5l0 15-10.6-8.5 3-12.2Z" fill="#5B21B6" />
        </svg>
      );

    case 'app-discord':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden>
          <path
            d="M31.6 10.4a25 25 0 0 0-6.2-2l-.8 1.6a22 22 0 0 0-9.2 0l-.8-1.6a25 25 0 0 0-6.2 2c-3.9 5.9-5 11.6-4.4 17.3a25 25 0 0 0 7.6 3.8l1.6-2.5a16 16 0 0 1-2.6-1.2l.6-.5a18 18 0 0 0 15.6 0l.6.5a16 16 0 0 1-2.6 1.2l1.6 2.5a25 25 0 0 0 7.6-3.8c.7-6.6-1.1-12.3-4.4-17.3Z"
            fill="#5865F2"
          />
          <circle cx="15" cy="21.5" r="2.4" fill="#FFFFFF" />
          <circle cx="25" cy="21.5" r="2.4" fill="#FFFFFF" />
        </svg>
      );

    case 'app-teams':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden>
          <circle cx="28.5" cy="12" r="3.8" fill="#7B83EB" />
          <rect x="23" y="17.5" width="11" height="12.5" rx="3.5" fill="#5B5FC7" />
          <rect x="6" y="10.5" width="20" height="20" rx="4.5" fill="#4B53BC" />
          <path d="M11.5 16h9M16 16v10" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );

    case 'app-figma':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden>
          <path d="M14.5 15.5a5 5 0 0 1 0-10H20v10h-5.5Z" fill="#F24E1E" />
          <path d="M20 5.5h5.5a5 5 0 0 1 0 10H20v-10Z" fill="#FF7262" />
          <path d="M14.5 25.5a5 5 0 0 1 0-10H20v10h-5.5Z" fill="#A259FF" />
          <circle cx="25" cy="20.5" r="5" fill="#1ABCFE" />
          <path d="M14.5 35.5a5 5 0 0 1 0-10H20v5a5 5 0 0 1-5 5Z" fill="#0ACF83" />
        </svg>
      );

    case 'app-openalex':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden>
          <circle cx="20" cy="20" r="14.5" stroke="#E05A47" strokeWidth="2.4" />
          <circle cx="20" cy="20" r="5.5" fill="#F39C6B" />
          <path
            d="M20 5.5v6M20 28.5v6M5.5 20h6M28.5 20h6M9.8 9.8l4.2 4.2M26 26l4.2 4.2M30.2 9.8 26 14M14 26l-4.2 4.2"
            stroke="#E05A47"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'app-arxiv':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden>
          <path d="M10.5 8 29.5 32" stroke="#DC2626" strokeWidth="4.4" strokeLinecap="round" />
          <path d="M29.5 8 10.5 32" stroke="#F87171" strokeWidth="4.4" strokeLinecap="round" />
        </svg>
      );

    case 'app-canva':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden>
          <defs>
            <linearGradient id="canvaGrad" x1="6" y1="6" x2="34" y2="34" gradientUnits="userSpaceOnUse">
              <stop stopColor="#00C4CC" />
              <stop offset="1" stopColor="#7D2AE8" />
            </linearGradient>
          </defs>
          <circle cx="20" cy="20" r="15.5" fill="url(#canvaGrad)" />
          <path
            d="M25.4 16.4c-.7-1.6-2.3-2.6-4.2-2.6-3.3 0-6 2.8-6 6.4 0 3.3 2.4 5.8 5.6 5.8 2.2 0 3.9-1.1 4.8-2.9"
            stroke="#FFFFFF"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        </svg>
      );

    default: {
      const letters = title
        .split(/[\s-]+/)
        .map((p) => p[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden>
          <circle cx="20" cy="20" r="16" fill="var(--bg-elevated)" stroke="var(--line-strong)" />
          <text
            x="20"
            y="24.5"
            textAnchor="middle"
            fill="var(--ink)"
            fontSize="13"
            fontWeight="600"
            fontFamily="var(--mono)"
          >
            {letters}
          </text>
        </svg>
      );
    }
  }
}

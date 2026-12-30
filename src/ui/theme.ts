// Colours, type and spacing, taken from the desktop's design tokens (apps/ui/src/index.css) so the
// phone reads like AIOS on the computer: paper backgrounds, ink text, the AIOS green, soft lines.
// Sizes are in density-independent pixels; text sizes scale with the person's system font size
// (allowFontScaling is left on everywhere).

export const colors = {
  // Brand (index.css @theme)
  green: '#1E5F46',
  greenDeep: '#17503A',
  greenDark: '#164A37',
  greenTint: '#DCE8E0',
  greenSoft: '#E9EFE8',
  greenWash: '#F1F5F1',
  ink: '#16211B',
  inkSoft: '#45514A',
  /** ink-50 made opaque and a touch darker, so small text keeps 4.5:1 on paper and white. */
  ink50: '#5F6661',
  paper: '#F6F5F1',
  paperRaised: '#FBFAF7',
  paperDeep: '#EFEDE6',
  paperSunk: '#E9E7DF',
  white: '#FFFFFF',
  line: '#D9D7CE',
  lineSoft: '#E5E3DA',
  lineStrong: '#C7C4B8',
  lineControl: '#8A8F8B',
  brass: '#A8863C',
  brassText: '#7A5F25',
  brassTint: '#F3ECD9',
  brassSoft: '#F8F4E8',
  deny: '#8A3B2E',
  denyTint: '#F4E3DF',
  denySoft: '#FAF0EE',
  slate: '#4B5B66',
  slateTint: '#E3E8EB',
  slateSoft: '#EEF1F3',

  // The names the screens already use, mapped onto the desktop tokens.
  greenLight: '#DCE8E0',
  background: '#F6F5F1',
  surface: '#FFFFFF',
  text: '#16211B',
  muted: '#45514A',
  border: '#E5E3DA',
  danger: '#8A3B2E',
  dangerLight: '#F4E3DF',
  warn: '#7A5F25',
  warnLight: '#F3ECD9',
} as const;

/** A 4/8 dp grid. */
export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32 } as const;

/** Soft corner radii for a phone: small chips, controls, cards, sheets, and fully round. */
export const radius = { sm: 6, md: 10, lg: 12, xl: 16, xxl: 20, pill: 999 } as const;

/** Body 16, titles 18 to 20, the large heading of the welcome and lock screens 26. */
export const font = { label: 12, small: 13, body: 16, subtitle: 18, title: 20, big: 26 } as const;

/** Regular for text, medium for emphasis, semibold only for titles and buttons. */
export const weight = { regular: '400', medium: '500', semibold: '600' } as const;

/**
 * Font families. The desktop uses Public Sans (body), Gloock (display headings) and IBM Plex Mono
 * (labels). Those font files are not bundled in the phone app, so the Android system families
 * stand in: the default sans, the system serif for headings and the system monospace for labels.
 */
export const family = {
  display: 'serif',
  mono: 'monospace',
} as const;

/** Soft card shadow, like the desktop's shadow-card. */
export const shadowCard = {
  shadowColor: '#16211B',
  shadowOpacity: 0.06,
  shadowRadius: 6,
  shadowOffset: { width: 0, height: 2 },
  elevation: 1,
} as const;

/**
 * How a project's class reads on screen, as on the desktop (ClassChip): the stored value
 * `restricted` reads Sensitive. Any other value is shown as sent, with a capital first letter.
 */
export function classificationLabel(c: string): string {
  const v = c.trim();
  switch (v.toLowerCase()) {
    case 'restricted':
      return 'Sensitive';
    case 'internal':
      return 'Internal';
    case 'public':
      return 'Public';
    default:
      return v === '' ? v : v[0].toUpperCase() + v.slice(1);
  }
}

/**
 * Classification chip colours, as the desktop's ClassChip: Sensitive is filled green, Internal
 * brass, Public slate. Text and background keep at least 4.5:1 contrast.
 */
export function classificationColors(c: string): { fg: string; bg: string; border: string } {
  switch (c.trim().toLowerCase()) {
    case 'restricted':
    case 'sensitive':
      return { fg: colors.white, bg: colors.green, border: colors.green };
    case 'confidential':
      return { fg: colors.greenDark, bg: colors.greenTint, border: '#A9C4B5' };
    case 'internal':
      return { fg: colors.brassText, bg: colors.brassSoft, border: '#D3C29C' };
    case 'public':
      return { fg: colors.slate, bg: colors.slateSoft, border: '#B9C1C6' };
    default:
      return { fg: colors.inkSoft, bg: colors.paperDeep, border: 'transparent' };
  }
}

/** Tones of the other small badges (desktop Badge). */
export type Tone = 'neutral' | 'green' | 'brass' | 'deny' | 'slate';

export const tones: Record<Tone, { fg: string; bg: string }> = {
  neutral: { fg: colors.inkSoft, bg: colors.paperDeep },
  green: { fg: colors.greenDark, bg: colors.greenTint },
  brass: { fg: colors.brassText, bg: colors.brassTint },
  deny: { fg: colors.deny, bg: colors.denyTint },
  slate: { fg: colors.slate, bg: colors.slateTint },
};

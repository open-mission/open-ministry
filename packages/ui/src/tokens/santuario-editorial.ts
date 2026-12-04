/**
 * Canonical design tokens for the "Santuário Editorial" v2 visual direction.
 * Mirrors `new-open-ministry.pen` (frames `0.0`, `1.1`, `2.1`, `ST.1`–`ST.6`)
 * and `Decisions/007 - Repaginacao Santuario Editorial.md`.
 *
 * The CSS layer lives in `packages/ui/src/styles/santuario-tokens.css`; this
 * module is the typed mirror used by components and regression tests.
 */

/** Named palette introduced by the Santuário Editorial slices. */
export const SANTUARIO_PALETTE = {
  light: {
    pergaminho: "#FBF9F5",
    alabastro: "#F3F0EA",
    cartao: "#FFFFFF",
    tinta: "#151E1B",
    tintaSuave: "#626E69",
    tintaTenue: "#858980",
    pinho: "#1F4E46",
    pinhoSuave: "#E7F2EF",
    pinhoProfundo: "#14352F",
    ouroSagrado: "#D4A843",
    ouroSuave: "#F6EDDA",
    menta: "#7FD4C0",
    heroInicio: "#16805A",
    heroFim: "#0A4A33",
    sobreHero: "#FDFBF7",
    sobreHeroTinta: "#16231A",
    ambar: "#B45309",
    ambarFundo: "#FEF3C7",
    terra: "#C2593F",
    terraFundo: "#FCECE7",
    sucesso: "#15803D",
    sucessoFundo: "#DCFCE7",
    linha: "#E7E5E0",
    esqueleto: "#EAE3D7",
    estudioFundo: "#141A18",
    estudioCard: "#1D2623",
    estudioChip: "#243530",
    estudioTinta: "#F5F2EB",
    estudioTintaSuave: "#9BA8A2",
  },
  dark: {
    pergaminho: "#0F1413",
    alabastro: "#1F2A27",
    cartao: "#171F1D",
    tinta: "#F4F1EA",
    tintaSuave: "#A3B1AC",
    tintaTenue: "#7F8C87",
    pinho: "#5EEAD4",
    pinhoSuave: "#16332D",
    pinhoProfundo: "#0D241F",
    ouroSagrado: "#E5A952",
    ouroSuave: "#3A2C12",
    menta: "#7FD4C0",
    heroInicio: "#123F31",
    heroFim: "#0A241C",
    sobreHero: "#FDFBF7",
    sobreHeroTinta: "#16231A",
    ambar: "#FBBF24",
    ambarFundo: "#422006",
    terra: "#F87171",
    terraFundo: "#3B1813",
    sucesso: "#4ADE80",
    sucessoFundo: "#052E16",
    linha: "rgb(255 255 255 / 0.12)",
    esqueleto: "#24302C",
    estudioFundo: "#0F1413",
    estudioCard: "#1A2421",
    estudioChip: "#222E2A",
    estudioTinta: "#F5F2EB",
    estudioTintaSuave: "#9BA8A2",
  },
} as const;

/** CSS custom property names emitted by `styles/santuario-tokens.css`. */
export const SANTUARIO_CSS_VARIABLES = {
  pergaminho: "--santuario-pergaminho",
  alabastro: "--santuario-alabastro",
  cartao: "--santuario-cartao",
  tinta: "--santuario-tinta",
  tintaSuave: "--santuario-tinta-suave",
  tintaTenue: "--santuario-tinta-tenue",
  pinho: "--santuario-pinho",
  pinhoSuave: "--santuario-pinho-suave",
  pinhoProfundo: "--santuario-pinho-profundo",
  ouroSagrado: "--santuario-ouro-sagrado",
  ouroSuave: "--santuario-ouro-suave",
  menta: "--santuario-menta",
  heroInicio: "--santuario-hero-inicio",
  heroFim: "--santuario-hero-fim",
  sobreHero: "--santuario-sobre-hero",
  sobreHeroTinta: "--santuario-sobre-hero-tinta",
  ambar: "--santuario-ambar",
  ambarFundo: "--santuario-ambar-fundo",
  terra: "--santuario-terra",
  terraFundo: "--santuario-terra-fundo",
  sucesso: "--santuario-sucesso",
  sucessoFundo: "--santuario-sucesso-fundo",
  linha: "--santuario-linha",
  esqueleto: "--santuario-esqueleto",
  estudioFundo: "--santuario-estudio-fundo",
  estudioCard: "--santuario-estudio-card",
  estudioChip: "--santuario-estudio-chip",
  estudioTinta: "--santuario-estudio-tinta",
  estudioTintaSuave: "--santuario-estudio-tinta-suave",
} as const;

/**
 * Typography contract: `Fraunces` para títulos editoriais, `Inter` para texto
 * de interface e `JetBrains Mono` para números, horários e código.
 */
export const SANTUARIO_TYPOGRAPHY = {
  display: "var(--santuario-fonte-display)",
  body: "var(--santuario-fonte-corpo)",
  mono: "var(--santuario-fonte-mono)",
} as const;

export type SantuarioContrastPair = {
  foreground: string;
  background: string;
  /** Minimum ratio the pair is verified against. */
  minRatio: number;
  /** Where the pair is allowed to appear. */
  usage: string;
};

/**
 * Contrast pairs verified in `DESIGN.md`. `text` requires WCAG AA 4.5:1,
 * `large` (>= 18.66px bold or >= 24px) requires 3:1 and `nonText` (icons,
 * borders, focus rings) requires 3:1.
 */
export const SANTUARIO_CONTRAST: readonly SantuarioContrastPair[] = [
  { foreground: "#151E1B", background: "#FBF9F5", minRatio: 4.5, usage: "text · pergaminho" },
  { foreground: "#626E69", background: "#FBF9F5", minRatio: 4.5, usage: "text · pergaminho" },
  { foreground: "#151E1B", background: "#F3F0EA", minRatio: 4.5, usage: "text · alabastro" },
  { foreground: "#626E69", background: "#F3F0EA", minRatio: 4.5, usage: "text · alabastro" },
  { foreground: "#FBF9F5", background: "#1F4E46", minRatio: 4.5, usage: "text · pinho" },
  { foreground: "#151E1B", background: "#D4A843", minRatio: 4.5, usage: "text · ouro sagrado" },
  { foreground: "#D4A843", background: "#151E1B", minRatio: 4.5, usage: "text · tinta" },
  { foreground: "#F4F1EA", background: "#0F1413", minRatio: 4.5, usage: "dark · text · pergaminho" },
  { foreground: "#A3B1AC", background: "#0F1413", minRatio: 4.5, usage: "dark · text · pergaminho" },
  { foreground: "#E5A952", background: "#0F1413", minRatio: 4.5, usage: "dark · text · pergaminho" },
  { foreground: "#0F1413", background: "#5EEAD4", minRatio: 4.5, usage: "dark · text · pinho" },
  { foreground: "#F5F2EB", background: "#1D2623", minRatio: 4.5, usage: "text · estudio card" },
  { foreground: "#9BA8A2", background: "#1D2623", minRatio: 4.5, usage: "text · estudio card suave" },
] as const;

/**
 * Pairs that are explicitly forbidden: gold text on a light surface does not
 * reach AA, so `--santuario-ouro-sagrado` is a fill/icon/rule token in the
 * light theme and only becomes a text token in the dark theme.
 */
export const SANTUARIO_FORBIDDEN_CONTRAST = [
  { foreground: "#D4A843", background: "#FFFFFF", ratio: 2.21 },
  { foreground: "#D4A843", background: "#FBF9F5", ratio: 2.11 },
] as const;

export const LAYOUT_METRICS = {
  sidebarExpandedWidthPx: 236,
  sidebarExpandedWidthCss: "14.75rem",
  sidebarCollapsedWidthCss: "3.5rem",
  mobileMinTouchTargetPx: 44,
  minInterfaceFontSizePx: 11,
} as const;

/**
 * @deprecated Legacy v1 palette kept untouched so screens migrated after the
 * foundation slice do not shift. New work must use `SANTUARIO_PALETTE`.
 */
export const SANTUARIO_TOKENS = {
  light: {
    background: "#FBF9F5",
    paper: "#F4EFE6",
    sidebar: "#F4F1EA",
    card: "#FFFFFF",
    border: "#E6DFD3",
    ink: "#151E1B",
    muted: "#626E69",
    pine: "#1F4E46",
    pineSoft: "#E7F2EF",
    pineDark: "#14352F",
    gold: "#D4A843",
    amber: "#B45309",
    amberBg: "#FEF3C7",
    terra: "#C2593F",
    terraBg: "#FCECE7",
    mint: "#7FD4C0",
    skeleton: "#EAE3D7",
  },
  dark: {
    background: "#0F1413",
    paper: "#171F1D",
    sidebar: "#131B19",
    card: "#171F1D",
    border: "rgba(255, 255, 255, 0.12)",
    ink: "#F4F1EA",
    muted: "#A3B1AC",
    pine: "#5EEAD4",
    pineSoft: "#16332D",
    pineDark: "#0D241F",
    gold: "#E5A952",
    amber: "#FBBF24",
    amberBg: "#422006",
    terra: "#F87171",
    terraBg: "#3B1813",
    mint: "#7FD4C0",
    skeleton: "#24302C",
  },
} as const;

/**
 * Shared microstate utility classes aligned with `ST.6` Interaction Matrix
 * (`Normal · Hover · Focus (keyboard) · Disabled · Loading · Selected / Error`).
 */
export const MICROSTATE_CLASSES = {
  focusRing:
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
  interactiveRow:
    "transition-colors hover:bg-editorial-paper/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[selected=true]:border-primary data-[selected=true]:bg-editorial-pine-soft data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50",
  loadingSurface: "pointer-events-none opacity-75 select-none",
  invalidInput:
    "aria-invalid:border-editorial-terra aria-invalid:bg-editorial-terra-bg/40 aria-invalid:text-editorial-terra",
} as const;
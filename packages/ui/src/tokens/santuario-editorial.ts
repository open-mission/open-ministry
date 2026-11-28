/**
 * Canonical design tokens for the "Santuário Editorial" v2 visual direction.
 * Mirrors `new-open-ministry.pen` (frames `0.0`, `1.1`, `2.1`, `ST.1`–`ST.6`)
 * and `Decisions/007 - Repaginacao Santuario Editorial.md`.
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

export const LAYOUT_METRICS = {
  sidebarExpandedWidthPx: 236,
  sidebarExpandedWidthCss: "14.75rem",
  sidebarCollapsedWidthCss: "3.5rem",
  mobileMinTouchTargetPx: 44,
  minInterfaceFontSizePx: 11,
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

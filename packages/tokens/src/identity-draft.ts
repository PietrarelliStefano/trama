/**
 * Identity 3.0, block I1 (docs/PIANO_IDENTITA.md): candidate values drawn on the comparison board
 * (`apps/board-demo/identita.html`). Not part of the design system yet: nothing in the apps reads this file.
 * At I2 the chosen values move into `tokens.ts` (and BRAND.md §11) and this file is deleted.
 */
import { field, font, pitchObjects, ui, type UiPalette } from "./tokens";

/** Atmosphere: a neutral graphite (dark) and a «paper» (light) instead of the blue-grey Notte/Gesso. */
export const atmosphere = {
  /** Current dark theme, as reference. */
  notte: ui.dark,
  /** Current light theme, as reference. */
  gesso: ui.light,
  /** Graphite: no blue tint, warm-neutral text; the amber stays the only loud colour. */
  grafite: {
    ...ui.dark,
    bg: "#111213",
    panel: "#18191B",
    panelGlass: "rgba(24, 25, 27, 0.92)",
    panelRaised: "#26272A",
    surface1: "#18191B",
    surface2: "#1F2023",
    surface3: "#26272A",
    rule: "#2B2C2F",
    line: "#333539",
    fieldBorder: "#6E7074",
    text: "#ECEBE6",
    textMuted: "#A9A8A2",
  },
  /** Paper: bone white, ink text, the amber as ink-brown text (BRAND §3). */
  carta: {
    ...ui.light,
    bg: "#F2EFE7",
    panel: "#FBFAF6",
    panelGlass: "rgba(251, 250, 246, 0.94)",
    panelRaised: "#ECE8DE",
    surface1: "#FBFAF6",
    surface2: "#ECE8DE",
    surface3: "#E4DFD3",
    rule: "#D9D3C5",
    line: "#CFC8B8",
    fieldBorder: "#8A8473",
    text: "#1D1C19",
    textMuted: "#5B574E",
    accentText: "#76500A",
  },
} satisfies Record<string, UiPalette>;

export type Atmosphere = keyof typeof atmosphere;

export interface PitchStyle {
  /** Grass or paper. */
  base: string;
  /** Mown stripes; none for the new styles. */
  stripe?: string;
  /** Pitch markings. */
  line: string;
  /** Line width as a multiple of the renderer's own. */
  lineWeight: number;
  /** Arrows and texts drawn on the pitch (white on dark pitches, ink on paper). */
  ink: string;
  /** Halo behind texts on the pitch. */
  halo: string;
  /** Teams A and B: fill, ring and number. «Hollow» teams use the pitch colour as fill. */
  teamA: { primary: string; secondary: string; text: string };
  teamB: { primary: string; secondary: string; text: string };
}

/** Candidate pitches (choice a). */
export const pitch = {
  /** a0 — today's pitch (`stripes`), as reference. */
  erba: {
    base: field.grass,
    stripe: field.grassStripe,
    line: field.line,
    lineWeight: 1,
    ink: "#FFFFFF",
    halo: "rgba(0, 0, 0, 0.6)",
    // As drawn today (DEFAULT_TEAMS + readableOn): the numbers on blue reach 4.0:1, and A and B are the same grey.
    teamA: { primary: field.teamA, secondary: field.teamABorder, text: pitchObjects.textDark },
    teamB: { primary: field.teamB, secondary: field.teamBBorder, text: pitchObjects.textDark },
  },
  /** a1 «notte»: Match's dark grass, no stripes, thin chalk lines, flat discs with a chalk ring. */
  notte: {
    base: field.grassDark,
    line: "rgba(232, 238, 228, 0.55)",
    lineWeight: 0.7,
    ink: "#E8EEE4",
    halo: "rgba(0, 0, 0, 0.55)",
    // A light, B dark: apart also in grey.
    teamA: { primary: "#7FB2F5", secondary: "#E8EEE4", text: "#0F1215" },
    teamB: { primary: "#D9502C", secondary: "#E8EEE4", text: "#0F1215" },
  },
  /** a2 «carta tattica», bone: ink lines, team A filled ink, team B hollow (readable printed in black). */
  cartaOsso: {
    base: "#EFEBE1",
    line: "rgba(38, 36, 32, 0.72)",
    lineWeight: 0.8,
    ink: "#26241F",
    halo: "rgba(239, 235, 225, 0.85)",
    teamA: { primary: "#1F2A44", secondary: "#1F2A44", text: "#FFFFFF" },
    teamB: { primary: "#EFEBE1", secondary: "#26241F", text: "#26241F" },
  },
  /** a2 «carta tattica», graphite: chalk lines, team A filled chalk, team B hollow. */
  cartaGrafite: {
    base: "#1C1D1F",
    line: "rgba(236, 235, 230, 0.6)",
    lineWeight: 0.8,
    ink: "#ECEBE6",
    halo: "rgba(0, 0, 0, 0.6)",
    teamA: { primary: "#ECEBE6", secondary: "#ECEBE6", text: "#111213" },
    teamB: { primary: "#1C1D1F", secondary: "#ECEBE6", text: "#ECEBE6" },
  },
  /** a3 — today's pitch desaturated: same drawing, quieter grass and teams. */
  desaturato: {
    base: "#4A6A53",
    stripe: "#4F7058",
    line: "rgba(255, 255, 255, 0.8)",
    lineWeight: 1,
    ink: "#FFFFFF",
    halo: "rgba(0, 0, 0, 0.6)",
    teamA: { primary: "#6E8FC4", secondary: "#FFFFFF", text: "#0F1215" },
    teamB: { primary: "#9A4A30", secondary: "#FFFFFF", text: "#FFFFFF" },
  },
} satisfies Record<string, PitchStyle>;

export type PitchName = keyof typeof pitch;

/** Candidate title voices (choice b). `figures` is the face of big numbers, MD days and banners. */
export const titles = {
  /** b0 — today: Barlow Condensed 800 everywhere. */
  barlow: {
    family: font.display,
    weight: 800,
    stretch: "normal",
    tracking: "0",
    opsz: null,
    figures: font.display,
    figuresStretch: "normal",
  },
  /** b1 — Inter only, its Display optical size, tight; condensed only for figures. */
  inter: {
    family: "'Inter Variable', Inter, system-ui, sans-serif",
    weight: 680,
    stretch: "normal",
    tracking: "-0.022em",
    opsz: 32,
    figures: font.display,
    figuresStretch: "normal",
  },
  /** b2 — Schibsted Grotesk: a newspaper grotesk (drawn for Schibsted's dailies), «analysis», not «sport». */
  schibsted: {
    family: "'Schibsted Grotesk Variable', Inter, system-ui, sans-serif",
    weight: 700,
    stretch: "normal",
    tracking: "-0.012em",
    opsz: null,
    figures: font.display,
    figuresStretch: "normal",
  },
  /** b3 — Archivo: one family with a width axis; normal width for titles, 62 % for figures (replaces Barlow). */
  archivo: {
    family: "'Archivo Variable', Inter, system-ui, sans-serif",
    weight: 680,
    stretch: "100%",
    tracking: "-0.01em",
    opsz: null,
    figures: "'Archivo Variable', 'Arial Narrow', sans-serif",
    figuresStretch: "62%",
  },
} as const;

export type TitleName = keyof typeof titles;

/**
 * Schematic stand-ins for the products compared in the «recognisable without logo» test, from the description
 * in docs/ROADMAP.md §5.2 (no screenshot could be saved on 03/12). Never used for Trama itself.
 */
export const reference = {
  cutbackApp: {
    bg: "#E3F4EC",
    card: "#FFFFFF",
    hero: "#1F4D3A",
    heroText: "#FFFFFF",
    accent: "#F27B22",
    text: "#18241E",
  },
  cutbackSocial: { bg: "#123826", title: "#FFFFFF", accent: "#F27B22" },
  itaktiki: {
    grass: "#3E9A45",
    stripe: "#46A64D",
    teamA: "#1E5BD8",
    teamB: "#D8262E",
    bar: "#F4F4F4",
    text: "#222222",
  },
} as const;

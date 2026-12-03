/**
 * Identity 3.0, block I1 (docs/PIANO_IDENTITA.md): the candidates drawn on the comparison board
 * (`apps/board-demo/identita.html`), kept as its record. Nothing in the apps reads this file. The values chosen on
 * 03/12 (graphite, paper, the «notte» pitch, Archivo) live in `tokens.ts` since I2 and are only referenced here.
 */
import { field, font, pitchObjects, ui, type UiPalette } from "./tokens";

/** Before identity 3.0 (tokens 2.0, 23/11): the blue-grey Notte and Gesso, kept as the board's reference. */
const before = {
  dark: {
    ...ui.dark,
    bg: "#0F1215",
    panel: "#161A1F",
    panelGlass: "rgba(22, 26, 31, 0.92)",
    panelRaised: "#232931",
    surface1: "#151A1F",
    surface2: "#1B2127",
    surface3: "#222930",
    rule: "#262D35",
    line: "#2A3139",
    fieldBorder: "#646E7A",
    text: "#E5E8EC",
    textMuted: "#A6AFB9",
  },
  light: {
    ...ui.light,
    accentText: "#8A5E0E",
    bg: "#ECEFE9",
    panel: "#FFFFFF",
    panelGlass: "rgba(255, 255, 255, 0.94)",
    panelRaised: "#F4F5F2",
    surface1: "#FFFFFF",
    surface2: "#F6F7F4",
    surface3: "#EDEFEA",
    rule: "#DDE1DA",
    line: "#D9DDD6",
    fieldBorder: "#8A938C",
    text: "#1B1F1C",
    textMuted: "#5D665F",
  },
} satisfies Record<string, UiPalette>;

/** Atmosphere: graphite (dark) and paper (light) were chosen on 03/12 and are now the themes of `ui`. */
export const atmosphere = {
  notte: before.dark,
  gesso: before.light,
  grafite: ui.dark,
  carta: ui.light,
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
    base: field.trama.grass,
    line: field.trama.line,
    lineWeight: field.trama.lineWeight,
    ink: field.trama.ink,
    halo: "rgba(0, 0, 0, 0.55)",
    teamA: { primary: field.trama.teamA, secondary: field.trama.ring, text: field.trama.teamAText },
    teamB: { primary: field.trama.teamB, secondary: field.trama.ring, text: field.trama.teamBText },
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

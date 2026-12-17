export const POLARITY_THEMES = [
  {
    id: "classic",
    name: "Classic REVTOP",
    subtitle: "Electric Blue vs Crimson Red",
    surface: "light",
    polarityA: "#007bff",
    polarityB: "#ff0000",
    polarityMix: "#7c3aed", // Violet mix of Blue + Red
    rightLabel: "Primary / Right",
    wrongLabel: "Alert / Wrong"
  },
  {
    id: "emerald_coral",
    name: "Emerald vs Coral",
    subtitle: "True Right Green vs Wrong Coral",
    surface: "light",
    polarityA: "#10b981",
    polarityB: "#ef4444",
    polarityMix: "#f59e0b", // Golden Amber bridge between Green + Coral
    rightLabel: "Right (Emerald)",
    wrongLabel: "Wrong (Coral)"
  },
  {
    id: "teal_amber",
    name: "Teal vs Amber",
    subtitle: "Correct Teal vs Caution Amber",
    surface: "light",
    polarityA: "#0d9488",
    polarityB: "#f59e0b",
    polarityMix: "#6366f1", // Indigo complement to Teal + Amber
    rightLabel: "Right (Teal)",
    wrongLabel: "Wrong (Amber)"
  },
  {
    id: "indigo_magenta",
    name: "Indigo vs Magenta",
    subtitle: "Deep Indigo vs Vivid Rose",
    surface: "light",
    polarityA: "#4f46e5",
    polarityB: "#e11d48",
    polarityMix: "#06b6d4", // Cyan bridge distinct from Indigo + Magenta
    rightLabel: "Right (Indigo)",
    wrongLabel: "Wrong (Magenta)"
  },
  {
    id: "light",
    name: "Minimal Slate",
    subtitle: "Soft Background + Blue/Red Polarity",
    surface: "light",
    polarityA: "#2563eb",
    polarityB: "#dc2626",
    polarityMix: "#8b5cf6", // Purple mix of Cobalt + Crimson
    rightLabel: "Right (Cobalt)",
    wrongLabel: "Wrong (Crimson)"
  },
  {
    id: "dark",
    name: "Midnight Neon",
    subtitle: "Dark Mode + Cyan vs Rose Polarity",
    surface: "dark",
    polarityA: "#38bdf8",
    polarityB: "#fb7185",
    polarityMix: "#a855f7", // Neon Violet mix of Cyan + Rose
    rightLabel: "Right (Cyan)",
    wrongLabel: "Wrong (Rose)"
  },
  {
    id: "dark_emerald",
    name: "Obsidian Matrix",
    subtitle: "Dark Mode + Mint Right vs Red Wrong",
    surface: "dark",
    polarityA: "#34d399",
    polarityB: "#f87171",
    polarityMix: "#fbbf24", // Warm Gold bridge between Mint + Ruby
    rightLabel: "Right (Mint)",
    wrongLabel: "Wrong (Ruby)"
  }
];

export const FERRIS_DIVISION_OPTIONS = [2, 3, 4, 5, 6, 7, 8];

export function getThemeDefinition(themeId) {
  return POLARITY_THEMES.find((t) => t.id === themeId) || POLARITY_THEMES[0];
}

/**
 * Return the ordered slice colors for 2..8 divisions.
 * Even divisions alternate polarityA / polarityB;
 * odd divisions insert the theme's polarityMix color on the final wedge
 * so no two adjacent wedges share the same color.
 */
export function getFerrisSliceColors(divisions = 2, themeOrDef) {
  const def =
    typeof themeOrDef === "string"
      ? getThemeDefinition(themeOrDef)
      : themeOrDef || POLARITY_THEMES[0];
  const count = Math.min(Math.max(Number(divisions) || 2, 2), 8);
  const colors = [];

  for (let i = 0; i < count; i += 1) {
    if (count % 2 === 1 && i === count - 1) {
      colors.push(def.polarityMix);
    } else {
      colors.push(i % 2 === 0 ? def.polarityA : def.polarityB);
    }
  }
  return colors;
}

/**
 * Build a conic-gradient preview string (used on small theme swatch icons).
 */
export function buildFerrisGradient(divisions = 2, polarityA, polarityB, polarityMix = "#7c3aed") {
  const colors = getFerrisSliceColors(divisions, {
    polarityA,
    polarityB,
    polarityMix
  });
  const step = 360 / colors.length;
  const stops = colors.map((color, i) => {
    const start = (i * step).toFixed(2);
    const end = ((i + 1) * step).toFixed(2);
    return `${color} ${start}deg ${end}deg`;
  });

  return `conic-gradient(from 0deg, ${stops.join(", ")})`;
}

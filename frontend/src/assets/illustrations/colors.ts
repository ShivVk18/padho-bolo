import tokens from "@contracts/design-tokens.json";

/** Illustration palette: Part E tokens plus a few warm skin / hair tones. */
export const ill = {
  ...tokens.color,
  skinMother: "#B9774F",
  skinMotherShade: "#A3653F",
  skinChild: "#C98A5E",
  skinChildShade: "#B27650",
  hair: "#2B2235",
  bindi: "#C2185B",
  sareeDeep: "#D97706",
  white: "#FFFFFF",
} as const;

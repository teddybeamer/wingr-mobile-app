// Values come from the "Wingr" Figma variables plus the raw fills the redesign
// uses without a variable. Greys are Tailwind's neutral scale; the accents are
// Tailwind colours. Only tokens the app uses are listed.
export const colors = {
  background: "#080808",
  primaryBlue: "#1970FD",
  // Figma "base/white".
  white: "#FFFFFF",

  neutral50: "#FAFAFA",
  neutral100: "#F5F5F5",
  neutral200: "#E5E5E5",
  neutral300: "#D4D4D4",
  neutral400: "#A3A3A3",
  neutral500: "#737373",
  neutral600: "#525252",
  neutral700: "#404040",
  neutral800: "#262626",
  neutral900: "#171717",
  neutral950: "#0A0A0A",

  blue100: "#DBEAFE",
  blue200: "#BFDBFE",
  blue300: "#93C5FD",
  blue400: "#60A5FA",
  blue500: "#3B82F6",
  blue600: "#2563EB",
  blue700: "#1D4ED8",
  blue800: "#1E40AF",
  blue900: "#1E3A8A",

  indigo50: "#EEF2FF",
  indigo100: "#E0E7FF",
  indigo300: "#A5B4FC",
  indigo400: "#818CF8",
  indigo600: "#4F46E5",
  indigo700: "#4338CA",
  indigo900: "#312E81",
  indigo950: "#1E1B4B",

  amber400: "#FBBF24",
  amber500: "#F59E0B",
  amber600: "#D97706",
  amber900: "#78350F",

  teal400: "#2DD4BF",
  teal500: "#14B8A6",
  teal600: "#0D9488",
  teal900: "#134E4A",

  stone300: "#D6D3D1",

  green200: "#BBF7D0",
  green500: "#22C55E",

  red100: "#FEE2E2",
  red200: "#FECACA",
  red400: "#F87171",
  red500: "#EF4444",
  red900: "#7F1D1D",
} as const;

// Fills the design uses as raw rgba values rather than variables.
export const surfaces = {
  // Layer behind the dialogs: neutral/900 at 30%, on top of a background blur.
  dialogBackdrop: "rgba(23, 23, 23, 0.3)",
  cardShadow: "rgba(0, 0, 0, 0.25)",
  // Selected row in the Choose Tone sheet: blue/950 at 50 %.
  toneSelected: "rgba(23, 37, 84, 0.5)",
  iconChip: "rgba(23, 23, 23, 0.8)",
  vibeCheckBorder: "rgba(49, 46, 129, 0.5)",
  // Popup card: neutral/100.
  dialog: "#F5F5F5",
} as const;

export type ColorToken = keyof typeof colors;

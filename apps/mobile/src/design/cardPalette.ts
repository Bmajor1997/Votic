/**
 * Solid card colors for the native Home Screen and Lock Screen widgets (through widgetDesign and widgetSnapshot)
 * and for the onboarding screen that previews those widgets. The app's own screens don't use these: they use the
 * theme's navy `featured` token for the one featured card and neutral surfaces for everything else. The widgets'
 * green "activity" card stays here only because the widgets are kept as they are.
 */
export const darkCards = {
  chapter: {
    surface: "#17345B",
    border: "#365986",
    ink: "#EDF4FF",
    detail: "#C1D3EE",
    art: "#294D7C",
    strong: "#91B8FF",
    onStrong: "#132C50",
  },
  activity: {
    surface: "#205B53",
    border: "#477D72",
    ink: "#F2FCF9",
    detail: "#C9EAE3",
    art: "#306E63",
    strong: "#9DDACB",
    onStrong: "#153E32",
  },
  notes: {
    surface: "#C9BEDC",
    border: "#9E8BB8",
    ink: "#362747",
    detail: "#493654",
    art: "#BCAED1",
    strong: "#624578",
    onStrong: "#FAF5FF",
  },
  pdf: {
    surface: "#512B30",
    border: "#70505B",
    ink: "#FFECEF",
    detail: "#E6C2C9",
    art: "#663B43",
    strong: "#F3B4BD",
    onStrong: "#572731",
  },
  slides: {
    surface: "#573820",
    border: "#705641",
    ink: "#FFF0DE",
    detail: "#E4CBB4",
    art: "#67472D",
    strong: "#ECC092",
    onStrong: "#4B321D",
  },
  book: {
    surface: "#332C54",
    border: "#515177",
    ink: "#EFEEFF",
    detail: "#C9C6E9",
    art: "#49416C",
    strong: "#BEB6F2",
    onStrong: "#302855",
  },
  text: {
    surface: "#213A45",
    border: "#405E6B",
    ink: "#E5F5FA",
    detail: "#BCD7E1",
    art: "#345462",
    strong: "#98CEDF",
    onStrong: "#213F4B",
  },
} as const;

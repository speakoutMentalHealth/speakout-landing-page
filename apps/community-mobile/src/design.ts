/** SpeakOut Community — semantic palette and responsive presentation. */
export const colors = {
  navy: '#0B2545', deep: '#071B35', blue: '#0A59A8', ink: '#112B48',
  paper: '#F2F6FA', white: '#FFFFFF', muted: '#50647A', line: '#DCE5EF',
  gold: '#F7C05C', softGold: '#FFF2D9', green: '#166650', softGreen: '#E5F4ED',
  softBlue: '#E8F1FA', lavender: '#EBE7F7', plum: '#5C478D', error: '#A12E25',
} as const;

export const layoutFor = (width: number, fontScale = 1) => {
  const rail = width >= 900 && fontScale < 1.5;
  const available = width - (rail ? 228 : 0);
  return {
    rail,
    wideHero: available >= 660 && fontScale < 1.4,
    columns: (available < 355 || fontScale >= 1.4 ? 1 : available >= 860 ? 3 : 2) as 1 | 2 | 3,
    homeColumns: (available < 355 || fontScale >= 1.4 ? 1 : available >= 900 ? 4 : 2) as 1 | 2 | 4,
    gutter: available >= 660 ? 26 : 18,
  };
};

export const zoneTheme = {
  Welcome: { tint: colors.softGold, accent: '#785016' },
  Learning: { tint: colors.softBlue, accent: colors.blue },
  'Care & wellbeing': { tint: colors.softGreen, accent: colors.green },
  Community: { tint: colors.lavender, accent: colors.plum },
} as const;

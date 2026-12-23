// Use the usable window, including in split screen and with large system fonts.
export function measureLayout(width: number, height: number, scale: number, sideInset = 0) {
  const usable = Math.max(1, width - 2 * sideInset);
  const wide = usable >= 680;
  const margin = wide ? 28 : usable < 360 ? 12 : 16;
  const content = Math.max(1, Math.min(1180, usable - 2 * margin));
  const edge = (width - content) / 2;
  const gap = wide ? 14 : 10;
  const minWidth = (wide ? 128 : 100) * Math.min(1.5, Math.max(1, scale));
  const columns = Math.max(1, Math.floor((content + gap) / (minWidth + gap)));
  const card = Math.floor((content - gap * (columns - 1)) / columns);
  const rail = Math.min(180, Math.max(104, Math.round(content / (wide ? 5 : 2.95))));
  const hero = Math.round(Math.max(236, Math.min(wide ? 415 : 366, content * 0.96, height * 0.45)));
  return { width, height, wide, edge, content, gap, columns, card, rail, hero, scale };
}

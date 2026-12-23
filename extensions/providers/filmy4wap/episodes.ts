import type { Episode, ProviderContext } from '../../../src/types';
import { loadPage, localLink, sitePath } from './site';

export function parseEpisodes($: any, origin: string, path: string): Episode[] {
  const episodes: Episode[] = [];
  const seen = new Set<string>();
  const heading = $('h1.page-title').first().text() || $('title').text();
  const seasonPattern = /\b(?:season|s)[\s-]*(\d{1,2})/i;
  const season = Number((heading.match(seasonPattern) || path.match(seasonPattern))?.[1] || 1);
  $('.page-body a[href]').each((_: number, el: any) => {
    const title = $(el).text().replace(/\s+/g, ' ').trim();
    const match = title.match(/(?:\b(?:episode|ep)\.?\s*[-:]?\s*|\bs\d{1,2}\s*e)(\d{1,3})\b/i);
    if (!match) return;
    const link = localLink($(el).attr('href') || '', origin);
    if (!link || sitePath(link) === path || /\/(category|tag)\//i.test(link)) return;
    const epSeason = Number(title.match(seasonPattern)?.[1] || season);
    const episode = Number(match[1]);
    const key = epSeason + '-' + episode;
    if (seen.has(key)) return;
    seen.add(key);
    episodes.push({ title, link, season: epSeason, episode });
  });
  // A range in the heading describes one combined file, not separate URLs.
  const pack = heading.match(/\bs\d{1,2}\s*e(\d{1,3})\s*(?:to?|[-–])\s*e?(\d{1,3})\b/i);
  if (!episodes.length && pack && $('.page-body a[href*="linkshub."]').length) {
    episodes.push({
      title: `Episodes ${Number(pack[1])}–${Number(pack[2])} (one file)`,
      link: origin + path,
      episode: Number(pack[1]),
      season,
    });
  }
  return episodes.sort((a, b) => (a.season! - b.season!) || (a.episode - b.episode));
}

export async function getEpisodes({ link }: { link: string }, ctx: ProviderContext) {
  return loadPage(link, ctx, ($, origin) => parseEpisodes($, origin, sitePath(link)));
}


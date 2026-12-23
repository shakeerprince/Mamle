import type { ProviderContext } from '../../../src/types';
import { parseEpisodes } from './episodes';
import { absolute, loadPage, sitePath } from './site';

export async function getMeta({ link }: { link: string }, ctx: ProviderContext) {
  return loadPage(link, ctx, ($, origin) => {
    if (!$('.page-body').length) throw new Error('Filmy4wap title details are missing.');
    const title =
      $('h1.page-title .material-text').first().text().replace(/\s+/g, ' ').trim() ||
      $('h1.page-title').first().text().replace(/\s+/g, ' ').trim() ||
      $('meta[property="og:title"]').attr('content') ||
      $('title').text().trim();

    const image = absolute(
      $('.page-body img').first().attr('data-src') ||
        $('.page-body img').first().attr('src') ||
        $('meta[property="og:image"]').attr('content') ||
        '',
      origin,
    );

    const infoMap: Record<string, string> = {};
    $('.movie-info-row').each((_: number, el: any) => {
      const label = $(el)
        .find('.movie-info-label')
        .text()
        .replace(':', '')
        .trim()
        .toLowerCase();
      const value = $(el).find('.movie-info-value').text().trim();
      if (label && value) {
        infoMap[label] = value;
      }
    });

    const synopsis =
      $('.movie-info-storyline .movie-info-value').text().replace(/\s+/g, ' ').trim() ||
      $('meta[property="og:description"]').attr('content') ||
      '';

    const genresRaw = infoMap['genres'] || infoMap['genre'] || '';
    const genre = genresRaw
      ? genresRaw
          .split(/[|,]/)
          .map((g: string) => g.trim())
          .filter(Boolean)
      : [];

    if (genre.length === 0) {
      $('.page-meta a[href*="/category/"]').each((_: number, el: any) => {
        const tag = $(el).find('.material-text').text().trim() || $(el).text().trim();
        if (tag && tag.length < 30) genre.push(tag);
      });
    }

    const releaseDate = infoMap['release date'] || infoMap['released date'] || '';
    const yearMatch = (releaseDate || title).match(/\b(19|20)\d{2}\b/);
    const year = yearMatch ? yearMatch[0] : undefined;

    const lowerTitle = title.toLowerCase();
    const episodes = parseEpisodes($, origin, sitePath(link));
    const isSeries =
      episodes.length > 0 ||
      Boolean(infoMap['series']) ||
      lowerTitle.includes('web series') ||
      lowerTitle.includes('season') ||
      /\bs\d{2}e\d{2}/i.test(title);

    return {
      title,
      synopsis,
      image,
      type: isSeries ? 'series' : 'movie',
      year,
      language: infoMap['language'] || infoMap['languages'],
      quality: infoMap['quality'],
      genre: genre.slice(0, 6),
      linkList: episodes.length
        ? [{ title: 'Episodes', episodesLink: origin + sitePath(link) }]
        : undefined,
    };
  });
}


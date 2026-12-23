// ============================================================
// Filmy4wap Provider — Posts (Listings + Search)
// Verified selectors for wp-theme-9xfilms (.thumb cards)
// ============================================================

import type { ProviderContext } from '../../../src/types';
import { absolute, loadPage, localLink, sitePath } from './site';

function parseThumbCards($: any, origin: string): any[] {
  const posts: any[] = [];
  const seen = new Set<string>();

  $('.thumb').each((_: number, el: any) => {
    const $el = $(el);
    const linkEl = $el.find('figcaption a').first();
    const fallbackLinkEl = $el.find('a').first();

    const link = localLink(
      linkEl.attr('href') || fallbackLinkEl.attr('href') || '', origin,
    );
    if (!link) return;

    if (
      seen.has(link) ||
      link.includes('/category/') ||
      link.includes('/tag/')
    ) {
      return;
    }

    const imgEl = $el.find('figure img, img').first();
    const rawTitle =
      $el.find('figcaption p').text() ||
      linkEl.text() ||
      imgEl.attr('alt') ||
      imgEl.attr('title') ||
      '';

    const title = rawTitle.replace(/\s+/g, ' ').trim();
    if (!title) return;

    const image = absolute(
      imgEl.attr('data-src') ||
        imgEl.attr('data-lazy-src') ||
        imgEl.attr('src') ||
        '', origin,
    );

    const qualityMatch = title.match(
      /\b(2160p|4K|1080p|720p|480p|HDRip|WEB-DL|WEBRip|BluRay)\b/i,
    );

    const lower = title.toLowerCase();
    const isSeries =
      lower.includes('series') ||
      lower.includes('season') ||
      /\bs\d{1,2}\s*e\d{1,3}/i.test(title) ||
      lower.includes('episode');

    seen.add(link);
    posts.push({
      title,
      link,
      image,
      quality: qualityMatch ? qualityMatch[1].toUpperCase() : undefined,
      type: isSeries ? 'series' : 'movie',
    });
  });

  return posts;
}


export async function getPosts(
  { filter, page }: { filter: string; page: number },
  ctx: ProviderContext,
): Promise<any[]> {
  let path = sitePath(filter || '/');
  if (page > 1) path = path.replace(/\/?$/, '/') + 'page/' + page + '/';
  return loadPage(path, ctx, ($, origin) => {
    const posts = parseThumbCards($, origin);
    if (!posts.length && page === 1) {
      throw new Error('Filmy4wap returned no readable catalog cards.');
    }
    return posts;
  }, page > 1 ? [] : undefined);
}

export async function getSearchPosts(
  { searchQuery, page }: { searchQuery: string; page: number },
  ctx: ProviderContext,
): Promise<any[]> {
  const path = '/?s=' + encodeURIComponent(searchQuery) + (page > 1 ? '&paged=' + page : '');
  return loadPage(path, ctx, parseThumbCards, page > 1 ? [] : undefined);
}


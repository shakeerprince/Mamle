import { BASE_URL, MIRRORS } from './catalog';
import type { ProviderContext } from '../../../src/types';

// Only follow the provider's own HTTPS domain moves. Never learn a mirror
// from an ad, an arbitrary saved URL, a block page or an empty search.
const SITE = /^https:\/\/1filmy4wap\.[a-z]{2,24}(?=\/|$)/i;
let preferred = BASE_URL;

export function sitePath(input: string): string {
  const path = input.replace(SITE, '') || '/';
  if (!/^\/(?!\/)/.test(path) || /[\\\r\n]/.test(path)) {
    throw new Error('Filmy4wap received an invalid page link.');
  }
  return path.split('#')[0];
}

export function absolute(raw: string, origin: string): string {
  const url = raw.trim();
  if (!url || /^(?:#|javascript:|data:|mailto:)/i.test(url)) return '';
  if (url.startsWith('//')) return 'https:' + url;
  if (/^https?:\/\//i.test(url)) return url;
  return origin + (url.startsWith('/') ? '' : '/') + url;
}

export function localLink(raw: string, origin: string): string {
  const link = absolute(raw, origin);
  return SITE.test(link) ? origin + sitePath(link) : '';
}

function failure(err: any): string {
  const message = String(err?.message || '');
  if (err?.response?.status) return 'HTTP ' + err.response.status;
  if (/timeout|timed out|ECONNABORTED|ETIMEDOUT/i.test(message + err?.code)) {
    return 'connection timed out';
  }
  if (/ENOTFOUND|EAI_AGAIN|UnknownHost|resolve host/i.test(message + err?.code)) {
    return 'DNS lookup failed';
  }
  if (/certificate|SSL|TLS/i.test(message)) return 'TLS connection failed';
  return 'network or DNS unavailable';
}

export async function loadPage<T>(
  input: string,
  ctx: ProviderContext,
  parse: ($: any, origin: string) => T,
  endOfList?: T,
): Promise<T> {
  const path = sitePath(input);
  const reasons: string[] = [];
  // A former domain can redirect to the same server. Bound total attempts
  // even when all six home sections are requested at once.
  const origins = Array.from(new Set([preferred, ...MIRRORS])).slice(0, 2);
  for (const origin of origins) {
    let res;
    try {
      res = await ctx.axios.get(origin + path, {
        headers: { ...ctx.commonHeaders, Referer: origin + '/' },
        timeout: 4500,
        responseType: 'text',
        validateStatus: () => true,
      });
    } catch (err) {
      reasons.push(failure(err));
      continue;
    }
    const finalUrl = res.request?.responseURL || res.request?.res?.responseUrl || origin;
    const final = finalUrl.match(SITE)?.[0];
    const html = typeof res.data === 'string' ? res.data : '';
    if (res.headers?.['cf-mitigated'] === 'challenge' ||
        /<title[^>]*>\s*(?:just a moment|attention required)|cf-chl-widget/i.test(html)) {
      reasons.push('Cloudflare verification required');
    } else if (/department of telecommunications|site has been blocked|website has been blocked/i.test(html) || res.status === 451) {
      reasons.push('network block page');
    } else if (!final) {
      reasons.push('unexpected site redirect');
    } else if (res.status === 404) {
      if (endOfList !== undefined) return endOfList;
      throw new Error('Filmy4wap page not found (HTTP 404).');
    } else if (res.status && res.status !== 200) {
      reasons.push('HTTP ' + res.status);
    } else if (!html.trim()) {
      reasons.push('empty response');
    } else {
      const $ = ctx.cheerio.load(html);
      const hasCards = $('.thumb a[href]').length > 0;
      const hasBody = $('.page-body').length > 0;
      if (!hasCards && !hasBody && !$('.no-results, .nothing-found, body.search-no-results').length &&
          !/nothing found|no (?:posts|results) found/i.test($('body').text())) {
        reasons.push('unrecognized page layout');
        continue;
      }
      const value = parse($, final);
      if (hasCards || hasBody) preferred = final;
      return value;
    }
  }
  throw new Error('Filmy4wap unavailable (' + Array.from(new Set(reasons)).join(', ') +
    '). Check your connection or Private DNS and retry.');
}


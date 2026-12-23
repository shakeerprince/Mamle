// ============================================================
// Built-in Stream Extractors
// Resolves hoster/locker URLs into direct playable MP4 / HLS links
// ============================================================

import axios from 'axios';
import * as cheerio from 'cheerio';
import type { Stream } from '../../types';

const UA =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

/**
 * Extract scheme + host origin without relying on Node/Web URL.origin
 * (which throws unimplemented on React Native's URL polyfill).
 */
function getOrigin(url: string): string {
  const match = url.match(/^(https?:\/\/[^/?#]+)/i);
  return match ? match[1] : '';
}

/**
 * Read final redirected URL across both React Native XHR and Node adapters.
 */
function getFinalUrl(response: any, fallbackUrl: string): string {
  return (
    response?.request?.responseURL ||
    response?.request?.res?.responseUrl ||
    fallbackUrl
  );
}

/**
 * Safely parse Set-Cookie headers whether provided as string[] (Node) or string (RN XHR).
 */
function extractCookies(headers: Record<string, any> | undefined): string {
  const raw = headers?.['set-cookie'];
  if (!raw) return '';
  if (Array.isArray(raw)) {
    return raw.map((c: string) => c.split(';')[0]).join('; ');
  }
  if (typeof raw === 'string') {
    // Strip comma inside Expires=Wed, 25 Nov... and grab key=value cookie pairs
    const stripped = raw.replace(/\bExpires=[^;]+/gi, '');
    return stripped
      .split(/,\s*(?=[^;,=\s]+=[^;,]+)/)
      .map((part) => part.split(';')[0].trim())
      .filter((kv) => kv.includes('='))
      .join('; ');
  }
  return '';
}

/**
 * Base interface all extractors implement.
 */
export interface Extractor {
  name: string;
  /** Host patterns this extractor handles */
  hostPatterns: RegExp[];
  /** Attempt to extract direct stream URLs from an embed/host page URL */
  extract: (url: string, referer?: string) => Promise<Stream[]>;
}

const DIRECT_MEDIA_REGEX = /^https?:\/\/[^?#]+\.(mp4|mkv|webm|m3u8|mpd)(\?|$|#)/i;

export function isDirectMediaUrl(url: string): boolean {
  return (
    DIRECT_MEDIA_REGEX.test(url) ||
    url.includes('.workers.dev/dl/') ||
    url.includes('.workers.dev/file/') ||
    url.includes('pixeldrain.com/api/file/') ||
    url.includes('/get_video?')
  );
}

export function detectStreamType(url: string): 'mp4' | 'hls' | 'dash' {
  if (/\.m3u8(\?|$)/i.test(url)) return 'hls';
  if (/\.mpd(\?|$)/i.test(url)) return 'dash';
  return 'mp4';
}

// ---- Generic MP4 / MKV Extractor ----

const genericMP4Extractor: Extractor = {
  name: 'DirectVideo',
  hostPatterns: [/^https?:\/\/[^?#]+\.(?:mp4|mkv|webm)(?:[?#]|$)/i],
  extract: async (url: string, referer?: string): Promise<Stream[]> => {
    return [
      {
        server: 'Direct Video',
        url,
        type: 'mp4',
        isDownloadable: true,
        headers: referer ? { Referer: referer } : undefined,
      },
    ];
  },
};

// ---- Generic HLS/M3U8 Extractor ----

const genericHLSExtractor: Extractor = {
  name: 'DirectHLS',
  hostPatterns: [/^https?:\/\/[^?#]+\.m3u8(?:[?#]|$)/i],
  extract: async (url: string, referer?: string): Promise<Stream[]> => {
    return [
      {
        server: 'HLS Stream',
        url,
        type: 'hls',
        isDownloadable: false,
        headers: referer ? { Referer: referer } : undefined,
      },
    ];
  },
};

// ---- GKYFileHost Extractor (Direct MP4/MKV via Cloudflare Workers) ----

const gkyExtractor: Extractor = {
  name: 'GKYFileHost',
  hostPatterns: [/^https?:\/\/(?:[\w-]+\.)*(?:gkyfilehost|gkycdn)\.[a-z]+\//i],
  extract: async (url: string, referer?: string): Promise<Stream[]> => {
    try {
      const pageRes = await axios.get(url, {
        headers: {
          'User-Agent': UA,
          Referer: referer || url,
        },
        timeout: 5000,
        maxRedirects: 5,
      });

      const finalUrl = getFinalUrl(pageRes, url);
      if (!gkyExtractor.hostPatterns.some(p => p.test(finalUrl))) return [];
      // Current GKY pages can require interactive verification.
      if (/id=["']captchaHint["']|class=["']cf-turnstile/i.test(String(pageRes.data))) return [];
      const origin = getOrigin(finalUrl);
      const idMatch = finalUrl.match(/\/(?:file|fast-dl|cdl)\/([^/?#]+)/i);
      if (!origin || !idMatch) return [];

      const id = idMatch[1];
      const cookies = extractCookies(pageRes.headers);

      const servers: Array<{ key: 'cloud' | 'gky'; label: string }> = [
        { key: 'cloud', label: 'GKY Cloud DL' },
        { key: 'gky', label: 'GKY Direct DL' },
      ];

      const results = await Promise.all(
        servers.map((srv) => {
          const apiUrl = `${origin}/fast-dl/${id}?id=${encodeURIComponent(id)}&generate=1&server=${srv.key}`;
          return axios
            .get(apiUrl, {
              headers: {
                'User-Agent': UA,
                Accept: 'application/json',
                Referer: `${origin}/fast-dl/${id}`,
                ...(cookies ? { Cookie: cookies } : {}),
              },
              timeout: 5500,
            })
            .then((res): Stream | null => {
              if (res.data?.link) {
                return {
                  server: srv.label,
                  url: res.data.link as string,
                  type: 'mp4',
                  isDownloadable: true,
                  headers: { 'User-Agent': UA },
                };
              }
              return null;
            })
            .catch(() => null);
        }),
      );

      return results.filter((s): s is Stream => s !== null);
    } catch (error: any) {
      console.warn('[GKYFileHost] Extraction failed:', error?.message || error);
      return [];
    }
  },
};

// ---- LinksHub Locker Extractor ----

const linksHubExtractor: Extractor = {
  name: 'LinksHub',
  hostPatterns: [/^https?:\/\/(?:cdn\.)?linkshub\.world\/view\//i],
  extract: async (url: string, referer?: string): Promise<Stream[]> => {
    try {
      const getRes = await axios.get(url, {
        headers: {
          'User-Agent': UA,
          Referer: referer || url,
        },
        timeout: 5000,
      });

      const finalUrl = getFinalUrl(getRes, url);
      if (!linksHubExtractor.hostPatterns.some(p => p.test(finalUrl))) return [];
      const cookies = extractCookies(getRes.headers);
      const $g = cheerio.load(getRes.data);
      const formParts: string[] = [];
      const form = $g('form[method="post" i]').first();
      form.find('input[name]').each((_, el) => {
        const name = $g(el).attr('name');
        const val = $g(el).attr('value') || '';
        if (name) {
          formParts.push(
            `${encodeURIComponent(name)}=${encodeURIComponent(val)}`,
          );
        }
      });

      const origin = getOrigin(finalUrl);
      const postRes = form.length ? await axios.post(finalUrl, formParts.join('&'), {
        headers: {
          'User-Agent': UA,
          Referer: finalUrl,
          ...(origin ? { Origin: origin } : {}),
          'Content-Type': 'application/x-www-form-urlencoded',
          ...(cookies ? { Cookie: cookies } : {}),
        },
        timeout: 5000,
      }) : getRes;

      const $p = cheerio.load(postRes.data);
      const unlockedUrls: string[] = [];

      $p('.view-well a[href]').each((_, el) => {
        const href = $p(el).attr('href')?.trim() || '';
        if (
          href.startsWith('http') &&
          !href.includes('ibb.co') &&
          !href.includes('postimg') &&
          !href.includes('imageflix') &&
          !href.includes('telegram.') &&
          !href.includes('t.me/')
        ) {
          unlockedUrls.push(href);
        }
      });

      // Only run supported fast extractors in parallel to keep latency low
      const supportedUrls = Array.from(new Set(unlockedUrls)).filter((u) => {
        const ext = findExtractor(u);
        return ext ? ext.name !== 'LinksHub' : isDirectMediaUrl(u);
      });

      const extracted = await Promise.all(
        supportedUrls.map((u) =>
          extractStreams(u, finalUrl, true).catch(() => [] as Stream[]),
        ),
      );

      const resolvedStreams: Stream[] = [];
      for (const list of extracted) {
        resolvedStreams.push(...list);
      }

      return resolvedStreams;
    } catch (error: any) {
      console.warn('[LinksHub] Extraction failed:', error?.message || error);
      return [];
    }
  },
};

// ---- StreamTape Extractor ----

const streamTapeExtractor: Extractor = {
  name: 'StreamTape',
  hostPatterns: [
    /^https?:\/\/(?:www\.)?(?:streamtape|strcloud|watchadsontape)\.[a-z]+\/(?:v|e)\//i,
  ],
  extract: async (url: string, referer?: string): Promise<Stream[]> => {
    try {
      const response = await axios.get(url, {
        headers: {
          'User-Agent': UA,
          Referer: referer || url,
        },
        // Short timeout so ISP-blocked regions don't delay fast mirrors like GKY
        timeout: 6500,
      });

      const html: string = response.data;
      const match = html.match(
        /getElementById\(['"](?:no)?robotlink['"]\)\.innerHTML\s*=\s*['"]([^'"]+)['"]\s*\+\s*\(['"]([^'"]+)['"]\)\.substring\((\d+)\)(?:\.substring\((\d+)\))?/,
      );

      if (match) {
        let suffix = match[2].substring(parseInt(match[3], 10));
        if (match[4]) {
          suffix = suffix.substring(parseInt(match[4], 10));
        }
        const target = match[1] + suffix;
        const videoUrl = (target.startsWith('//') ? 'https:' : '') + target + '&stream=1';
        if (!/^https:\/\/(?:www\.)?(?:streamtape|strcloud|watchadsontape)\.[a-z]+\/get_video\?/i.test(videoUrl)) return [];
        return [
          {
            server: 'StreamTape',
            url: videoUrl,
            type: 'mp4',
            isDownloadable: true,
            headers: { 'User-Agent': UA, Referer: url },
          },
        ];
      }

      return [];
    } catch (error: any) {
      console.warn('[StreamTape] Extraction failed:', error?.message || error);
      return [];
    }
  },
};

// ---- Pixeldrain Extractor ----

const pixeldrainExtractor: Extractor = {
  name: 'Pixeldrain',
  hostPatterns: [/^https?:\/\/(?:www\.)?pixeldrain\.(com|dev)\/(?:u|file)\//i],
  extract: async (url: string): Promise<Stream[]> => {
    const match = url.match(/pixeldrain\.(?:com|dev)\/(?:u|file)\/([a-zA-Z0-9]+)/i);
    if (!match) return [];
    const fileId = match[1];
    return [
      {
        server: 'Pixeldrain',
        url: `https://pixeldrain.com/api/file/${fileId}`,
        type: 'mp4',
        isDownloadable: true,
        headers: { 'User-Agent': UA },
      },
    ];
  },
};

// ---- HubCloud Extractor ----

const hubCloudExtractor: Extractor = {
  name: 'HubCloud',
  hostPatterns: [/^https?:\/\/(?:[\w-]+\.)*(?:hubcloud|hubdrive|hubcdn)\.[a-z]+\//i],
  extract: async (url: string, referer?: string): Promise<Stream[]> => {
    try {
      const response = await axios.get(url, {
        headers: {
          'User-Agent': UA,
          Referer: referer || url,
        },
        maxRedirects: 5,
        timeout: 12000,
      });

      const $ = cheerio.load(response.data);
      const streams: Stream[] = [];

      $('a[href]').each((_, el) => {
        const href = $(el).attr('href') || '';
        const text = $(el).text().trim();
        if (
          href.match(/\.(mp4|mkv|m3u8)/i) ||
          (href.startsWith('http') &&
            text.match(/(fsl|10gbps|instant|direct|pixeldrain)/i))
        ) {
          streams.push({
            server: `HubCloud - ${text || 'Server'}`,
            url: href,
            type: detectStreamType(href),
            isDownloadable: !/\.m3u8/i.test(href),
            headers: { Referer: url, 'User-Agent': UA },
          });
        }
      });

      const scripts = $('script')
        .map((_, el) => $(el).html())
        .get()
        .join('\n');

      const m3u8Match = scripts.match(/['"]([^'"]*\.m3u8[^'"]*)['"]/);
      if (m3u8Match) {
        streams.push({
          server: 'HubCloud HLS',
          url: m3u8Match[1],
          type: 'hls',
          headers: { Referer: url },
        });
      }

      const mp4Match = scripts.match(/['"]([^'"]*\.mp4[^'"]*)['"]/);
      if (mp4Match) {
        streams.push({
          server: 'HubCloud MP4',
          url: mp4Match[1],
          type: 'mp4',
          isDownloadable: true,
          headers: { Referer: url },
        });
      }

      return streams;
    } catch (error: any) {
      console.warn('[HubCloud] Extraction failed:', error?.message || error);
      return [];
    }
  },
};

// ---- GDFlix Extractor ----

const gdflixExtractor: Extractor = {
  name: 'GDFlix',
  hostPatterns: [/^https?:\/\/(?:[\w-]+\.)*(?:gdflix|gdbot)\.[a-z]+\//i],
  extract: async (url: string, referer?: string): Promise<Stream[]> => {
    try {
      const response = await axios.get(url, {
        headers: {
          'User-Agent': UA,
          Referer: referer || url,
        },
        maxRedirects: 5,
        timeout: 12000,
      });

      const $ = cheerio.load(response.data);
      const streams: Stream[] = [];

      $('a.btn, a[class*="download"], a[class*="btn"]').each((_, el) => {
        const href = $(el).attr('href') || '';
        const text = $(el).text().trim();
        if (
          href.startsWith('http') &&
          !href.includes('t.me') &&
          !href.includes('telegram')
        ) {
          const quality =
            text.match(/(480p|720p|1080p|2160p|4K)/i)?.[1] || '';
          streams.push({
            server: `GDFlix - ${text || 'Server'}`,
            url: href,
            quality: quality || undefined,
            type: detectStreamType(href),
            isDownloadable: true,
            headers: { Referer: url },
          });
        }
      });

      return streams;
    } catch (error: any) {
      console.warn('[GDFlix] Extraction failed:', error?.message || error);
      return [];
    }
  },
};

// ============================================================
// Extractor Registry
// ============================================================

const extractors: Extractor[] = [
  // Host pages can end with the display filename, e.g. /v/id/movie.mkv.
  gkyExtractor,
  linksHubExtractor,
  streamTapeExtractor,
  pixeldrainExtractor,
  genericMP4Extractor,
  genericHLSExtractor,
  hubCloudExtractor,
  gdflixExtractor,
];

/**
 * Register a custom extractor at runtime.
 */
export function registerExtractor(extractor: Extractor): void {
  extractors.push(extractor);
}

/**
 * Find an extractor that handles the given URL.
 */
export function findExtractor(url: string): Extractor | undefined {
  return extractors.find((ext) =>
    ext.hostPatterns.some((pattern) => pattern.test(url)),
  );
}

/**
 * Attempt to extract streams from a URL using the appropriate extractor.
 * Falls back to returning the URL as a direct link if no extractor matches.
 */
export async function extractStreams(
  url: string,
  referer?: string,
  supportedOnly = false,
): Promise<Stream[]> {
  const extractor = findExtractor(url);
  if (extractor) {
    return extractor.extract(url, referer);
  }
  if (supportedOnly && !isDirectMediaUrl(url)) return [];

  return [
    {
      server: 'Direct',
      url,
      type: detectStreamType(url),
      isDownloadable: !/\.m3u8/i.test(url),
      headers: referer ? { Referer: referer } : undefined,
    },
  ];
}

/**
 * Resolves any indirect / locker streams returned by a provider into direct playable streams.
 * Preserves quality metadata from the parent stream if resolved streams lack it.
 */
export async function resolveStreams(rawStreams: Stream[]): Promise<Stream[]> {
  const results = await Promise.all(
    rawStreams.map(async (stream): Promise<Stream[]> => {
      try {
        const alreadyPlayable =
          !stream.requiresExtraction &&
          (isDirectMediaUrl(stream.url) ||
            stream.type === 'mp4' ||
            stream.type === 'hls' ||
            stream.type === 'dash');

        if (alreadyPlayable) {
          return [
            {
              ...stream,
              type: stream.type || detectStreamType(stream.url),
              isDownloadable:
                stream.isDownloadable ?? !/\.m3u8/i.test(stream.url),
            },
          ];
        }

        const extractor = findExtractor(stream.url);
        if (!extractor) {
          return stream.requiresExtraction ? [] : [stream];
        }

        const extracted = await extractor.extract(
          stream.url,
          stream.headers?.Referer,
        );

        if (extracted.length === 0) {
          return [];
        }

        return extracted.map((item) => ({
          ...item,
          quality: item.quality || stream.quality,
          server: stream.quality
            ? `${stream.quality} • ${item.server}`
            : item.server,
        }));
      } catch {
        return [];
      }
    }),
  );

  const resolved: Stream[] = [];
  const seen = new Set<string>();

  for (const list of results) {
    for (const s of list) {
      if (s.url && !seen.has(s.url)) {
        seen.add(s.url);
        resolved.push(s);
      }
    }
  }

  // Sort higher resolutions first and MP4/MKV cleanly
  const qualityRank = (q?: string): number => {
    if (!q) return 0;
    const upper = q.toUpperCase();
    if (upper.includes('4K') || upper.includes('2160')) return 4;
    if (upper.includes('1080')) return 3;
    if (upper.includes('720')) return 2;
    if (upper.includes('480')) return 1;
    return 0;
  };

  resolved.sort((a, b) => qualityRank(b.quality) - qualityRank(a.quality));
  return resolved;
}

export default extractors;

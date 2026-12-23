import type { ProviderContext, Stream } from '../../../src/types';
import { absolute, loadPage, localLink, sitePath } from './site';

const QUALITY = /\b(2160p|4K|1080p|720p|480p|360p)\b/i;

function targets($: any, origin: string) {
  const links = new Map<string, string | undefined>();
  let headingQuality: string | undefined;
  $('.page-body h3, .page-body a[href]').each((_: number, el: any) => {
    const quality = $(el).text().match(QUALITY)?.[1]?.toUpperCase();
    if ($(el).is('h3')) {
      headingQuality = quality;
      return;
    }
    const url = absolute($(el).attr('href') || '', origin);
    if (!/^https:\/\//i.test(url) || localLink(url, origin) || links.has(url)) return;
    links.set(url, quality || headingQuality);
  });
  return { links, origin };
}

// Android caps this request in OkHttp before RN buffers the body, including
// on servers that ignore Range and send the entire video with HTTP 200.
async function verify(stream: Stream, ctx: ProviderContext): Promise<Stream | null> {
  if (!/^https:\/\//i.test(stream.url) || stream.requiresExtraction) return null;
  const res = await ctx.axios.get(stream.url, {
    headers: {
      ...stream.headers,
      Accept: '*/*',
      Range: 'bytes=0-511',
      'X-Mamle-Media-Probe': '1',
    },
    responseType: 'arraybuffer',
    timeout: 6500,
    maxContentLength: 65536,
  });
  if (res.status !== 200 && res.status !== 206) return null;
  const bytes = new Uint8Array(res.data);
  const head = String.fromCharCode(...bytes.subarray(0, 512));
  const type = head.slice(4, 8) === 'ftyp' || head.startsWith('\x1a\x45\xdf\xa3')
    ? 'mp4'
    : /^(?:\xef\xbb\xbf)?\s*#EXTM3U\b/.test(head) && /#EXT(?:-X-|INF)/.test(head)
      ? 'hls'
      : /^(?:<\?xml[^>]*>\s*)?<MPD\b/i.test(head.trim()) ? 'dash' : null;
  if (!type) return null;
  // Keep the exact signed path that returned media. Going back through the
  // host page for every seek can redirect the player to a different server.
  const final = res.request?.responseURL || res.request?.res?.responseUrl || '';
  const url = /^https:\/\/[\w.-]+\.tapecontent\.net\//i.test(final) &&
    /^https:\/\/(?:www\.)?streamtape\.[a-z]+\/get_video\?/i.test(stream.url)
    ? final : stream.url;
  return { ...stream, url, type, isDownloadable: type === 'mp4' && stream.isDownloadable !== false };
}

export async function getStream(
  { link }: { link: string; type: 'movie' | 'series' },
  ctx: ProviderContext,
): Promise<Stream[]> {
  const { links, origin } = await loadPage(link, ctx, targets);
  const referer = origin + sitePath(link);
  const groups = await Promise.all(Array.from(links, async ([url, quality]) => {
    const streams = await ctx.extractStreams(url, referer, true).catch(() => []);
    return streams.map(s => ({
      ...s,
      quality: s.quality || quality,
      server: quality ? quality + ' • ' + s.server : s.server,
    }));
  }));
  const unique = new Map<string, Stream>();
  for (const group of groups) {
    for (const s of group) if (s.url && !unique.has(s.url)) unique.set(s.url, s);
  }
  const retry: Stream[] = [];
  const checked = await Promise.all(
    Array.from(unique.values(), s => verify(s, ctx).catch((err: any) => {
      if (/timeout|network error|ECONN|ETIMEDOUT/i.test(err?.message + err?.code)) {
        retry.push(s);
      }
      return null;
    })),
  );
  const playable = checked.filter((s): s is Stream => !!s);
  // A new redirect can land on a different CDN. Only wait for a second
  // attempt when every source failed, never for HTTP errors or HTML.
  if (!playable.length && retry.length) {
    const second = await Promise.all(retry.slice(0, 3).map(s => verify(s, ctx).catch(() => null)));
    for (const stream of second) if (stream) playable.push(stream);
  }
  if (!playable.length) {
    throw new Error(unique.size
      ? 'No source returned playable media. The links may have expired or the network may be blocking them.'
      : 'No supported source responded. The hosts may require verification or be unavailable on this network.');
  }
  return playable;
}


// Run from Mamle with node --test extensions/test-filmy4wap.cjs (no network).
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const cheerio = require('cheerio/slim');
const esbuild = require('esbuild');
const [bundle] = require('../src/lib/sandbox/localExtensions.json');
const base = 'https://1filmy4wap.plus';
const card = '<div class="thumb"><a href="/sample/"><img alt="Sample" src="/poster.jpg"></a></div>';
const title = body => '<h1 class="page-title">Sample S01E01T03</h1><div class="page-body">' + body + '</div>';
const response = (data, status = 200) => ({ data, status, headers: {} });

function load(axios) {
  const code = esbuild.buildSync({
    entryPoints: [path.join(__dirname, '../src/lib/extractors/index.ts')],
    bundle: true, write: false, format: 'cjs', external: ['axios', 'cheerio'],
  }).outputFiles[0].text;
  const file = { exports: {} };
  new Function('module', 'require', code)(file, name => name === 'axios' ? axios : cheerio);
  const mod = { exports: {} };
  new Function('module', 'exports', bundle.script)(mod, mod.exports);
  const ctx = { axios, cheerio, commonHeaders: {}, extractStreams: file.exports.extractStreams };
  return { p: mod.exports, ctx, ...file.exports };
}

test('bundled script matches dist and retains six categories', () => {
  assert.equal(bundle.script, fs.readFileSync(path.join(__dirname, 'dist/filmy4wap.js'), 'utf8'));
  const { p } = load({});
  assert.equal(p.catalog.length, 6);
  assert.ok(Array.isArray(Object.getOwnPropertyDescriptor(p, 'catalog').value));
  assert.equal(new Set([p.getPosts, p.getSearchPosts, p.getMeta, p.getEpisodes, p.getStream]).size, 5);
  assert.equal(p.BASE_URL, p.baseUrl);
});

test('DNS failure, redirect, relative links, pagination, search and legacy bookmarks', async () => {
  const calls = [];
  const { p, ctx } = load({ get: async (url, options) => {
    calls.push(url);
    assert.ok(options.timeout <= 5000);
    if (calls.length === 1) throw Object.assign(Error('lookup'), { code: 'ENOTFOUND' });
    if (calls.length === 2) return { ...response(card), request: { responseURL: 'https://1filmy4wap.example/page/2/' } };
    if (url.includes('?s=')) return response('<body class="search-no-results"></body>');
    if (url.includes('/page/3/')) return response('', 404);
    return response(title(''));
  } });
  const posts = await p.getPosts({ filter: '/', page: 2 }, ctx);
  assert.equal(calls[1], 'https://1filmy4wap.store/page/2/');
  assert.equal(posts[0].image, 'https://1filmy4wap.example/poster.jpg');
  assert.deepEqual(await p.getSearchPosts({ searchQuery: 'a & b', page: 2 }, ctx), []);
  assert.equal(calls[2], 'https://1filmy4wap.example/?s=a%20%26%20b&paged=2');
  await p.getMeta({ link: 'https://1filmy4wap.tattoo/sample/' }, ctx);
  assert.equal(calls[3], 'https://1filmy4wap.example/sample/');
  assert.deepEqual(await p.getPosts({ filter: '/', page: 3 }, ctx), []);
  await assert.rejects(p.getMeta({ link: 'https://unrelated.example/' }, ctx), /invalid page/);
});

test('block pages, wrong redirects, TLS and offline errors cannot masquerade as empty catalogs', async () => {
  for (const [result, message] of [
    [response('<title>Just a moment...</title>', 403), /Cloudflare/],
    [response('Department of Telecommunications'), /block page/],
    [{ ...response(card), request: { responseURL: 'https://ad.example/' } }, /unexpected/],
    [Error('Network Error'), /network or DNS/],
    [Error('timeout of 4500ms exceeded'), /timed out/],
    [Error('certificate failed'), /TLS/],
    [Error('ENOTFOUND'), /DNS lookup/],
    [response('<div>unrelated</div>'), /layout/],
  ]) {
    let attempts = 0;
    const { p, ctx } = load({ get: async () => {
      attempts++;
      if (result instanceof Error) throw result;
      return result;
    } });
    await assert.rejects(p.getPosts({ filter: '/', page: 1 }, ctx), message);
    assert.equal(attempts, 2);
  }
});

test('episode links preserve seasons, deduplicate and keep combined files together', async () => {
  let body = '<a href="/s2/">S02E01</a><a href="/e1/">Episode 1</a><a href="/e1/">Ep. 1</a>';
  const { p, ctx } = load({ get: async () => response(title(body)) });
  const link = base + '/series/';
  const info = await p.getMeta({ link }, ctx);
  assert.equal(info.linkList[0].episodesLink, link);
  const eps = await p.getEpisodes({ link }, ctx);
  assert.deepEqual(eps.map(e => e.season), [1, 2]);
  body = '<a href="https://cdn.linkshub.world/view/sample">Watch</a>';
  const pack = await p.getEpisodes({ link }, ctx);
  assert.equal(pack.length, 1);
  assert.match(pack[0].title, /1–3/);
  assert.equal(pack[0].link, link);
});

test('LinksHub resolves the host page before its filename and checks media bytes', async () => {
  const locker = 'https://cdn.linkshub.world/view/sample';
  const embed = 'https://streamtape.com/v/example/file.mkv';
  const media = 'https://streamtape.com/get_video?id=test&stream=1';
  const cdn = 'https://123.tapecontent.net/stream?key=a+b%2F';
  let content = Buffer.from('0000ftypisom0000');
  let probes = 0;
  const { p, ctx, resolveStreams } = load({
    get: async (url, options) => {
      if (url === base + '/sample/') return response(title('<h3>720p</h3><a href="' + locker + '">Watch</a>'));
      if (url === locker) return response('<form method="POST"><input name="key" value="one"></form>');
      if (url === embed) return response("document.getElementById('norobotlink').innerHTML = '//streamtape.com/ge' + ('xxxt_video?id=test').substring(1).substring(2);");
      assert.equal(url, media);
      assert.equal(options.headers.Range, 'bytes=0-511');
      assert.equal(options.headers.Referer, embed);
      if (++probes === 1) throw Error('timeout');
      return { ...response(content, 206), request: { responseURL: cdn } };
    },
    post: async (url, data) => {
      assert.equal(url, locker);
      assert.equal(data, 'key=one');
      return response('<div class="view-well"><a href="' + embed + '">Play</a></div>');
    },
  });
  const fetch = () => p.getStream({ link: '/sample/', type: 'movie' }, ctx);
  const streams = await resolveStreams(await fetch());
  assert.equal(streams[0].url, cdn);
  assert.equal(probes, 2);
  assert.equal(streams[0].quality, '720P');
  content = Buffer.from('<html>not video</html>');
  await assert.rejects(fetch(), /playable media/);
  assert.equal(probes, 3);
});

test('supported sources reject raw lockers and distinguish HLS, DASH and Matroska', async () => {
  const { p, ctx, extractStreams, resolveStreams, findExtractor } = load({
    get: async (url) => {
      if (url === base + '/') return response(title(['mkv', 'm3u8', 'mpd', 'mp4'].map(
        ext => '<a href="https://cdn.example/file.' + ext + '">Watch</a>').join('')));
      if (url.endsWith('mkv')) return response(Buffer.from([26, 69, 223, 163, 1]));
      if (url.endsWith('m3u8')) return response(Buffer.from('#EXTM3U\n#EXTINF:4\nseg.ts'));
      if (url.endsWith('mpd')) return response(Buffer.from('<MPD version="1"/>'));
      return response(Buffer.from('<html>error</html>'));
    },
  });
  const streams = await p.getStream({ link: '/', type: 'series' }, ctx);
  assert.deepEqual(streams.map(s => s.type), ['mp4', 'hls', 'dash']);
  const url = 'https://ad.example/?next=streamtape.com/v/foo.mp4';
  assert.deepEqual(await extractStreams(url, '', true), []);
  assert.deepEqual(await resolveStreams([{ server: 'ad', url, requiresExtraction: true }]), []);
  assert.equal(findExtractor('https://pixeldrain.com/u/id').name, 'Pixeldrain');
  assert.equal(findExtractor('https://hubcloud.example/file/abc').name, 'HubCloud');
  assert.equal(findExtractor('https://gdflix.example/file/abc').name, 'GDFlix');
  assert.equal(findExtractor('https://gkycdn.site/file/example').name, 'GKYFileHost');
});


"use strict";
var __defProp = Object.defineProperty;
var __defProps = Object.defineProperties;
var __getOwnPropDescs = Object.getOwnPropertyDescriptors;
var __getOwnPropSymbols = Object.getOwnPropertySymbols;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __propIsEnum = Object.prototype.propertyIsEnumerable;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __spreadValues = (a, b) => {
  for (var prop in b || (b = {}))
    if (__hasOwnProp.call(b, prop))
      __defNormalProp(a, prop, b[prop]);
  if (__getOwnPropSymbols)
    for (var prop of __getOwnPropSymbols(b)) {
      if (__propIsEnum.call(b, prop))
        __defNormalProp(a, prop, b[prop]);
    }
  return a;
};
var __spreadProps = (a, b) => __defProps(a, __getOwnPropDescs(b));
var __async = (__this, __arguments, generator) => {
  return new Promise((resolve, reject) => {
    var fulfilled = (value) => {
      try {
        step(generator.next(value));
      } catch (e) {
        reject(e);
      }
    };
    var rejected = (value) => {
      try {
        step(generator.throw(value));
      } catch (e) {
        reject(e);
      }
    };
    var step = (x) => x.done ? resolve(x.value) : Promise.resolve(x.value).then(fulfilled, rejected);
    step((generator = generator.apply(__this, __arguments)).next());
  });
};

// extensions/providers/filmy4wap/catalog.ts
var BASE_URL = "https://1filmy4wap.plus";
var MIRRORS = [BASE_URL, "https://1filmy4wap.store"];
var catalog = [
  { title: "Latest Uploads", filter: "/" },
  { title: "Bollywood", filter: "/category/bollywood/" },
  { title: "Web Series", filter: "/category/hot-web-series/" },
  { title: "Atrangii", filter: "/category/atrangii/" },
  { title: "Ullu App", filter: "/category/ullu/" },
  { title: "PrimePlay", filter: "/category/primeplay/" }
];
var genres = [
  { title: "AltBalaji", filter: "/category/altbalaji/" },
  { title: "Uncut Web Series", filter: "/category/uncut-web-series/" },
  { title: "CinePrime", filter: "/category/cineprime/" },
  { title: "MoodX", filter: "/category/moodx/" },
  { title: "VivaMax", filter: "/category/vivamax/" },
  { title: "FlizMovies", filter: "/category/fliz-movies/" },
  { title: "Hunters", filter: "/category/hunters/" },
  { title: "ShemarooMe", filter: "/category/shemaroome/" }
];

// extensions/providers/filmy4wap/site.ts
var SITE = /^https:\/\/1filmy4wap\.[a-z]{2,24}(?=\/|$)/i;
var preferred = BASE_URL;
function sitePath(input) {
  const path = input.replace(SITE, "") || "/";
  if (!/^\/(?!\/)/.test(path) || /[\\\r\n]/.test(path)) {
    throw new Error("Filmy4wap received an invalid page link.");
  }
  return path.split("#")[0];
}
function absolute(raw, origin) {
  const url = raw.trim();
  if (!url || /^(?:#|javascript:|data:|mailto:)/i.test(url)) return "";
  if (url.startsWith("//")) return "https:" + url;
  if (/^https?:\/\//i.test(url)) return url;
  return origin + (url.startsWith("/") ? "" : "/") + url;
}
function localLink(raw, origin) {
  const link = absolute(raw, origin);
  return SITE.test(link) ? origin + sitePath(link) : "";
}
function failure(err) {
  var _a;
  const message = String((err == null ? void 0 : err.message) || "");
  if ((_a = err == null ? void 0 : err.response) == null ? void 0 : _a.status) return "HTTP " + err.response.status;
  if (/timeout|timed out|ECONNABORTED|ETIMEDOUT/i.test(message + (err == null ? void 0 : err.code))) {
    return "connection timed out";
  }
  if (/ENOTFOUND|EAI_AGAIN|UnknownHost|resolve host/i.test(message + (err == null ? void 0 : err.code))) {
    return "DNS lookup failed";
  }
  if (/certificate|SSL|TLS/i.test(message)) return "TLS connection failed";
  return "network or DNS unavailable";
}
function loadPage(input, ctx, parse, endOfList) {
  return __async(this, null, function* () {
    var _a, _b, _c, _d, _e;
    const path = sitePath(input);
    const reasons = [];
    const origins = Array.from(/* @__PURE__ */ new Set([preferred, ...MIRRORS])).slice(0, 2);
    for (const origin of origins) {
      let res;
      try {
        res = yield ctx.axios.get(origin + path, {
          headers: __spreadProps(__spreadValues({}, ctx.commonHeaders), { Referer: origin + "/" }),
          timeout: 4500,
          responseType: "text",
          validateStatus: () => true
        });
      } catch (err) {
        reasons.push(failure(err));
        continue;
      }
      const finalUrl = ((_a = res.request) == null ? void 0 : _a.responseURL) || ((_c = (_b = res.request) == null ? void 0 : _b.res) == null ? void 0 : _c.responseUrl) || origin;
      const final = (_d = finalUrl.match(SITE)) == null ? void 0 : _d[0];
      const html = typeof res.data === "string" ? res.data : "";
      if (((_e = res.headers) == null ? void 0 : _e["cf-mitigated"]) === "challenge" || /<title[^>]*>\s*(?:just a moment|attention required)|cf-chl-widget/i.test(html)) {
        reasons.push("Cloudflare verification required");
      } else if (/department of telecommunications|site has been blocked|website has been blocked/i.test(html) || res.status === 451) {
        reasons.push("network block page");
      } else if (!final) {
        reasons.push("unexpected site redirect");
      } else if (res.status === 404) {
        if (endOfList !== void 0) return endOfList;
        throw new Error("Filmy4wap page not found (HTTP 404).");
      } else if (res.status && res.status !== 200) {
        reasons.push("HTTP " + res.status);
      } else if (!html.trim()) {
        reasons.push("empty response");
      } else {
        const $ = ctx.cheerio.load(html);
        const hasCards = $(".thumb a[href]").length > 0;
        const hasBody = $(".page-body").length > 0;
        if (!hasCards && !hasBody && !$(".no-results, .nothing-found, body.search-no-results").length && !/nothing found|no (?:posts|results) found/i.test($("body").text())) {
          reasons.push("unrecognized page layout");
          continue;
        }
        const value = parse($, final);
        if (hasCards || hasBody) preferred = final;
        return value;
      }
    }
    throw new Error("Filmy4wap unavailable (" + Array.from(new Set(reasons)).join(", ") + "). Check your connection or Private DNS and retry.");
  });
}

// extensions/providers/filmy4wap/posts.ts
function parseThumbCards($, origin) {
  const posts = [];
  const seen = /* @__PURE__ */ new Set();
  $(".thumb").each((_, el) => {
    const $el = $(el);
    const linkEl = $el.find("figcaption a").first();
    const fallbackLinkEl = $el.find("a").first();
    const link = localLink(
      linkEl.attr("href") || fallbackLinkEl.attr("href") || "",
      origin
    );
    if (!link) return;
    if (seen.has(link) || link.includes("/category/") || link.includes("/tag/")) {
      return;
    }
    const imgEl = $el.find("figure img, img").first();
    const rawTitle = $el.find("figcaption p").text() || linkEl.text() || imgEl.attr("alt") || imgEl.attr("title") || "";
    const title = rawTitle.replace(/\s+/g, " ").trim();
    if (!title) return;
    const image = absolute(
      imgEl.attr("data-src") || imgEl.attr("data-lazy-src") || imgEl.attr("src") || "",
      origin
    );
    const qualityMatch = title.match(
      /\b(2160p|4K|1080p|720p|480p|HDRip|WEB-DL|WEBRip|BluRay)\b/i
    );
    const lower = title.toLowerCase();
    const isSeries = lower.includes("series") || lower.includes("season") || /\bs\d{1,2}\s*e\d{1,3}/i.test(title) || lower.includes("episode");
    seen.add(link);
    posts.push({
      title,
      link,
      image,
      quality: qualityMatch ? qualityMatch[1].toUpperCase() : void 0,
      type: isSeries ? "series" : "movie"
    });
  });
  return posts;
}
function getPosts(_0, _1) {
  return __async(this, arguments, function* ({ filter, page }, ctx) {
    let path = sitePath(filter || "/");
    if (page > 1) path = path.replace(/\/?$/, "/") + "page/" + page + "/";
    return loadPage(path, ctx, ($, origin) => {
      const posts = parseThumbCards($, origin);
      if (!posts.length && page === 1) {
        throw new Error("Filmy4wap returned no readable catalog cards.");
      }
      return posts;
    }, page > 1 ? [] : void 0);
  });
}
function getSearchPosts(_0, _1) {
  return __async(this, arguments, function* ({ searchQuery, page }, ctx) {
    const path = "/?s=" + encodeURIComponent(searchQuery) + (page > 1 ? "&paged=" + page : "");
    return loadPage(path, ctx, parseThumbCards, page > 1 ? [] : void 0);
  });
}

// extensions/providers/filmy4wap/episodes.ts
function parseEpisodes($, origin, path) {
  var _a;
  const episodes = [];
  const seen = /* @__PURE__ */ new Set();
  const heading = $("h1.page-title").first().text() || $("title").text();
  const seasonPattern = /\b(?:season|s)[\s-]*(\d{1,2})/i;
  const season = Number(((_a = heading.match(seasonPattern) || path.match(seasonPattern)) == null ? void 0 : _a[1]) || 1);
  $(".page-body a[href]").each((_, el) => {
    var _a2;
    const title = $(el).text().replace(/\s+/g, " ").trim();
    const match = title.match(/(?:\b(?:episode|ep)\.?\s*[-:]?\s*|\bs\d{1,2}\s*e)(\d{1,3})\b/i);
    if (!match) return;
    const link = localLink($(el).attr("href") || "", origin);
    if (!link || sitePath(link) === path || /\/(category|tag)\//i.test(link)) return;
    const epSeason = Number(((_a2 = title.match(seasonPattern)) == null ? void 0 : _a2[1]) || season);
    const episode = Number(match[1]);
    const key = epSeason + "-" + episode;
    if (seen.has(key)) return;
    seen.add(key);
    episodes.push({ title, link, season: epSeason, episode });
  });
  const pack = heading.match(/\bs\d{1,2}\s*e(\d{1,3})\s*(?:to?|[-–])\s*e?(\d{1,3})\b/i);
  if (!episodes.length && pack && $('.page-body a[href*="linkshub."]').length) {
    episodes.push({
      title: `Episodes ${Number(pack[1])}\u2013${Number(pack[2])} (one file)`,
      link: origin + path,
      episode: Number(pack[1]),
      season
    });
  }
  return episodes.sort((a, b) => a.season - b.season || a.episode - b.episode);
}
function getEpisodes(_0, _1) {
  return __async(this, arguments, function* ({ link }, ctx) {
    return loadPage(link, ctx, ($, origin) => parseEpisodes($, origin, sitePath(link)));
  });
}

// extensions/providers/filmy4wap/meta.ts
function getMeta(_0, _1) {
  return __async(this, arguments, function* ({ link }, ctx) {
    return loadPage(link, ctx, ($, origin) => {
      if (!$(".page-body").length) throw new Error("Filmy4wap title details are missing.");
      const title = $("h1.page-title .material-text").first().text().replace(/\s+/g, " ").trim() || $("h1.page-title").first().text().replace(/\s+/g, " ").trim() || $('meta[property="og:title"]').attr("content") || $("title").text().trim();
      const image = absolute(
        $(".page-body img").first().attr("data-src") || $(".page-body img").first().attr("src") || $('meta[property="og:image"]').attr("content") || "",
        origin
      );
      const infoMap = {};
      $(".movie-info-row").each((_, el) => {
        const label = $(el).find(".movie-info-label").text().replace(":", "").trim().toLowerCase();
        const value = $(el).find(".movie-info-value").text().trim();
        if (label && value) {
          infoMap[label] = value;
        }
      });
      const synopsis = $(".movie-info-storyline .movie-info-value").text().replace(/\s+/g, " ").trim() || $('meta[property="og:description"]').attr("content") || "";
      const genresRaw = infoMap["genres"] || infoMap["genre"] || "";
      const genre = genresRaw ? genresRaw.split(/[|,]/).map((g) => g.trim()).filter(Boolean) : [];
      if (genre.length === 0) {
        $('.page-meta a[href*="/category/"]').each((_, el) => {
          const tag = $(el).find(".material-text").text().trim() || $(el).text().trim();
          if (tag && tag.length < 30) genre.push(tag);
        });
      }
      const releaseDate = infoMap["release date"] || infoMap["released date"] || "";
      const yearMatch = (releaseDate || title).match(/\b(19|20)\d{2}\b/);
      const year = yearMatch ? yearMatch[0] : void 0;
      const lowerTitle = title.toLowerCase();
      const episodes = parseEpisodes($, origin, sitePath(link));
      const isSeries = episodes.length > 0 || Boolean(infoMap["series"]) || lowerTitle.includes("web series") || lowerTitle.includes("season") || /\bs\d{2}e\d{2}/i.test(title);
      return {
        title,
        synopsis,
        image,
        type: isSeries ? "series" : "movie",
        year,
        language: infoMap["language"] || infoMap["languages"],
        quality: infoMap["quality"],
        genre: genre.slice(0, 6),
        linkList: episodes.length ? [{ title: "Episodes", episodesLink: origin + sitePath(link) }] : void 0
      };
    });
  });
}

// extensions/providers/filmy4wap/stream.ts
var QUALITY = /\b(2160p|4K|1080p|720p|480p|360p)\b/i;
function targets($, origin) {
  const links = /* @__PURE__ */ new Map();
  let headingQuality;
  $(".page-body h3, .page-body a[href]").each((_, el) => {
    var _a, _b;
    const quality = (_b = (_a = $(el).text().match(QUALITY)) == null ? void 0 : _a[1]) == null ? void 0 : _b.toUpperCase();
    if ($(el).is("h3")) {
      headingQuality = quality;
      return;
    }
    const url = absolute($(el).attr("href") || "", origin);
    if (!/^https:\/\//i.test(url) || localLink(url, origin) || links.has(url)) return;
    links.set(url, quality || headingQuality);
  });
  return { links, origin };
}
function verify(stream, ctx) {
  return __async(this, null, function* () {
    var _a, _b, _c;
    if (!/^https:\/\//i.test(stream.url) || stream.requiresExtraction) return null;
    const res = yield ctx.axios.get(stream.url, {
      headers: __spreadProps(__spreadValues({}, stream.headers), {
        Accept: "*/*",
        Range: "bytes=0-511",
        "X-Mamle-Media-Probe": "1"
      }),
      responseType: "arraybuffer",
      timeout: 6500,
      maxContentLength: 65536
    });
    if (res.status !== 200 && res.status !== 206) return null;
    const bytes = new Uint8Array(res.data);
    const head = String.fromCharCode(...bytes.subarray(0, 512));
    const type = head.slice(4, 8) === "ftyp" || head.startsWith("E\xDF\xA3") ? "mp4" : /^(?:\xef\xbb\xbf)?\s*#EXTM3U\b/.test(head) && /#EXT(?:-X-|INF)/.test(head) ? "hls" : /^(?:<\?xml[^>]*>\s*)?<MPD\b/i.test(head.trim()) ? "dash" : null;
    if (!type) return null;
    const final = ((_a = res.request) == null ? void 0 : _a.responseURL) || ((_c = (_b = res.request) == null ? void 0 : _b.res) == null ? void 0 : _c.responseUrl) || "";
    const url = /^https:\/\/[\w.-]+\.tapecontent\.net\//i.test(final) && /^https:\/\/(?:www\.)?streamtape\.[a-z]+\/get_video\?/i.test(stream.url) ? final : stream.url;
    return __spreadProps(__spreadValues({}, stream), { url, type, isDownloadable: type === "mp4" && stream.isDownloadable !== false });
  });
}
function getStream(_0, _1) {
  return __async(this, arguments, function* ({ link }, ctx) {
    const { links, origin } = yield loadPage(link, ctx, targets);
    const referer = origin + sitePath(link);
    const groups = yield Promise.all(Array.from(links, (_02) => __async(this, [_02], function* ([url, quality]) {
      const streams = yield ctx.extractStreams(url, referer, true).catch(() => []);
      return streams.map((s) => __spreadProps(__spreadValues({}, s), {
        quality: s.quality || quality,
        server: quality ? quality + " \u2022 " + s.server : s.server
      }));
    })));
    const unique = /* @__PURE__ */ new Map();
    for (const group of groups) {
      for (const s of group) if (s.url && !unique.has(s.url)) unique.set(s.url, s);
    }
    const retry = [];
    const checked = yield Promise.all(
      Array.from(unique.values(), (s) => verify(s, ctx).catch((err) => {
        if (/timeout|network error|ECONN|ETIMEDOUT/i.test((err == null ? void 0 : err.message) + (err == null ? void 0 : err.code))) {
          retry.push(s);
        }
        return null;
      }))
    );
    const playable = checked.filter((s) => !!s);
    if (!playable.length && retry.length) {
      const second = yield Promise.all(retry.slice(0, 3).map((s) => verify(s, ctx).catch(() => null)));
      for (const stream of second) if (stream) playable.push(stream);
    }
    if (!playable.length) {
      throw new Error(unique.size ? "No source returned playable media. The links may have expired or the network may be blocking them." : "No supported source responded. The hosts may require verification or be unavailable on this network.");
    }
    return playable;
  });
}

// extensions/providers/filmy4wap/bundle.ts
module.exports = {
  BASE_URL,
  baseUrl: BASE_URL,
  catalog,
  genres,
  getPosts,
  getSearchPosts,
  getMeta,
  getEpisodes,
  getStream
};

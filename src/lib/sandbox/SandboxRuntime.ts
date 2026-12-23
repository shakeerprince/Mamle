// ============================================================
// Sandbox Runtime — Loads and executes both Mamle single-file
// extensions and Vega multi-module extensions in an isolated scope.
// ============================================================

import axios, { AxiosInstance } from 'axios';
import * as cheerio from 'cheerio';
import * as FileSystem from 'expo-file-system';
import { detectStreamType, extractStreams } from '../extractors';
import { mmkvStorage } from '../../store/mmkvStorage';
import * as filmy4wapStatic from '../../../extensions/providers/filmy4wap';
import type {
  ProviderContext,
  ProviderManifest,
  InstalledProvider,
  Post,
  MediaInfo,
  Stream,
  Episode,
  CatalogItem,
} from '../../types';

const DEFAULT_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  Accept:
    'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.5',
};

const EXTENSIONS_DIR = `${FileSystem.documentDirectory ?? ''}mamle-extensions/`;
const VEGA_URLS_ENDPOINT =
  'https://raw.githubusercontent.com/Zenda-Cross/vega-providers/refs/heads/main/urls.json';
const BASE_URL_CACHE_TTL = 60 * 60 * 1000;

let baseUrlRegistryCache: { data: Record<string, any>; expiresAt: number } | null =
  null;

// Pure-JS Base64 helpers (Hermes doesn't provide Node's Buffer globally)
const B64_CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=';

function base64Encode(input: string): string {
  const bytes = encodeURIComponent(input).replace(/%([0-9A-F]{2})/g, (_, p1) =>
    String.fromCharCode(parseInt(p1, 16)),
  );
  let output = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b1 = bytes.charCodeAt(i);
    const b2 = i + 1 < bytes.length ? bytes.charCodeAt(i + 1) : NaN;
    const b3 = i + 2 < bytes.length ? bytes.charCodeAt(i + 2) : NaN;

    const e1 = b1 >> 2;
    const e2 = ((b1 & 3) << 4) | (isNaN(b2) ? 0 : b2 >> 4);
    const e3 = isNaN(b2) ? 64 : ((b2 & 15) << 2) | (isNaN(b3) ? 0 : b3 >> 6);
    const e4 = isNaN(b3) ? 64 : b3 & 63;

    output +=
      B64_CHARS.charAt(e1) +
      B64_CHARS.charAt(e2) +
      B64_CHARS.charAt(e3) +
      B64_CHARS.charAt(e4);
  }
  return output;
}

function base64Decode(input: string): string {
  const clean = input.replace(/[^A-Za-z0-9+/=]/g, '');
  let bytes = '';
  for (let i = 0; i < clean.length; i += 4) {
    const e1 = B64_CHARS.indexOf(clean.charAt(i));
    const e2 = B64_CHARS.indexOf(clean.charAt(i + 1));
    const e3 = B64_CHARS.indexOf(clean.charAt(i + 2));
    const e4 = B64_CHARS.indexOf(clean.charAt(i + 3));

    const b1 = (e1 << 2) | (e2 >> 4);
    const b2 = ((e2 & 15) << 4) | (e3 >> 2);
    const b3 = ((e3 & 3) << 6) | e4;

    bytes += String.fromCharCode(b1);
    if (e3 !== 64 && e3 !== -1) bytes += String.fromCharCode(b2);
    if (e4 !== 64 && e4 !== -1) bytes += String.fromCharCode(b3);
  }
  try {
    return decodeURIComponent(
      bytes
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join(''),
    );
  } catch {
    return bytes;
  }
}

async function resolveVegaBaseUrl(providerValue: string): Promise<string> {
  try {
    if (
      !baseUrlRegistryCache ||
      Date.now() > baseUrlRegistryCache.expiresAt
    ) {
      const res = await axios.get(VEGA_URLS_ENDPOINT, {
        headers: DEFAULT_HEADERS,
        timeout: 10000,
      });
      if (res.data && typeof res.data === 'object') {
        baseUrlRegistryCache = {
          data: res.data,
          expiresAt: Date.now() + BASE_URL_CACHE_TTL,
        };
      }
    }
    const map = baseUrlRegistryCache?.data || {};
    if (map[providerValue]?.url) return map[providerValue].url;
    const lower = providerValue.toLowerCase();
    for (const key of Object.keys(map)) {
      if (key.toLowerCase() === lower && map[key]?.url) {
        return map[key].url;
      }
    }
  } catch (err: any) {
    console.warn('[Sandbox] getBaseUrl failed:', err?.message || err);
  }
  return '';
}

function createProviderKvStore(providerId: string) {
  const prefix = `mamle-kv:${providerId}:`;
  return {
    get: async <T = any>(key: string): Promise<T | undefined> => {
      const raw = mmkvStorage.getItem(prefix + key);
      if (!raw) return undefined;
      try {
        return JSON.parse(raw as string) as T;
      } catch {
        return raw as unknown as T;
      }
    },
    set: async (key: string, value: any): Promise<void> => {
      try {
        mmkvStorage.setItem(prefix + key, JSON.stringify(value));
      } catch {
        // ignore storage errors
      }
    },
    delete: async (key: string): Promise<boolean> => {
      mmkvStorage.removeItem(prefix + key);
      return true;
    },
    keys: async (): Promise<string[]> => [],
    clear: async (): Promise<void> => {},
  };
}

function createAbortSignalStub(): any {
  if (typeof AbortController !== 'undefined') {
    return new AbortController().signal;
  }
  return {
    aborted: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  };
}

/**
 * Extended context compatible with both Mamle providers and Vega providers.
 */
export interface ExtendedProviderContext extends ProviderContext {
  getBaseUrl: (providerValue: string) => Promise<string>;
  Crypto: Record<string, any>;
  kvStore: ReturnType<typeof createProviderKvStore>;
  getCookies: (url: string) => Promise<Record<string, string>>;
  openWebView: (url: string, options?: any) => Promise<any[]>;
}

function createProviderContext(
  baseUrl: string,
  providerId: string,
): ExtendedProviderContext {
  const instance: AxiosInstance = axios.create({
    headers: DEFAULT_HEADERS,
    timeout: 20000,
    maxRedirects: 5,
  });

  const cryptoObj = {
    aesDecrypt: (data: string): string => data,
    aesEncrypt: (data: string): string => data,
    base64Decode,
    base64Encode,
    md5: (data: string): string => data,
  };

  return {
    axios: instance,
    cheerio,
    baseUrl,
    commonHeaders: { ...DEFAULT_HEADERS },
    extractStreams,
    getBaseUrl: resolveVegaBaseUrl,
    crypto: cryptoObj,
    Crypto: cryptoObj,
    kvStore: createProviderKvStore(providerId),
    getCookies: async () => ({}),
    openWebView: async () => [],
  };
}

export interface VegaModulesBundle {
  catalog: string;
  posts: string;
  meta: string;
  stream: string;
  episodes?: string;
}

export interface LoadedProvider {
  id: string;
  name: string;
  manifest: ProviderManifest;
  catalog: CatalogItem[];
  genres: CatalogItem[];
  getPosts: (filter: string, page: number) => Promise<Post[]>;
  getSearchPosts: (query: string, page: number) => Promise<Post[]>;
  getMeta: (link: string) => Promise<MediaInfo>;
  getStream: (link: string, type: 'movie' | 'series') => Promise<Stream[]>;
  getEpisodes: (link: string) => Promise<Episode[]>;
}

function normalizeStreamList(raw: any[]): Stream[] {
  if (!Array.isArray(raw)) return [];
  const normalized: Stream[] = [];
  for (const s of raw) {
    if (!s) continue;
    const url = (s.url || s.link || '').trim();
    if (!url) continue;
    const rawType = String(s.type || '').toLowerCase();
    let type: 'mp4' | 'hls' | 'dash' = detectStreamType(url);
    if (rawType === 'm3u8' || rawType === 'hls') type = 'hls';
    else if (rawType === 'mpd' || rawType === 'dash') type = 'dash';
    else if (rawType === 'mp4' || rawType === 'mkv' || rawType === 'webm')
      type = 'mp4';

    normalized.push({
      server: s.server || 'Server',
      url,
      quality: s.quality,
      headers: s.headers,
      subtitles: Array.isArray(s.subtitles) ? s.subtitles : undefined,
      type,
      isDownloadable: s.isDownloadable ?? type !== 'hls',
      requiresExtraction: s.requiresExtraction,
    });
  }
  return normalized;
}

function normalizeManifest(raw: any): ProviderManifest {
  return {
    name: raw.name || raw.display_name || raw.value || 'Extension',
    display_name: raw.display_name,
    value: raw.value,
    version: String(raw.version || '1.0'),
    icon: raw.icon || '',
    description: raw.description || '',
    type: raw.type || 'global',
    language: raw.language,
    disabled: Boolean(raw.disabled),
    hasSettings: Boolean(raw.hasSettings),
    path: raw.path,
    moduleFormat: raw.moduleFormat,
  };
}

class SandboxRuntime {
  private loadedProviders: Map<string, LoadedProvider> = new Map();
  private providerErrors: Map<string, string> = new Map();

  private getCachePath(providerId: string): string {
    const safeName = providerId.replace(/[^a-zA-Z0-9_-]/g, '_');
    return `${EXTENSIONS_DIR}${safeName}.cache`;
  }

  getProviderError(providerId: string): string | undefined {
    return this.providerErrors.get(providerId);
  }

  clearProviderError(providerId: string): void {
    this.providerErrors.delete(providerId);
  }

  private async ensureCacheDir(): Promise<void> {
    if (!FileSystem.documentDirectory) return;
    const info = await FileSystem.getInfoAsync(EXTENSIONS_DIR);
    if (!info.exists) {
      await FileSystem.makeDirectoryAsync(EXTENSIONS_DIR, {
        intermediates: true,
      });
    }
  }

  private async saveCachedPayload(
    providerId: string,
    payload: string,
  ): Promise<void> {
    try {
      if (!FileSystem.documentDirectory) return;
      await this.ensureCacheDir();
      await FileSystem.writeAsStringAsync(
        this.getCachePath(providerId),
        payload,
      );
    } catch (error) {
      console.warn('[Sandbox] Failed to cache provider:', error);
    }
  }

  private async readCachedPayload(providerId: string): Promise<string | null> {
    try {
      if (!FileSystem.documentDirectory) return null;
      const path = this.getCachePath(providerId);
      const info = await FileSystem.getInfoAsync(path);
      if (!info.exists) return null;
      return await FileSystem.readAsStringAsync(path);
    } catch {
      return null;
    }
  }

  private async deleteCachedPayload(providerId: string): Promise<void> {
    try {
      if (!FileSystem.documentDirectory) return;
      const path = this.getCachePath(providerId);
      const info = await FileSystem.getInfoAsync(path);
      if (info.exists) {
        await FileSystem.deleteAsync(path, { idempotent: true });
      }
    } catch {
      // ignore
    }
  }

  /**
   * Resolves candidate raw GitHub base URLs for Mamle or Vega repos.
   */
  private getRawCandidateBases(repoUrl: string): string[] {
    const cleaned = repoUrl.trim().replace(/\/+$/, '').replace(/\.git$/, '');

    if (cleaned.endsWith('/manifest.json')) {
      return [cleaned.slice(0, -'/manifest.json'.length)];
    }

    if (cleaned.includes('raw.githubusercontent.com')) {
      return [cleaned];
    }

    const treeMatch = cleaned.match(
      /github\.com\/([^/]+)\/([^/]+)\/tree\/([^/]+)/,
    );
    if (treeMatch) {
      return [
        `https://raw.githubusercontent.com/${treeMatch[1]}/${treeMatch[2]}/${treeMatch[3]}`,
      ];
    }

    const ghMatch = cleaned.match(/github\.com\/([^/]+)\/([^/]+)/);
    if (ghMatch) {
      return [
        `https://raw.githubusercontent.com/${ghMatch[1]}/${ghMatch[2]}/main`,
        `https://raw.githubusercontent.com/${ghMatch[1]}/${ghMatch[2]}/master`,
      ];
    }

    // "owner/repo" shorthand
    if (cleaned.includes('/') && !cleaned.includes('.')) {
      return [
        `https://raw.githubusercontent.com/${cleaned}/main`,
        `https://raw.githubusercontent.com/${cleaned}/master`,
      ];
    }

    // Plain username or shortcode like "Zenda-Cross" -> try vega-providers and mamle-providers
    if (!cleaned.includes('/') && !cleaned.includes('.')) {
      return [
        `https://raw.githubusercontent.com/${cleaned}/vega-providers/main`,
        `https://raw.githubusercontent.com/${cleaned}/mamle-providers/main`,
        `https://raw.githubusercontent.com/${cleaned}/vega-providers/master`,
      ];
    }

    return [cleaned];
  }

  /**
   * Fetches manifest.json from a GitHub repo or direct manifest URL.
   * Normalizes both Mamle manifests (`name`) and Vega manifests (`display_name`).
   */
  async fetchManifest(
    repoUrl: string,
  ): Promise<{ manifests: ProviderManifest[]; resolvedBaseUrl: string }> {
    const candidates = this.getRawCandidateBases(repoUrl);
    let lastError: Error | null = null;

    for (const base of candidates) {
      const manifestUrl = `${base}/manifest.json`;
      try {
        const response = await axios.get(manifestUrl, {
          headers: DEFAULT_HEADERS,
          timeout: 12000,
        });
        if (Array.isArray(response.data)) {
          return {
            manifests: response.data.map(normalizeManifest),
            resolvedBaseUrl: base,
          };
        }
      } catch (error: any) {
        lastError = error;
      }
    }

    throw new Error(
      `Failed to fetch manifest: ${lastError?.message || 'Invalid repository'}`,
    );
  }

  /**
   * Evaluates a CommonJS module string and returns its exported object.
   */
  private evalCjsModule(
    code: string,
    baseCtx: ExtendedProviderContext,
    sharedState: Record<string, any>,
    label: string,
  ): Record<string, any> {
    const exportsObj: Record<string, any> = {};
    const moduleObj: { exports: any } = { exports: exportsObj };

    const sandboxRequire = (modName: string) => {
      if (modName === 'axios') return baseCtx.axios;
      if (modName === 'cheerio') return baseCtx.cheerio;
      return {};
    };

    try {
      const fn = new Function(
        'module',
        'exports',
        'require',
        'axios',
        'cheerio',
        'providerContext',
        'providerGlobal',
        code,
      );
      fn(
        moduleObj,
        exportsObj,
        sandboxRequire,
        baseCtx.axios,
        baseCtx.cheerio,
        baseCtx,
        sharedState,
      );
    } catch (error: any) {
      throw new Error(`${label} eval failed: ${error?.message || String(error)}`);
    }

    const exported =
      moduleObj.exports &&
      moduleObj.exports !== exportsObj &&
      Object.keys(moduleObj.exports).length > 0
        ? moduleObj.exports
        : Object.keys(exportsObj).length > 0
          ? exportsObj
          : moduleObj.exports || {};

    if (
      typeof exported.getPosts !== 'function' &&
      exported.default &&
      typeof exported.default === 'object'
    ) {
      return exported.default;
    }

    return exported;
  }

  /**
   * Builds a unified LoadedProvider interface from either a single-file bundle
   * or Vega's multi-module split exports.
   */
  private createLoadedProviderFromExports(
    manifest: ProviderManifest,
    providerId: string,
    baseCtx: ExtendedProviderContext,
    mods: {
      catalogMod: Record<string, any>;
      postsMod: Record<string, any>;
      metaMod: Record<string, any>;
      streamMod: Record<string, any>;
      episodesMod?: Record<string, any>;
    },
  ): LoadedProvider {
    const rawCatalog = mods.catalogMod.catalog;
    const rawGenres = mods.catalogMod.genres;

    const catalog: CatalogItem[] = Array.isArray(rawCatalog) ? rawCatalog : [];
    const genres: CatalogItem[] = Array.isArray(rawGenres) ? rawGenres : [];

    if (typeof mods.postsMod.getPosts !== 'function') {
      const msg = 'Extension is missing getPosts() export';
      this.providerErrors.set(providerId, msg);
      throw new Error(`${manifest.name}: ${msg}`);
    }

    this.providerErrors.delete(providerId);

    const buildInvokeArg = (extra: Record<string, any>) => ({
      ...extra,
      providerValue: manifest.value,
      provider: manifest.value,
      signal: createAbortSignalStub(),
      providerContext: baseCtx,
    });

    return {
      id: providerId,
      name: manifest.name || manifest.display_name || manifest.value,
      manifest,
      catalog,
      genres,

      getPosts: async (filter: string, page: number): Promise<Post[]> => {
        const res = await mods.postsMod.getPosts(
          buildInvokeArg({ filter, page }),
          baseCtx,
        );
        return Array.isArray(res) ? res : [];
      },

      getSearchPosts: async (query: string, page: number): Promise<Post[]> => {
        if (typeof mods.postsMod.getSearchPosts !== 'function') return [];
        const res = await mods.postsMod.getSearchPosts(
          buildInvokeArg({ searchQuery: query, page }),
          baseCtx,
        );
        return Array.isArray(res) ? res : [];
      },

      getMeta: async (link: string): Promise<MediaInfo> => {
        if (typeof mods.metaMod.getMeta !== 'function') {
          return { title: '', synopsis: '', image: '', type: 'movie' };
        }
        const info = await mods.metaMod.getMeta(
          buildInvokeArg({ link }),
          baseCtx,
        );
        return {
          title: info?.title || '',
          synopsis: info?.synopsis || '',
          image: info?.image || '',
          backdrop: info?.backdrop,
          type: info?.type === 'series' ? 'series' : 'movie',
          year: info?.year,
          genre: Array.isArray(info?.genre)
            ? info.genre
            : Array.isArray(info?.tags)
              ? info.tags
              : undefined,
          rating: info?.rating,
          imdbId: info?.imdbId,
          duration: info?.duration,
          language: info?.language,
          quality: info?.quality,
          linkList: Array.isArray(info?.linkList) ? info.linkList : undefined,
        };
      },

      getStream: async (
        link: string,
        type: 'movie' | 'series',
      ): Promise<Stream[]> => {
        if (typeof mods.streamMod.getStream !== 'function') return [];
        const res = await mods.streamMod.getStream(
          buildInvokeArg({ link, type, isDownload: false }),
          baseCtx,
        );
        return normalizeStreamList(res);
      },

      getEpisodes: async (link: string): Promise<Episode[]> => {
        if (typeof mods.episodesMod?.getEpisodes !== 'function') return [];
        const res = await mods.episodesMod.getEpisodes(
          buildInvokeArg({ url: link, link }),
          baseCtx,
        );
        if (!Array.isArray(res)) return [];
        return res.map((ep: any, idx: number) => ({
          title: ep?.title || `Episode ${idx + 1}`,
          link: ep?.link || ep?.url || '',
          episode:
            typeof ep?.episode === 'number'
              ? ep.episode
              : parseInt(String(ep?.episode || idx + 1), 10) || idx + 1,
          season: ep?.season,
          image: ep?.image,
        }));
      },
    };
  }

  private executeSingleScript(
    script: string,
    manifest: ProviderManifest,
    providerId: string,
  ): LoadedProvider {
    const sharedState: Record<string, any> = {};
    const baseCtx = createProviderContext('', providerId);
    try {
      // Built-in code is already compiled by Metro. On Hermes a script may
      // evaluate without throwing yet expose aliased CommonJS export getters.
      const localFilmy = manifest.value === 'filmy4wap' && providerId.startsWith('local/');
      const mod = localFilmy
        ? filmy4wapStatic
        : this.evalCjsModule(script, baseCtx, sharedState, manifest.name);
      if (manifest.value === 'filmy4wap' && (!Array.isArray(mod.catalog) || !mod.catalog.length)) {
        throw new Error('Filmy4wap did not export a catalog');
      }
      const baseUrl = mod.baseUrl || mod.BASE_URL || '';
      const ctx = baseUrl
        ? createProviderContext(baseUrl, providerId)
        : baseCtx;
      return this.createLoadedProviderFromExports(manifest, providerId, ctx, {
        catalogMod: mod,
        postsMod: mod,
        metaMod: mod,
        streamMod: mod,
        episodesMod: mod,
      });
    } catch (error: any) {
      // Fallback to Metro-compiled static built-in if runtime eval fails on any device
      if (manifest.value === 'filmy4wap') {
        console.warn(
          '[Sandbox] Falling back to static filmy4wap module:',
          error?.message,
        );
        const fallbackCtx = createProviderContext(
          filmy4wapStatic.BASE_URL,
          providerId,
        );
        return this.createLoadedProviderFromExports(
          manifest,
          providerId,
          fallbackCtx,
          {
            catalogMod: filmy4wapStatic,
            postsMod: filmy4wapStatic,
            metaMod: filmy4wapStatic,
            streamMod: filmy4wapStatic,
            episodesMod: filmy4wapStatic,
          },
        );
      }
      const msg = error?.message || String(error);
      this.providerErrors.set(providerId, msg);
      throw new Error(msg);
    }
  }

  private executeVegaModules(
    modules: VegaModulesBundle,
    manifest: ProviderManifest,
    providerId: string,
  ): LoadedProvider {
    const sharedState: Record<string, any> = {};
    const baseCtx = createProviderContext('', providerId);
    try {
      const catalogMod = this.evalCjsModule(
        modules.catalog,
        baseCtx,
        sharedState,
        `${manifest.name}/catalog`,
      );
      const postsMod = this.evalCjsModule(
        modules.posts,
        baseCtx,
        sharedState,
        `${manifest.name}/posts`,
      );
      const metaMod = this.evalCjsModule(
        modules.meta,
        baseCtx,
        sharedState,
        `${manifest.name}/meta`,
      );
      const streamMod = this.evalCjsModule(
        modules.stream,
        baseCtx,
        sharedState,
        `${manifest.name}/stream`,
      );
      const episodesMod = modules.episodes
        ? this.evalCjsModule(
            modules.episodes,
            baseCtx,
            sharedState,
            `${manifest.name}/episodes`,
          )
        : undefined;

      return this.createLoadedProviderFromExports(manifest, providerId, baseCtx, {
        catalogMod,
        postsMod,
        metaMod,
        streamMod,
        episodesMod,
      });
    } catch (error: any) {
      const msg = error?.message || String(error);
      this.providerErrors.set(providerId, msg);
      throw new Error(msg);
    }
  }

  private executeCachedPayload(
    rawPayload: string,
    manifest: ProviderManifest,
    providerId: string,
  ): LoadedProvider {
    if (rawPayload.trimStart().startsWith('{')) {
      const parsed = JSON.parse(rawPayload);
      if (parsed && parsed.__format === 'vega' && parsed.modules) {
        return this.executeVegaModules(parsed.modules, manifest, providerId);
      }
    }
    return this.executeSingleScript(rawPayload, manifest, providerId);
  }

  /**
   * Fetches, caches, and loads a provider (auto-detects Vega split format vs Mamle single bundle).
   */
  async loadProvider(
    repoUrl: string,
    manifest: ProviderManifest,
    providerId: string,
    forceRefresh = false,
  ): Promise<LoadedProvider> {
    if (!forceRefresh) {
      const existing = this.loadedProviders.get(providerId);
      if (existing && existing.manifest.version === manifest.version) {
        return existing;
      }

      const cached = await this.readCachedPayload(providerId);
      if (cached) {
        try {
          const provider = this.executeCachedPayload(
            cached,
            manifest,
            providerId,
          );
          this.loadedProviders.set(providerId, provider);
          this.providerErrors.delete(providerId);
          return provider;
        } catch {
          await this.deleteCachedPayload(providerId);
        }
      }
    }

    const candidates = this.getRawCandidateBases(repoUrl);
    let lastError: Error | null = null;
    const subPath = manifest.path
      ? manifest.path.replace(/^\/+|\/+$/g, '')
      : `dist/${manifest.value}`;

    for (const base of candidates) {
      // 1. Try Vega multi-module layout first if display_name or vega format
      const tryVega = async (): Promise<LoadedProvider> => {
        const filesBase = `${base}/${subPath}`;
        const [catalog, posts, meta, stream] = await Promise.all([
          axios
            .get(`${filesBase}/catalog.js`, {
              headers: DEFAULT_HEADERS,
              timeout: 15000,
              responseType: 'text',
            })
            .then((r) => String(r.data)),
          axios
            .get(`${filesBase}/posts.js`, {
              headers: DEFAULT_HEADERS,
              timeout: 15000,
              responseType: 'text',
            })
            .then((r) => String(r.data)),
          axios
            .get(`${filesBase}/meta.js`, {
              headers: DEFAULT_HEADERS,
              timeout: 15000,
              responseType: 'text',
            })
            .then((r) => String(r.data)),
          axios
            .get(`${filesBase}/stream.js`, {
              headers: DEFAULT_HEADERS,
              timeout: 15000,
              responseType: 'text',
            })
            .then((r) => String(r.data)),
        ]);

        let episodes: string | undefined;
        try {
          const epRes = await axios.get(`${filesBase}/episodes.js`, {
            headers: DEFAULT_HEADERS,
            timeout: 10000,
            responseType: 'text',
          });
          if (typeof epRes.data === 'string' && epRes.data.trim()) {
            episodes = epRes.data;
          }
        } catch {
          // optional for movie-only providers
        }

        return this.loadProviderFromVegaModules(
          { catalog, posts, meta, stream, episodes },
          manifest,
          providerId,
        );
      };

      // 2. Try Mamle single-file layout
      const trySingle = async (): Promise<LoadedProvider> => {
        const scriptUrl = `${base}/dist/${manifest.value}.js`;
        const response = await axios.get(scriptUrl, {
          headers: DEFAULT_HEADERS,
          timeout: 15000,
          responseType: 'text',
        });
        const script =
          typeof response.data === 'string'
            ? response.data
            : JSON.stringify(response.data);
        return this.loadProviderFromScript(script, manifest, providerId);
      };

      const isVegaHint =
        Boolean(manifest.display_name) || manifest.moduleFormat === 'vega';

      if (isVegaHint) {
        try {
          return await tryVega();
        } catch (err: any) {
          lastError = err;
          try {
            return await trySingle();
          } catch (e2: any) {
            lastError = e2;
          }
        }
      } else {
        try {
          return await trySingle();
        } catch (err: any) {
          lastError = err;
          try {
            return await tryVega();
          } catch (e2: any) {
            lastError = e2;
          }
        }
      }
    }

    const msg = `Failed to load ${manifest.name}: ${lastError?.message || 'Bundle not found'}`;
    this.providerErrors.set(providerId, msg);
    throw new Error(msg);
  }

  async loadProviderFromScript(
    script: string,
    manifest: ProviderManifest,
    providerId: string,
  ): Promise<LoadedProvider> {
    const provider = this.executeSingleScript(script, manifest, providerId);
    this.loadedProviders.set(providerId, provider);
    this.providerErrors.delete(providerId);
    await this.saveCachedPayload(providerId, script);
    return provider;
  }

  async loadProviderFromVegaModules(
    modules: VegaModulesBundle,
    manifest: ProviderManifest,
    providerId: string,
  ): Promise<LoadedProvider> {
    const provider = this.executeVegaModules(modules, manifest, providerId);
    this.loadedProviders.set(providerId, provider);
    this.providerErrors.delete(providerId);
    await this.saveCachedPayload(
      providerId,
      JSON.stringify({ __format: 'vega', modules }),
    );
    return provider;
  }

  async hydrateProvider(
    provider: InstalledProvider,
    repoUrl: string,
    manifest?: ProviderManifest,
  ): Promise<LoadedProvider | null> {
    if (this.loadedProviders.has(provider.id)) {
      return this.loadedProviders.get(provider.id)!;
    }

    const effectiveManifest: ProviderManifest = manifest || {
      name: provider.name,
      value: provider.value,
      version: provider.version,
      icon: provider.icon,
      description: provider.description,
      type: 'global',
      language: provider.language,
      disabled: !provider.enabled,
      path: provider.path,
      moduleFormat: provider.moduleFormat,
    };

    try {
      const cached = await this.readCachedPayload(provider.id);
      if (cached) {
        try {
          const loaded = this.executeCachedPayload(
            cached,
            effectiveManifest,
            provider.id,
          );
          this.loadedProviders.set(provider.id, loaded);
          this.providerErrors.delete(provider.id);
          return loaded;
        } catch {
          await this.deleteCachedPayload(provider.id);
        }
      }

      if (repoUrl && repoUrl !== 'local://bundled') {
        return await this.loadProvider(
          repoUrl,
          effectiveManifest,
          provider.id,
        );
      }
    } catch (error: any) {
      const msg = error?.message || 'Failed to hydrate extension';
      this.providerErrors.set(provider.id, msg);
      console.warn(
        `[Sandbox] Failed to hydrate provider ${provider.name}:`,
        msg,
      );
    }

    return null;
  }

  getProvider(providerId: string): LoadedProvider | undefined {
    return this.loadedProviders.get(providerId);
  }

  getAllProviders(): LoadedProvider[] {
    return Array.from(this.loadedProviders.values());
  }

  async unloadProvider(providerId: string): Promise<void> {
    this.loadedProviders.delete(providerId);
    this.providerErrors.delete(providerId);
    await this.deleteCachedPayload(providerId);
  }
}

export const sandboxRuntime = new SandboxRuntime();
export default sandboxRuntime;

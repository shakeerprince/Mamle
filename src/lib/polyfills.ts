// ============================================================
// React Native Runtime Polyfills
// React Native's built-in URL class throws "not implemented" on
// .origin, .hostname, .pathname, .search, etc., and RN's ES6 Promise
// lacks Promise.allSettled. Both are used by extractors & extensions.
// ============================================================

const URL_REGEX =
  /^(https?:)\/\/([^/:?#]+)(?::(\d+))?([^?#]*)(\?[^#]*)?(#.*)?$/i;

class SafeURLSearchParams {
  private pairs: Array<[string, string]> = [];

  constructor(init?: string | Record<string, string> | Array<[string, string]>) {
    if (!init) return;
    if (typeof init === 'string') {
      const cleaned = init.startsWith('?') ? init.slice(1) : init;
      if (!cleaned) return;
      for (const part of cleaned.split('&')) {
        if (!part) continue;
        const eqIdx = part.indexOf('=');
        const k = eqIdx >= 0 ? part.slice(0, eqIdx) : part;
        const v = eqIdx >= 0 ? part.slice(eqIdx + 1) : '';
        try {
          this.pairs.push([
            decodeURIComponent(k.replace(/\+/g, ' ')),
            decodeURIComponent(v.replace(/\+/g, ' ')),
          ]);
        } catch {
          this.pairs.push([k, v]);
        }
      }
    } else if (Array.isArray(init)) {
      for (const [k, v] of init) {
        this.pairs.push([String(k), String(v)]);
      }
    } else if (typeof init === 'object') {
      for (const key of Object.keys(init)) {
        this.pairs.push([key, String(init[key])]);
      }
    }
  }

  get(name: string): string | null {
    const found = this.pairs.find(([k]) => k === name);
    return found ? found[1] : null;
  }

  getAll(name: string): string[] {
    return this.pairs.filter(([k]) => k === name).map(([, v]) => v);
  }

  has(name: string): boolean {
    return this.pairs.some(([k]) => k === name);
  }

  append(name: string, value: string): void {
    this.pairs.push([String(name), String(value)]);
  }

  set(name: string, value: string): void {
    this.pairs = this.pairs.filter(([k]) => k !== name);
    this.pairs.push([String(name), String(value)]);
  }

  delete(name: string): void {
    this.pairs = this.pairs.filter(([k]) => k !== name);
  }

  forEach(cb: (value: string, key: string) => void): void {
    for (const [k, v] of this.pairs) {
      cb(v, k);
    }
  }

  toString(): string {
    return this.pairs
      .map(
        ([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`,
      )
      .join('&');
  }
}

class SafeURL {
  protocol = '';
  hostname = '';
  port = '';
  username = '';
  password = '';
  private _pathname = '/';
  private _hash = '';
  private _searchParams: SafeURLSearchParams;

  constructor(urlInput: string, base?: string | SafeURL) {
    let resolved = String(urlInput || '').trim();

    if (base && !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(resolved)) {
      const baseStr = typeof base === 'string' ? base : base.href;
      const baseMatch = baseStr.match(URL_REGEX);
      if (!baseMatch) {
        throw new TypeError(`Invalid base URL: ${baseStr}`);
      }
      const origin = `${baseMatch[1]}//${baseMatch[2]}${baseMatch[3] ? `:${baseMatch[3]}` : ''}`;
      if (resolved.startsWith('//')) {
        resolved = `${baseMatch[1]}${resolved}`;
      } else if (resolved.startsWith('/')) {
        resolved = `${origin}${resolved}`;
      } else if (resolved.startsWith('?') || resolved.startsWith('#')) {
        resolved = `${origin}${baseMatch[4] || '/'}${resolved}`;
      } else {
        const dir = (baseMatch[4] || '/').replace(/\/[^/]*$/, '/');
        resolved = `${origin}${dir}${resolved}`;
      }
    }

    const m = resolved.match(URL_REGEX);
    if (!m) {
      throw new TypeError(`Invalid URL: ${resolved}`);
    }

    this.protocol = m[1].toLowerCase();
    const authHost = m[2];
    const atIdx = authHost.lastIndexOf('@');
    if (atIdx >= 0) {
      const creds = authHost.slice(0, atIdx);
      const colonIdx = creds.indexOf(':');
      this.username = colonIdx >= 0 ? creds.slice(0, colonIdx) : creds;
      this.password = colonIdx >= 0 ? creds.slice(colonIdx + 1) : '';
      this.hostname = authHost.slice(atIdx + 1);
    } else {
      this.hostname = authHost;
    }

    this.port = m[3] || '';
    this._pathname = m[4] || '/';
    this._searchParams = new SafeURLSearchParams(m[5] || '');
    this._hash = m[6] && m[6] !== '#' ? m[6] : '';
  }

  get pathname(): string {
    return this._pathname;
  }

  set pathname(value: string) {
    const raw = String(value || '');
    this._pathname = raw.startsWith('/') ? raw : `/${raw}`;
  }

  get search(): string {
    const q = this._searchParams.toString();
    return q ? `?${q}` : '';
  }

  set search(value: string) {
    const raw = String(value || '').replace(/^\?/, '');
    this._searchParams = new SafeURLSearchParams(raw);
  }

  get hash(): string {
    return this._hash;
  }

  set hash(value: string) {
    const raw = String(value || '').replace(/^#/, '');
    this._hash = raw ? `#${raw}` : '';
  }

  get host(): string {
    return this.port ? `${this.hostname}:${this.port}` : this.hostname;
  }

  get origin(): string {
    return `${this.protocol}//${this.host}`;
  }

  get searchParams(): SafeURLSearchParams {
    return this._searchParams;
  }

  get href(): string {
    return `${this.origin}${this._pathname}${this.search}${this._hash}`;
  }

  toString(): string {
    return this.href;
  }

  toJSON(): string {
    return this.href;
  }
}

// Preserve RN's URL.createObjectURL / revokeObjectURL if present
const existingURL: any = (globalThis as any).URL;
let needsURLPatch = false;
if (!existingURL) {
  needsURLPatch = true;
} else {
  try {
    const test = new existingURL('https://example.com/a?b=1');
    if (
      test.origin !== 'https://example.com' ||
      test.hostname !== 'example.com'
    ) {
      needsURLPatch = true;
    }
  } catch {
    needsURLPatch = true;
  }
}

if (needsURLPatch) {
  if (existingURL?.createObjectURL) {
    (SafeURL as any).createObjectURL = existingURL.createObjectURL.bind(existingURL);
  }
  if (existingURL?.revokeObjectURL) {
    (SafeURL as any).revokeObjectURL = existingURL.revokeObjectURL.bind(existingURL);
  }
  (globalThis as any).URL = SafeURL;
}

if (!(globalThis as any).URLSearchParams) {
  (globalThis as any).URLSearchParams = SafeURLSearchParams;
} else {
  try {
    const p = new (globalThis as any).URLSearchParams('a=1&b=2');
    if (typeof p.get !== 'function' || p.get('a') !== '1') {
      (globalThis as any).URLSearchParams = SafeURLSearchParams;
    }
  } catch {
    (globalThis as any).URLSearchParams = SafeURLSearchParams;
  }
}

if (typeof (Promise as any).allSettled !== 'function') {
  (Promise as any).allSettled = function <T>(
    iterable: Iterable<T | PromiseLike<T>>,
  ) {
    return Promise.all(
      Array.from(iterable).map((item) =>
        Promise.resolve(item).then(
          (value) => ({ status: 'fulfilled' as const, value }),
          (reason) => ({ status: 'rejected' as const, reason }),
        ),
      ),
    );
  };
}

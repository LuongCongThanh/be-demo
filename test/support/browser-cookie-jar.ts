import type { Response } from 'supertest';

interface StoredCookie {
  name: string;
  value: string;
  path: string;
}

/** RFC 6265 §5.1.4 path-match. */
function pathMatches(requestPath: string, cookiePath: string): boolean {
  if (requestPath === cookiePath) return true;
  if (!requestPath.startsWith(cookiePath)) return false;
  return cookiePath.endsWith('/') || requestPath[cookiePath.length] === '/';
}

function isDeletion(attributes: Map<string, string>): boolean {
  const maxAge = attributes.get('max-age');
  if (maxAge !== undefined) return Number(maxAge) <= 0;
  const expires = attributes.get('expires');
  return expires !== undefined && Date.parse(expires) <= Date.now();
}

/**
 * Cookie jar acting like a browser on the production https origin: it keeps what `Set-Cookie` says and sends a
 * cookie only to paths its `Path` matches, so a test sees exactly which requests carry the refresh cookie
 * (`Path=/api/v1/auth`). `Secure` cookies are sent because production is https; `HttpOnly` changes nothing here (no
 * page script). supertest's own agent cannot be used: it drops `Secure` cookies over the plain http test server.
 */
export class BrowserCookieJar {
  private readonly cookies = new Map<string, StoredCookie>();

  store(response: Response): void {
    const header = response.headers['set-cookie'] as unknown as string[] | string | undefined;
    for (const line of [header ?? []].flat()) {
      const [pair, ...rest] = line.split(';');
      const eq = pair.indexOf('=');
      const name = pair.slice(0, eq).trim();
      const value = pair.slice(eq + 1).trim();
      const attributes = new Map(
        rest.map((attr) => {
          const [key, ...v] = attr.split('=');
          return [key.trim().toLowerCase(), v.join('=').trim()] as const;
        }),
      );
      const path = attributes.get('path') || '/';
      const key = `${name};${path}`;
      if (isDeletion(attributes)) this.cookies.delete(key);
      else this.cookies.set(key, { name, value, path });
    }
  }

  /** The `Cookie` header a browser would send to `path`, or `undefined` when it would send none. */
  headerFor(path: string): string | undefined {
    const matching = [...this.cookies.values()].filter((c) => pathMatches(path, c.path)).sort((a, b) => b.path.length - a.path.length);
    return matching.length ? matching.map((c) => `${c.name}=${c.value}`).join('; ') : undefined;
  }

  valueOf(name: string): string | undefined {
    return [...this.cookies.values()].find((c) => c.name === name)?.value;
  }
}

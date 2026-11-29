import { UnavailableError } from '#src/common/errors/business-errors.js';

const TIMEOUT_MS = 10_000;

/** POST JSON tới Cổng và đọc object JSON trả về. Mạng lỗi, HTTP khác 2xx hay body lạ → `UnavailableError`. */
export async function postJson(
  url: string,
  body: Record<string, unknown>,
  provider: string,
): Promise<Record<string, unknown>> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    throw new UnavailableError(`${provider} is unavailable`, { cause: error });
  }
  if (!response.ok) throw new UnavailableError(`${provider} returned HTTP ${response.status}`);
  let parsed: unknown;
  try {
    parsed = await response.json();
  } catch (error) {
    throw new UnavailableError(`${provider} returned invalid JSON`, { cause: error });
  }
  if (!isRecord(parsed)) throw new UnavailableError(`${provider} returned an invalid response`);
  return parsed;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Chuỗi hoặc số thành chuỗi; giá trị khác (object, null, thiếu) thành `undefined`. */
export function scalar(value: unknown): string | undefined {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : undefined;
}

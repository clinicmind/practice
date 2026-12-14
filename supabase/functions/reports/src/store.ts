import { createDrive, DriveError, type DriveEnv, type FetchFn } from './drive';

/**
 * Where the text of a report lives. Two places, chosen per row by `reports.store` (0009):
 *  - 'drive':    the owner's Google Drive (the first design; rows written before 0009).
 *  - 'supabase': the private Storage bucket `practice-submissions`, read and written only here, with the
 *                service role. The bucket has no client policy, so a browser can never reach it.
 * New text goes to REPORTS_STORE (default 'supabase', the owner's choice on 2026-12-14).
 * Nothing here logs, and no error carries a key or any text from a report.
 */
export type StoreName = 'drive' | 'supabase';
export type StoreEnv = DriveEnv & { SUPABASE_URL?: string; SUPABASE_ANON_KEY?: string; SUPABASE_SERVICE_ROLE_KEY?: string; REPORTS_STORE?: string };

export const BUCKET = 'practice-submissions';

/** The text could not be stored or read in Supabase Storage. Never carries detail. */
export class StoreError extends Error {
  constructor() {
    super('store_unavailable');
  }
}

export type Store = {
  /** Writes the text under the cohort's folder. Returns the id to keep in `reports.drive_file_id`. */
  createFile(cohortFolder: string, name: string, text: string): Promise<string>;
  /** The text, or null when it is gone. */
  readFile(id: string): Promise<string | null>;
  /** Already gone counts as deleted. */
  deleteFile(id: string): Promise<void>;
  /** Proves the store answers. */
  check(): Promise<void>;
};

export const newStoreName = (env: StoreEnv): StoreName => (env.REPORTS_STORE === 'drive' ? 'drive' : 'supabase');

export function openStore(name: StoreName, env: StoreEnv, fetchFn: FetchFn): Store {
  return name === 'drive' ? createDrive(env, fetchFn) : createSupabaseStore(env, fetchFn);
}

const SAFE_PATH = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.txt$/i;

export function createSupabaseStore(env: StoreEnv, fetchFn: FetchFn): Store {
  const { SUPABASE_URL: url, SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: service } = env;
  const headers = (extra: Record<string, string> = {}) => ({ apikey: anon ?? '', Authorization: `Bearer ${service ?? ''}`, ...extra });
  const object = (path: string) => {
    // Only ids we made ourselves: a cohort uuid and a report uuid. Anything else is refused before any call.
    if (!SAFE_PATH.test(path)) throw new StoreError();
    return `${url}/storage/v1/object/${BUCKET}/${path}`;
  };
  async function send(target: string, init: RequestInit): Promise<Response> {
    if (!url || !anon || !service) throw new StoreError();
    try {
      return await fetchFn(target, init);
    } catch {
      throw new StoreError();
    }
  }
  // Storage answers a missing object with 404, or with 400 and statusCode "404" in the body.
  const missing = async (res: Response) => {
    if (res.status === 404) return true;
    if (res.status !== 400) return false;
    const j = (await res.clone().json().catch(() => ({}))) as { statusCode?: string | number; error?: string };
    return String(j.statusCode) === '404' || j.error === 'not_found';
  };

  return {
    async createFile(cohortFolder, name, text) {
      const path = `${cohortFolder}/${name}`;
      const res = await send(object(path), {
        method: 'POST',
        headers: headers({ 'Content-Type': 'text/plain', 'x-upsert': 'false' }),
        body: new TextEncoder().encode(text),
      });
      if (!res.ok) throw new StoreError();
      return path;
    },
    async readFile(id) {
      const res = await send(object(id), { headers: headers() });
      if (await missing(res)) return null;
      if (!res.ok) throw new StoreError();
      return new TextDecoder('utf-8').decode(await res.arrayBuffer());
    },
    async deleteFile(id) {
      const res = await send(object(id), { method: 'DELETE', headers: headers() });
      if (res.ok || (await missing(res))) return;
      throw new StoreError();
    },
    async check() {
      const res = await send(`${url}/storage/v1/bucket/${BUCKET}`, { headers: headers() });
      if (!res.ok) throw new StoreError();
    },
  };
}

export { DriveError };

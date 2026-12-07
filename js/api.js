// Supabase 방명록 함수(RPC) 부르기. 공개용 키로는 함수만 부를 수 있다 (표 직접 접근은 막혀 있음).
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './config.js';

export class ApiError extends Error {
  constructor(code, detail = '') {
    super(`${code}${detail ? `: ${detail}` : ''}`);
    this.name = 'ApiError';
    this.code = code; // 'network' | 'timeout' | 'too_soon' | 'invalid' | 'server'
  }
}

async function errorFrom(res) {
  let body = null;
  try { body = await res.json(); } catch { /* 본문 없음 */ }
  const msg = (body && body.message) || '';
  if (msg === 'too_soon') return new ApiError('too_soon');
  if ((body && body.code === '22023') || msg.startsWith('invalid')) return new ApiError('invalid', msg);
  return new ApiError('server', String(res.status));
}

export async function rpc(name, args = {}, { fetchImpl = globalThis.fetch, timeoutMs = 10000 } = {}) {
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      if (ctrl) ctrl.abort();
      reject(new ApiError('timeout'));
    }, timeoutMs);
  });
  const call = (async () => {
    let res;
    try {
      res = await fetchImpl(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_PUBLISHABLE_KEY,
          Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(args),
        signal: ctrl ? ctrl.signal : undefined,
      });
    } catch (e) {
      throw new ApiError('network', e && e.message);
    }
    if (!res.ok) throw await errorFrom(res);
    try { return await res.json(); } catch { throw new ApiError('server', 'bad json'); }
  })();
  try {
    return await Promise.race([call, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export const addPost = (name, message, workId = null, opts) =>
  rpc('add_post', { p_name: name, p_message: message, p_work_id: workId }, opts);

export const listPosts = ({ workId = null, limit = 50, before = null } = {}, opts) =>
  rpc('list_posts', { p_work_id: workId, p_limit: limit, p_before: before }, opts);

export const addLike = async (target, opts) => Number(await rpc('add_like', { p_target: target }, opts));

export async function likeCounts(targets, opts) {
  const rows = await rpc('like_counts', { p_targets: targets }, opts);
  const out = Object.fromEntries(targets.map((t) => [t, 0]));
  (rows || []).forEach((r) => { out[r.target] = Number(r.n); });
  return out;
}

export const addVisit = async (opts) => Number(await rpc('add_visit', {}, opts));
export const visitCount = async (opts) => Number(await rpc('visit_count', {}, opts));

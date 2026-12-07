// 방명록·작품 이야기·좋아요·다녀간 수. 글은 textContent 로만 넣는다 (HTML 실행 막기).
import { addLike, addPost, addVisit, likeCounts, listPosts, visitCount } from './api.js';

export const NAME_MAX = 20;
export const MESSAGE_MAX = 500;

const chars = (s) => [...s].length; // 서버(char_length)와 같게 글자 수를 센다

function defaultStorage() {
  try { return globalThis.localStorage; } catch { return null; }
}

export function validatePost(name, message) {
  const n = (name || '').trim();
  const m = (message || '').trim();
  if (!n) return { ok: false, error: '이름을 적어 주세요. 별명도 괜찮아요.' };
  if (chars(n) > NAME_MAX) return { ok: false, error: `이름은 ${NAME_MAX}자까지 쓸 수 있어요.` };
  if (!m) return { ok: false, error: '남길 말을 적어 주세요.' };
  if (chars(m) > MESSAGE_MAX) return { ok: false, error: `글은 ${MESSAGE_MAX}자까지 쓸 수 있어요.` };
  return { ok: true };
}

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

function formatDate(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('ko-KR');
}

export function renderPost(post, { titles = {} } = {}) {
  const li = el('li', 'post');
  const head = el('p', 'post-head');
  head.append(el('span', 'post-name', post.name), el('span', 'post-date', formatDate(post.created_at)));
  li.appendChild(head);
  if (post.work_id) {
    const t = titles[post.work_id];
    li.appendChild(el('p', 'post-about', t ? `〈${t}〉 앞에서` : '작품 앞에서'));
  }
  li.appendChild(el('p', 'post-msg', post.message));
  return li;
}

// ---- 좋아요: 같은 브라우저에서 대상마다 한 번 ----
const likeKey = (t) => `misook:like:${t}`;

export function hasLiked(target, storage = defaultStorage()) {
  try { return !!storage && storage.getItem(likeKey(target)) === '1'; } catch { return false; }
}

export function likeOnce(target, storage = defaultStorage()) {
  if (hasLiked(target, storage)) return false;
  try { if (storage) storage.setItem(likeKey(target), '1'); } catch { /* 기억 못 해도 좋아요는 된다 */ }
  return true;
}

// ---- 다녀간 수: 같은 브라우저에서 하루 한 번 ----
export function visitOncePerDay(storage, today) {
  try {
    if (storage && storage.getItem('misook:visit') === today) return false;
    if (storage) storage.setItem('misook:visit', today);
  } catch { /* 기억 못 하면 그냥 센다 */ }
  return true;
}

export function localToday(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// 다녀간 분 수를 돌려준다. 실패하면 null.
export async function countVisit(storage = defaultStorage(), today = localToday()) {
  try {
    return visitOncePerDay(storage, today) ? await addVisit() : await visitCount();
  } catch {
    return null;
  }
}

// ---- 좋아요 버튼 ----
export function mountLikeButton(container, target, { label = '좋아요' } = {}) {
  const btn = el('button', 'btn like-btn');
  btn.type = 'button';
  const heart = el('span', 'heart', '♡');
  heart.setAttribute('aria-hidden', 'true');
  const count = el('span', 'like-n');
  count.hidden = true;
  btn.append(heart, ` ${label}`, count);
  const setPressed = (on) => {
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    heart.textContent = on ? '♥' : '♡';
  };
  const setCount = (n) => {
    if (typeof n === 'number' && Number.isFinite(n)) {
      count.textContent = ` ${n}`;
      count.hidden = false;
    }
  };
  setPressed(hasLiked(target));
  likeCounts([target]).then((c) => setCount(c[target])).catch(() => { count.hidden = true; });
  btn.addEventListener('click', async () => {
    if (hasLiked(target) || btn.disabled) return;
    btn.disabled = true;
    try {
      const n = await addLike(target);
      likeOnce(target);
      setPressed(true);
      setCount(n);
    } catch {
      btn.title = '잠시 후 다시 눌러 주세요';
    } finally {
      btn.disabled = false;
    }
  });
  container.appendChild(btn);
  return btn;
}

// ---- 방명록 / 작품 이야기 ----
const FAIL = '잠시 후 다시 시도해 주세요.';

export function mountGuestbook(container, {
  workId = null, limit = 50, titles = {}, compact = false, emptyText = '아직 남긴 글이 없어요. 첫 글을 남겨 주세요.',
} = {}) {
  const storage = defaultStorage();
  const form = el('form', 'gb-form');
  form.noValidate = true;
  const nameLabel = el('label', 'gb-label', '이름');
  const nameInput = el('input', 'gb-name');
  nameInput.type = 'text';
  nameInput.placeholder = '별명도 괜찮아요';
  nameInput.autocomplete = 'nickname';
  try { nameInput.value = (storage && storage.getItem('misook:name')) || ''; } catch { /* 없음 */ }
  nameLabel.appendChild(nameInput);
  const msgLabel = el('label', 'gb-label', workId ? '이 작품에 남길 이야기' : '남길 말');
  const msgInput = el('textarea', 'gb-message');
  msgInput.rows = compact ? 3 : 4;
  msgLabel.appendChild(msgInput);
  const row = el('div', 'gb-row');
  const left = el('span', 'gb-left', `${MESSAGE_MAX}자 남음`);
  const submit = el('button', 'btn solid gb-submit', '남기기');
  submit.type = 'submit';
  row.append(left, submit);
  const note = el('p', 'gb-note');
  note.setAttribute('aria-live', 'polite');
  form.append(nameLabel, msgLabel, row, note);

  const list = el('ul', 'gb-list');
  const status = el('p', 'gb-status', '불러오는 중…');
  const more = el('button', 'btn gb-more', '더 보기');
  more.type = 'button';
  more.hidden = true;

  let formWrap = form;
  if (compact) {
    const toggle = el('button', 'gb-toggle', '이야기 남기기');
    toggle.type = 'button';
    toggle.setAttribute('aria-expanded', 'false');
    form.hidden = true;
    toggle.addEventListener('click', () => {
      form.hidden = !form.hidden;
      toggle.setAttribute('aria-expanded', form.hidden ? 'false' : 'true');
      if (!form.hidden) (nameInput.value ? msgInput : nameInput).focus();
    });
    formWrap = el('div', 'gb-form-wrap');
    formWrap.append(toggle, form);
  }
  if (compact) container.append(list, status, more, formWrap);
  else container.append(form, el('h3', 'gb-heading', '남긴 글'), list, status, more);

  msgInput.addEventListener('input', () => {
    const rest = MESSAGE_MAX - chars(msgInput.value.trim());
    left.textContent = rest >= 0 ? `${rest}자 남음` : `${-rest}자 넘었어요`;
    left.classList.toggle('over', rest < 0);
  });

  let oldest = null;
  async function load() {
    more.disabled = true;
    try {
      const rows = await listPosts({ workId, limit, before: oldest });
      rows.forEach((p) => list.appendChild(renderPost(p, { titles })));
      if (rows.length) oldest = rows[rows.length - 1].id;
      status.textContent = list.children.length ? '' : emptyText;
      status.hidden = !!list.children.length;
      more.hidden = compact || rows.length < limit;
    } catch {
      status.textContent = `방명록을 불러오지 못했습니다. ${FAIL}`;
      status.hidden = false;
    } finally {
      more.disabled = false;
    }
  }
  more.addEventListener('click', load);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (submit.disabled) return;
    const v = validatePost(nameInput.value, msgInput.value);
    if (!v.ok) { note.textContent = v.error; return; }
    submit.disabled = true;
    submit.textContent = '남기는 중…';
    note.textContent = '';
    try {
      const row = await addPost(nameInput.value.trim(), msgInput.value.trim(), workId);
      list.prepend(renderPost(row, { titles }));
      status.hidden = true;
      if (compact && list.children.length > limit) list.lastElementChild.remove();
      try { if (storage) storage.setItem('misook:name', nameInput.value.trim()); } catch { /* 없음 */ }
      msgInput.value = '';
      msgInput.dispatchEvent(new Event('input'));
      note.textContent = '남겨 주셔서 고맙습니다.';
    } catch (err) {
      note.textContent = err && err.code === 'too_soon' ? '조금 뒤에 다시 남겨 주세요.' : FAIL;
    } finally {
      submit.disabled = false;
      submit.textContent = '남기기';
    }
  });

  load();
  return { reload: () => { list.replaceChildren(); oldest = null; return load(); } };
}

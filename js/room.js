// 전시실: 한 화면에 그림 한 점. 넘기기·밀기·키보드·크게 보기.
import {
  findPosition, imagePath, loadGallery, metaLines, nextPosition, prevPosition,
} from './data.js';
import { SITE_URL } from './config.js';
import { mountShareButton, shareUrl } from './share.js';
import { countVisit, mountGuestbook, mountLikeButton } from './guestbook.js';

// ---------- 순수 함수 (시험 대상) ----------
export function parseLocation(search, hash) {
  const roomId = new URLSearchParams(search).get('r');
  const raw = (hash || '').replace(/^#/, '');
  const index = /^\d+$/.test(raw) ? Number(raw) : null;
  return { roomId: roomId || null, index };
}

export function buildUrl(roomId, index) {
  return `room.html?r=${encodeURIComponent(roomId)}#${index}`;
}

export function formatCount(index, total) {
  const width = Math.max(2, String(total).length);
  const pad = (n) => String(n).padStart(width, '0');
  return `${pad(index)} / ${pad(total)}`;
}

export function romanRoom(i) {
  const map = [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let n = i + 1;
  let out = '';
  for (const [v, s] of map) while (n >= v) { out += s; n -= v; }
  return out;
}

export function swipeDirection(dx, dy) {
  if (Math.abs(dx) < 50 || Math.abs(dy) > Math.abs(dx)) return null;
  return dx < 0 ? 'next' : 'prev';
}

// ---------- 화면 ----------
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

const ENTRANCE_MS = 2800; // 입구 화면(어느 전시실인지) 보여 주는 시간
const ENTRANCE_FADE_MS = 500;

function setupBackground() {
  const layers = [...document.querySelectorAll('.room-bg')];
  let front = 0;
  return (url) => {
    const next = layers[1 - front];
    next.style.backgroundImage = `url("${url}")`;
    next.classList.add('on');
    layers[front].classList.remove('on');
    front = 1 - front;
  };
}

function preload(src) {
  const i = new Image();
  i.src = src;
}

function setupLightbox() {
  const box = document.getElementById('lightbox');
  const img = box.querySelector('img');
  const closeBtn = box.querySelector('.close');
  let returnFocus = null;
  function close() {
    box.hidden = true;
    box.classList.remove('zoomed');
    document.body.classList.remove('no-scroll');
    if (returnFocus) returnFocus.focus();
  }
  box.addEventListener('click', (e) => {
    if (e.target === img) box.classList.toggle('zoomed');
    else if (e.target === box || e.target === closeBtn) close();
  });
  document.addEventListener('keydown', (e) => {
    if (!box.hidden && e.key === 'Escape') close();
  });
  return {
    open(work, from) {
      returnFocus = from;
      img.src = imagePath(work, 'large');
      img.alt = work.title;
      box.hidden = false;
      document.body.classList.add('no-scroll');
      closeBtn.focus();
    },
    isOpen: () => !box.hidden,
  };
}

async function main() {
  const stage = document.getElementById('stage');
  let g;
  try {
    g = await loadGallery();
  } catch {
    stage.replaceChildren(el('p', 'room-error', '작품 목록을 불러오지 못했습니다. 잠시 후 다시 열어 주세요.'));
    return;
  }
  const setBg = setupBackground();
  countVisit();
  const lightbox = setupLightbox();
  const entrance = document.getElementById('entrance');
  const counter = document.getElementById('count');
  const prevBtn = document.getElementById('prev');
  const nextBtn = document.getElementById('next');

  let state = null; // { roomId, index }
  let entranceTimer = null;

  function roomIndex(roomId) {
    return g.rooms.findIndex((r) => r.id === roomId);
  }

  function showEntrance(room, then) {
    clearTimeout(entranceTimer);
    const ri = roomIndex(room.id);
    entrance.querySelector('.no').textContent = `제${ri + 1}전시실 · Gallery ${romanRoom(ri)}`;
    entrance.querySelector('.name').textContent = room.name;
    entrance.querySelector('.intro').textContent = room.intro || '';
    entrance.classList.remove('out');
    entrance.hidden = false;
    const done = () => {
      clearTimeout(entranceTimer);
      entrance.onclick = null;
      then();
      entrance.classList.add('out'); // 그림 위로 천천히 걷히게
      entranceTimer = setTimeout(() => {
        entrance.hidden = true;
        entrance.classList.remove('out');
      }, ENTRANCE_FADE_MS);
    };
    entrance.onclick = done;
    entranceTimer = setTimeout(done, ENTRANCE_MS);
  }

  function renderPiece(pos) {
    const { room, works, index } = pos;
    const work = works[index - 1];
    const ri = roomIndex(room.id);
    state = { roomId: room.id, index };
    history.replaceState(null, '', buildUrl(room.id, index));
    document.title = `${work.title} · ${g.title}`;

    const article = el('article', 'piece');
    article.dataset.workId = work.id;

    const fig = el('figure', 'piece-art');
    const frameBtn = el('button', 'frame');
    frameBtn.type = 'button';
    frameBtn.setAttribute('aria-label', `${work.title} 크게 보기`);
    const mat = el('span', 'mat');
    const img = el('img');
    img.src = imagePath(work, 'medium');
    img.alt = `${work.title} — ${g.artist}`;
    img.decoding = 'async';
    mat.appendChild(img);
    frameBtn.appendChild(mat);
    frameBtn.addEventListener('click', () => lightbox.open(work, frameBtn));
    fig.appendChild(frameBtn);

    const info = el('div', 'piece-info');
    info.appendChild(el('p', 'no', `Gallery ${romanRoom(ri)} · No. ${String(index).padStart(2, '0')}`));
    info.appendChild(el('p', 'room-name', room.name));
    info.appendChild(el('h1', 'title', work.title));
    const lines = metaLines(work);
    if (lines.length) {
      const meta = el('div', 'meta');
      lines.forEach((l) => meta.appendChild(el('p', '', l)));
      info.appendChild(meta);
    }
    if ((work.note || '').trim()) info.appendChild(el('p', 'note', work.note.trim()));
    const actions = el('div', 'piece-actions');
    info.appendChild(actions);
    mountLikeButton(actions, work.id);
    mountShareButton(actions, work, shareUrl(SITE_URL, work));
    const stories = el('section', 'piece-stories');
    stories.appendChild(el('h2', '', '이 작품에 남긴 이야기'));
    info.appendChild(stories);
    mountGuestbook(stories, {
      workId: work.id, limit: 3, compact: true, titles: { [work.id]: work.title },
      emptyText: '아직 남긴 이야기가 없어요.',
    });

    article.append(fig, info);
    stage.replaceChildren(article);
    setBg(imagePath(work, 'large'));
    counter.textContent = formatCount(index, works.length);
    prevBtn.disabled = !prevPosition(g, room.id, index);

    const n = nextPosition(g, room.id, index);
    const p = prevPosition(g, room.id, index);
    [n, p].forEach((q) => {
      if (q && !q.end) {
        const qp = findPosition(g, q.roomId, q.index);
        preload(imagePath(qp.works[qp.index - 1], 'medium'));
      }
    });
    document.dispatchEvent(new CustomEvent('piece:shown', { detail: { work, room, index } }));
  }

  function renderEnd() {
    state = { end: true };
    const box = el('section', 'end');
    box.append(
      el('p', 'eyebrow', 'Thank you'),
      el('h1', 'title', '모든 전시를 보셨습니다'),
      el('p', 'muted', '끝까지 둘러봐 주셔서 고맙습니다. 방명록에 한마디 남겨 주시면 작가에게 큰 힘이 됩니다.'),
    );
    const actions = el('div', 'end-actions');
    const gb = el('a', 'btn solid', '방명록 남기기');
    gb.href = 'guestbook.html';
    const home = el('a', 'btn', '처음으로');
    home.href = './';
    actions.append(gb, home);
    box.appendChild(actions);
    stage.replaceChildren(box);
    counter.textContent = '';
    prevBtn.disabled = false;
    nextBtn.disabled = true;
  }

  function go(roomId, index, { entranceFirst = false } = {}) {
    const pos = findPosition(g, roomId, index);
    nextBtn.disabled = false;
    if (entranceFirst) showEntrance(pos.room, () => renderPiece(pos));
    else renderPiece(pos);
  }

  function next() {
    if (!state || lightbox.isOpen()) return;
    if (state.end) return;
    const n = nextPosition(g, state.roomId, state.index);
    if (n.end) renderEnd();
    else go(n.roomId, n.index, { entranceFirst: n.roomId !== state.roomId });
  }

  function prev() {
    if (!state || lightbox.isOpen()) return;
    if (state.end) {
      const last = g.rooms[g.rooms.length - 1];
      const pos = findPosition(g, last.id, 9999);
      go(last.id, pos.works.length);
      return;
    }
    const p = prevPosition(g, state.roomId, state.index);
    if (p) go(p.roomId, p.index);
  }

  prevBtn.addEventListener('click', prev);
  nextBtn.addEventListener('click', next);
  document.addEventListener('keydown', (e) => {
    if (e.target.closest && e.target.closest('input, textarea')) return;
    if (e.key === 'ArrowRight') next();
    if (e.key === 'ArrowLeft') prev();
  });

  let touch = null;
  stage.addEventListener('touchstart', (e) => {
    if (e.touches.length === 1) touch = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }, { passive: true });
  stage.addEventListener('touchend', (e) => {
    if (!touch) return;
    const t = e.changedTouches[0];
    const dir = swipeDirection(t.clientX - touch.x, t.clientY - touch.y);
    touch = null;
    if (dir === 'next') next();
    if (dir === 'prev') prev();
  });

  window.addEventListener('hashchange', () => {
    const loc = parseLocation(location.search, location.hash);
    if (state && !state.end && loc.roomId === state.roomId && loc.index === state.index) return;
    go(loc.roomId, loc.index);
  });

  const loc = parseLocation(location.search, location.hash);
  const startPos = findPosition(g, loc.roomId, loc.index);
  go(startPos.room.id, startPos.index, { entranceFirst: startPos.index === 1 });
}

if (typeof document !== 'undefined' && document.body && document.body.dataset.page === 'room') main();

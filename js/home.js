// 첫 화면 그리기
import { heroSlides, imagePath, loadGallery, roomWorks, stats } from './data.js';
import { likeCounts, listPosts } from './api.js';
import { countVisit, renderPost } from './guestbook.js';

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

export function roomLabel(i) {
  return `제${i + 1}전시실`;
}

const SLIDE_MS = 6500;

function renderHero(g) {
  const room = g.rooms[0];
  const enterUrl = `room.html?r=${encodeURIComponent(room.id)}#1`;
  document.getElementById('enter').href = enterUrl;
  document.getElementById('enter-badge').href = enterUrl;

  const slides = heroSlides(g, 6);
  const box = document.getElementById('slides');
  const now = document.getElementById('hero-now');
  const dots = document.getElementById('hero-dots');
  if (!slides.length) return;

  const layers = slides.map((w) => {
    const d = el('div', 'slide');
    d.style.backgroundImage = `url("${imagePath(w, 'large')}")`;
    box.appendChild(d);
    return d;
  });
  const buttons = slides.map((w, i) => {
    const b = el('button');
    b.type = 'button';
    b.setAttribute('aria-label', `${i + 1}번째 그림: ${w.title}`);
    b.addEventListener('click', () => { show(i); restart(); });
    dots.appendChild(b);
    return b;
  });
  if (slides.length < 2) dots.hidden = true;

  let current = -1;
  let timer = null;
  function show(i) {
    if (i === current) return;
    if (current >= 0) layers[current].classList.remove('on');
    current = i;
    // 애니메이션을 처음부터 다시 시작하게 한 번 끊었다 붙임
    void layers[i].offsetWidth;
    layers[i].classList.add('on');
    buttons.forEach((b, k) => b.setAttribute('aria-current', String(k === i)));
    now.replaceChildren(document.createTextNode('지금 보는 그림 ·'), el('b', '', slides[i].title));
  }
  function restart() {
    clearInterval(timer);
    if (slides.length > 1) timer = setInterval(() => show((current + 1) % slides.length), SLIDE_MS);
  }
  show(0);
  restart();
  document.addEventListener('visibilitychange', () => (document.hidden ? clearInterval(timer) : restart()));
}

function renderRooms(g) {
  const list = document.getElementById('room-list');
  g.rooms.forEach((room, i) => {
    const works = roomWorks(g, room.id);
    if (!works.length) return;
    const cover = works.find((w) => w.id === room.cover) || works[0];
    const li = el('li');
    const a = el('a');
    a.href = `room.html?r=${encodeURIComponent(room.id)}#1`;
    const thumb = el('div', 'thumb');
    const img = el('img');
    img.src = imagePath(cover, 'medium');
    img.alt = '';
    img.loading = 'lazy';
    thumb.appendChild(img);
    const body = el('div', 'body');
    body.append(el('div', 'no', roomLabel(i)), el('div', 'name', room.name), el('div', 'count', `${works.length}개 작품`));
    a.append(thumb, body);
    li.appendChild(a);
    list.appendChild(li);
  });
}

async function main() {
  let g;
  try {
    g = await loadGallery();
  } catch {
    document.getElementById('room-list').append(el('li', 'muted', '작품 목록을 불러오지 못했습니다. 잠시 후 다시 열어 주세요.'));
    return;
  }
  document.querySelectorAll('[data-bind]').forEach((node) => {
    const v = g[node.dataset.bind];
    if (v) node.textContent = v;
    else if (node.dataset.bind === 'subtitle' || node.dataset.bind === 'intro') node.remove();
  });
  const s = stats(g);
  document.getElementById('stat-line').textContent = `${s.rooms}곳 · 작품 ${s.works}점`;
  const hc = document.getElementById('hero-count');
  hc.replaceChildren(document.createTextNode('작품'), el('b', '', String(s.works)), document.createTextNode('전시실'), el('b', '', String(s.rooms)));
  renderHero(g);
  renderRooms(g);
  renderSocial(g);
  renderLatestPosts(g);
}

// 좋아요·다녀간 분 수. 하나라도 실패하면 그 줄을 숨긴다 (그림 보기에는 영향 없음).
async function renderSocial(g) {
  const targets = ['site', ...g.works.map((w) => w.id)];
  const [visits, likes] = await Promise.all([countVisit(), likeCounts(targets).catch(() => null)]);
  if (visits === null || likes === null) return;
  const total = Object.values(likes).reduce((a, b) => a + b, 0);
  document.getElementById('social-line').textContent = `좋아요 ${total} · 다녀간 분 ${visits}`;
  document.getElementById('social-row').hidden = false;
}

async function renderLatestPosts(g) {
  const list = document.getElementById('gb-latest');
  const status = document.getElementById('gb-latest-status');
  const titles = Object.fromEntries(g.works.map((w) => [w.id, w.title]));
  try {
    const rows = await listPosts({ limit: 5 });
    rows.forEach((p) => list.appendChild(renderPost(p, { titles })));
    status.textContent = rows.length ? '' : '아직 남긴 글이 없어요. 첫 글을 남겨 주세요.';
  } catch {
    status.textContent = '방명록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.';
  }
}

main();

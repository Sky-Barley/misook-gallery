// 작품 목록 읽기와 순수 계산 함수. 화면 그리기는 하지 않는다.

export async function loadGallery(url = 'data/works.json') {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`작품 목록을 불러오지 못했습니다 (${res.status})`);
  return res.json();
}

function roomRank(g) {
  const rank = new Map();
  g.rooms.forEach((r, i) => rank.set(r.id, i));
  return rank;
}

export function orderedWorks(g) {
  const rank = roomRank(g);
  const big = g.rooms.length;
  return [...g.works].sort((a, b) =>
    (rank.get(a.room) ?? big) - (rank.get(b.room) ?? big)
    || a.order - b.order
    || a.id.localeCompare(b.id));
}

export function roomWorks(g, roomId) {
  return orderedWorks(g).filter((w) => w.room === roomId);
}

export function findPosition(g, roomId, index) {
  const found = g.rooms.find((r) => r.id === roomId);
  const room = found || g.rooms[0];
  const works = roomWorks(g, room.id);
  const n = index === null || index === undefined ? NaN : Number(index);
  const valid = Boolean(found) && Number.isInteger(n) && n >= 1 && n <= works.length;
  return { room, works, index: valid ? n : 1 };
}

export function nextPosition(g, roomId, index) {
  const { room, works, index: i } = findPosition(g, roomId, index);
  if (i < works.length) return { roomId: room.id, index: i + 1 };
  const at = g.rooms.findIndex((r) => r.id === room.id);
  for (let k = at + 1; k < g.rooms.length; k += 1) {
    if (roomWorks(g, g.rooms[k].id).length) return { roomId: g.rooms[k].id, index: 1 };
  }
  return { end: true };
}

export function prevPosition(g, roomId, index) {
  const { room, index: i } = findPosition(g, roomId, index);
  if (i > 1) return { roomId: room.id, index: i - 1 };
  const at = g.rooms.findIndex((r) => r.id === room.id);
  for (let k = at - 1; k >= 0; k -= 1) {
    const n = roomWorks(g, g.rooms[k].id).length;
    if (n) return { roomId: g.rooms[k].id, index: n };
  }
  return null;
}

export function imagePath(work, size) {
  if (size === 'share') return `images/share/${work.id}.jpg`;
  return `images/${size}/${work.id}.webp`;
}

export function stats(g) {
  return { rooms: g.rooms.length, works: g.works.length };
}

export function metaLines(work) {
  const first = [work.medium, work.year].map((s) => (s || '').trim()).filter(Boolean).join(' · ');
  const size = (work.size || '').trim();
  return [first, size ? `크기 ${size}` : ''].filter(Boolean);
}

// 첫 화면 슬라이드: 방마다 대표 그림을 먼저, 모자라면 나머지 작품을 순서대로.
export function heroSlides(g, max = 6) {
  const byId = new Map(g.works.map((w) => [w.id, w]));
  const picked = [];
  const seen = new Set();
  const add = (w) => {
    if (w && !seen.has(w.id) && picked.length < max) { seen.add(w.id); picked.push(w); }
  };
  (g.hero || []).forEach((id) => add(byId.get(id)));
  g.rooms.forEach((r) => add(byId.get(r.cover)));
  orderedWorks(g).forEach(add);
  return picked;
}

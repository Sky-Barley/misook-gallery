// 방명록 페이지: 전시 좋아요 + 글 남기기 + 전체 글 목록(50개씩)
import { loadGallery } from './data.js';
import { countVisit, mountGuestbook, mountLikeButton } from './guestbook.js';

async function main() {
  let titles = {};
  try {
    const g = await loadGallery();
    titles = Object.fromEntries(g.works.map((w) => [w.id, w.title]));
  } catch { /* 제목 없이도 방명록은 된다 */ }
  mountLikeButton(document.getElementById('site-like'), 'site', { label: '전시가 좋았어요' });
  mountGuestbook(document.getElementById('guestbook'), { titles, limit: 50 });
  countVisit();
}

main();

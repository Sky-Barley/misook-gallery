// "이 작품 보내기": 휴대폰은 기본 공유 창(카카오톡 등), 컴퓨터는 링크 복사.
const EXHIBIT = '김미숙 수채화전';

export function shareUrl(siteUrl, work) {
  return `${siteUrl}w/${work.id}.html`;
}

function isTouch() {
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
}

// 결과: 'shared' | 'cancelled' | 'copied' | 'failed'
export async function shareWork(work, url, { nav = globalThis.navigator, touch = isTouch() } = {}) {
  const title = `${work.title} · ${EXHIBIT}`;
  if (touch && nav && typeof nav.share === 'function') {
    try {
      await nav.share({ title, text: title, url });
      return 'shared';
    } catch (err) {
      if (err && err.name === 'AbortError') return 'cancelled';
      // 다른 오류는 링크 복사로 넘어간다
    }
  }
  try {
    if (!nav || !nav.clipboard) throw new Error('no clipboard');
    await nav.clipboard.writeText(url);
    return 'copied';
  } catch {
    return 'failed';
  }
}

// 설명표 아래에 버튼과 안내 글을 붙인다.
export function mountShareButton(container, work, url) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn share-btn';
  btn.textContent = '이 작품 보내기';
  const msg = document.createElement('p');
  msg.className = 'share-msg';
  msg.setAttribute('aria-live', 'polite');
  btn.addEventListener('click', async () => {
    msg.replaceChildren();
    const r = await shareWork(work, url);
    if (r === 'copied') {
      msg.textContent = '링크를 복사했습니다. 카카오톡 대화창에 붙여 넣어 보내세요.';
    } else if (r === 'failed') {
      msg.append('아래 링크를 길게 눌러 복사해 보내 주세요.');
      const link = document.createElement('input');
      link.type = 'text';
      link.readOnly = true;
      link.value = url;
      link.className = 'share-link';
      link.addEventListener('focus', () => link.select());
      msg.append(link);
      link.focus();
    }
  });
  container.append(btn, msg);
  return btn;
}

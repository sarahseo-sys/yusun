// 앱 설치 안내
// 1) 카카오톡 안에서 열리면: 한 번은 자동으로 휴대폰 기본 브라우저로 넘기고, 안 넘어가면 위쪽 띠로 안내
// 2) 다른 앱 안(네이버·인스타 등)에서 열리면: '다른 브라우저로 열기' 안내 띠
// 3) 브라우저에서 열렸고 아직 설치 전이면: 홈 화면 카드 + 로그인 화면 링크 + 마이페이지 버튼
//    안드로이드 크롬은 설치 창을 바로 띄우고, 안 되면(이미 거절했거나 여러 번 방문) 기기별 순서를 보여줌
const UA = navigator.userAgent;
const INST = {
  ios: /iphone|ipad|ipod/i.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
  android: /android/i.test(UA),
  kakao: /KAKAOTALK/i.test(UA),
  inapp: /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\/|DaumApps|everytimeApp|BAND\//i.test(UA),
  samsung: /SamsungBrowser/i.test(UA),
  iosOther: /CriOS|FxiOS|EdgiOS|Whale/i.test(UA),
  prompt: null,
};
const isInstalled = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isMobile = () => INST.ios || INST.android;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); INST.prompt = e; paintInstallCard(); });
window.addEventListener('appinstalled', () => { INST.prompt = null; document.getElementById('inst-card')?.remove(); toast('설치됐어요. 홈 화면의 "유치부" 아이콘으로 열어 주세요'); });

function openExternal() {
  const url = location.origin + '/';
  if (INST.kakao) location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(url);
  else if (INST.android) location.href = 'intent://' + url.replace(/^https?:\/\//, '') + '#Intent;scheme=https;end';
  else showInstallGuide();
}
// 앱 안 브라우저 안내 띠 (로그인 화면·앱 화면 모두 위에 고정)
function paintInappBar() {
  if (!INST.inapp || isInstalled() || document.getElementById('inapp-bar')) return;
  const bar = document.createElement('div');
  bar.id = 'inapp-bar'; bar.className = 'inapp-bar';
  bar.innerHTML = `<div class="grow"><b>${INST.kakao ? '카카오톡' : '다른 앱'} 안에서 열렸어요</b><div>설치·알림은 ${INST.ios ? '사파리' : '크롬 같은 브라우저'}에서만 돼요</div></div>
    <button class="btn sm" id="inapp-go">브라우저로 열기</button>`;
  document.body.prepend(bar);
  document.getElementById('inapp-go').onclick = INST.kakao || INST.android ? openExternal : showInstallGuide;
}
// 카카오톡이면 처음 한 번 자동으로 기본 브라우저로 넘김 (계속 넘기면 카톡에서 아예 못 보니 한 번만)
if (INST.kakao && !isInstalled()) {
  let tried = false;
  try { tried = sessionStorage.getItem('kt-ext') === '1'; sessionStorage.setItem('kt-ext', '1'); } catch (e) {}
  if (!tried) setTimeout(openExternal, 300);
}

function guideSteps() {
  if (INST.inapp) return INST.kakao
    ? ['아래 <b>브라우저로 열기</b>를 누르거나', `오른쪽 ${INST.ios ? '아래' : '위'} <b>⋮ (또는 공유)</b> → <b>다른 브라우저로 열기</b>`, '열린 브라우저에서 이 안내를 다시 따라 해 주세요']
    : ['오른쪽 위 <b>⋮ 또는 ···</b> 메뉴', `<b>${INST.ios ? 'Safari로 열기' : '다른 브라우저로 열기'}</b>`, '열린 브라우저에서 이 안내를 다시 따라 해 주세요'];
  if (INST.ios) return INST.iosOther
    ? ['주소를 복사해 <b>사파리</b>에서 열어 주세요 (사파리여야 알림이 와요)', '아래(또는 위) <b>공유 버튼 □↑</b>', '<b>홈 화면에 추가</b> → 오른쪽 위 <b>추가</b>']
    : ['화면 아래(또는 위) <b>공유 버튼 □↑</b>', '목록을 내려 <b>홈 화면에 추가</b>', '오른쪽 위 <b>추가</b>'];
  if (INST.samsung) return ['아래 <b>≡ 메뉴</b>', '<b>현재 페이지 추가</b> → <b>홈 화면</b>', '<b>추가</b>'];
  return ['오른쪽 위 <b>⋮</b> 메뉴를 열기', '메뉴가 길어요. <b>손가락으로 위로 밀어서</b> 아래쪽의 <b>홈 화면에 추가</b>(또는 <b>앱 설치</b>) 찾기', '나오는 창에서 <b>설치</b>(또는 추가) 누르기'];
}
function showInstallGuide() {
  document.getElementById('inst-sheet')?.remove();
  const el = document.createElement('div');
  el.id = 'inst-sheet'; el.className = 'modal-bg'; el.style.zIndex = 45;
  el.innerHTML = `<div class="modal"><div class="head"><h2>📲 앱으로 설치하기</h2><button class="x" id="inst-x" aria-label="닫기">×</button></div>
    <div class="card"><ol class="inst-steps">${guideSteps().map(s => `<li>${s}</li>`).join('')}</ol>
      <div class="sub" style="margin-top:8px">${INST.samsung ? '<b>삼성 인터넷으로 설치한 앱은 알림이 안 올 수 있어요.</b> 알림이 필요하면 설치하지 말고 이 브라우저에서 바로 쓰거나, 크롬에서 설치해 주세요.' : '설치하면 홈 화면의 <b>유치부</b> 아이콘으로 바로 열리고, 담당 주에 알림도 받을 수 있어요.' + (INST.ios ? ' 아이폰은 사파리로 설치해야 알림이 와요.' : '')}</div></div>
    <button class="btn ghost" style="width:100%" id="inst-copy">주소 복사하기</button></div>`;
  document.body.appendChild(el);
  const close = () => el.remove();
  el.onclick = e => { if (e.target === el) close(); };
  document.getElementById('inst-x').onclick = close;
  document.getElementById('inst-copy').onclick = async () => {
    const url = location.origin + '/';
    try { await navigator.clipboard.writeText(url); toast('주소를 복사했어요'); } catch (e) { toast(url); }
  };
}
async function installNow() {
  if (INST.prompt) {
    const p = INST.prompt; INST.prompt = null;
    p.prompt();
    const r = await p.userChoice.catch(() => null);
    if (r?.outcome !== 'accepted') showInstallGuide();
  } else showInstallGuide();
}
// 홈 화면 맨 위 설치 카드 (닫으면 2주 동안 숨김, 마이페이지에서 언제든 다시)
function paintInstallCard() {
  if (isInstalled() || !isMobile() || S.tab !== 'home' || !S.me) return;
  let hide = 0; try { hide = +localStorage.getItem('kt-inst-hide') || 0; } catch (e) {}
  if (Date.now() < hide) return;
  const v = view(), head = v?.querySelector('header.top'); if (!head || document.getElementById('inst-card')) return;
  head.insertAdjacentHTML('afterend', `<div class="card inst-card" id="inst-card"><div class="row"><img src="/icon-192.png" alt=""><div class="grow">${INST.samsung ? '<b>알림은 설치 없이 쓰는 게 안정적이에요</b><div class="sub">삼성 인터넷으로 앱을 설치하면 알림이 안 올 수 있어요. 이 브라우저에서 알림을 켜거나, 크롬에서 설치해 주세요</div>' : '<b>홈 화면에 앱으로 설치하세요</b><div class="sub">한 번에 열리고, 담당 주에 알림도 받아요</div>'}</div></div>
    <div class="row" style="margin-top:10px"><button class="btn sm grow" id="inst-go">${INST.inapp ? '브라우저로 열기' : INST.samsung ? '그래도 설치하기' : INST.prompt ? '지금 설치' : '설치 방법 보기'}</button><button class="btn ghost sm" id="inst-later">다음에</button></div></div>`);
  document.getElementById('inst-go').onclick = INST.inapp ? (INST.kakao || INST.android ? openExternal : showInstallGuide) : installNow;
  document.getElementById('inst-later').onclick = () => { try { localStorage.setItem('kt-inst-hide', Date.now() + 14 * 864e5); } catch (e) {} document.getElementById('inst-card')?.remove(); };
}
const homeInstBase = viewHome;
viewHome = async function () { await homeInstBase(); paintInstallCard(); };
const authInstBase = renderAuth;
renderAuth = function (mode) {
  authInstBase(mode); paintInappBar();
  if (isInstalled() || !isMobile()) return;
  const card = document.querySelector('.auth .card');
  card?.insertAdjacentHTML('afterend', `<button class="link-btn" style="text-align:center" onclick="${INST.inapp ? (INST.kakao || INST.android ? 'openExternal()' : 'showInstallGuide()') : 'installNow()'}">📲 홈 화면에 앱으로 설치하기</button>`);
};
// 화면이 예전 모습으로 보일 때: 이 앱이 저장한 임시 파일을 비우고 새로 받아서 열기 (로그인·알림 설정은 그대로)
async function refreshApp() {
  try { if ('caches' in window) await Promise.all((await caches.keys()).map(k => caches.delete(k))); } catch (e) {}
  try { sessionStorage.clear(); } catch (e) {}
  location.replace(location.pathname + '?fresh=' + Date.now());
}
const myInstBase = openMy;
openMy = function () {
  myInstBase();
  const m = document.querySelector('#modal .card');
  const btns = (isInstalled() ? '' : `<button class="btn ghost" style="width:100%;margin-bottom:8px" onclick="installNow()">📲 홈 화면에 앱으로 설치하기</button>`)
    + `<button class="btn ghost" style="width:100%;margin-bottom:12px" onclick="refreshApp()">🔄 최신 화면으로 새로고침 (캐시 비우기)</button>`;
  m?.insertAdjacentHTML('beforebegin', btns);
};
document.addEventListener('DOMContentLoaded', paintInappBar);
if (document.readyState !== 'loading') paintInappBar();

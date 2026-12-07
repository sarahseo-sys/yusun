// ---------- 뒤로가기 (안드로이드 쓸어넘기기·뒤로 버튼) ----------
// 앱 안에 '가드' 기록 하나를 두고, 뒤로가기가 오면 확인창 → 모달 → 홈 탭 순으로 닫는다. 홈에서 한 번 더 하면 앱을 나간다.
let backArmed = false;
function armBack() {
  if (backArmed) return; backArmed = true;
  history.replaceState({ base: 1 }, '');
  history.pushState({ guard: 1 }, '');
}
window.addEventListener('popstate', () => {
  if (!backArmed || !S.me) return;
  if (document.getElementById('notice-pop')) { history.pushState({ guard: 1 }, ''); return; }
  const cf = document.getElementById('confirm');
  if (cf) { window._confirmNo?.(); history.pushState({ guard: 1 }, ''); return; }
  if (document.getElementById('modal')) { closeModal(); history.pushState({ guard: 1 }, ''); return; }
  if (S.tab !== 'home') { S.tab = 'home'; render(); history.pushState({ guard: 1 }, ''); return; }
  backArmed = false; history.back();
});

// ---------- 모달 ----------
let onCloseModal = null;
function modal(title, body, onClose) {
  closeModal(true);
  onCloseModal = onClose || null;
  const bg = document.createElement('div'); bg.className = 'modal-bg'; bg.id = 'modal';
  bg.innerHTML = `<div class="modal"><div class="head"><h2>${title}</h2><button class="x" onclick="closeModal()">×</button></div>${body}</div>`;
  bg.onclick = e => { if (e.target === bg) closeModal(); };
  document.body.appendChild(bg);
}
function closeModal(silent) {
  document.getElementById('modal')?.remove();
  if (!silent && onCloseModal) { const f = onCloseModal; onCloseModal = null; f(); }
}
const val = id => (document.getElementById(id)?.value ?? '').trim();
// 모든 삭제·취소 전에 띄우는 경고창
function askDelete(title, detail = '', okLabel = '삭제') {
  return new Promise(resolve => {
    const bg = document.createElement('div'); bg.className = 'confirm-bg'; bg.id = 'confirm';
    bg.innerHTML = `<div class="confirm"><h3>⚠ ${esc(title)}</h3><div class="sub" style="margin-bottom:14px;white-space:pre-wrap">${esc(detail || '삭제하면 되돌릴 수 없어요.')}</div>
      <div class="grid2"><button class="btn ghost" id="cf-no">그대로 두기</button><button class="btn" style="background:var(--warn)" id="cf-yes">${esc(okLabel)}</button></div></div>`;
    document.body.appendChild(bg);
    const done = v => { bg.remove(); window._confirmNo = null; resolve(v); };
    window._confirmNo = () => done(false);
    bg.querySelector('#cf-no').onclick = () => done(false);
    bg.querySelector('#cf-yes').onclick = () => done(true);
    bg.onclick = e => { if (e.target === bg) done(false); };
  });
}
// 짧은 입력 창 (수정할 때 씀). fields: [{id, label, value, type:'text'|'textarea'|'select', options, placeholder}]
function askForm(title, fields, okLabel = '저장') {
  return new Promise(resolve => {
    const bg = document.createElement('div'); bg.className = 'confirm-bg'; bg.id = 'askform';
    const f = x => {
      const v = esc(x.value ?? '');
      const lab = x.label ? `<div class="sub" style="margin:8px 0 4px">${esc(x.label)}</div>` : '';
      if (x.type === 'textarea') return lab + `<textarea id="af-${x.id}" placeholder="${esc(x.placeholder || '')}" style="min-height:${x.rows || 90}px">${v}</textarea>`;
      if (x.type === 'select') return lab + `<select id="af-${x.id}">${x.options.map(o => `<option ${o === x.value ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
      if (x.type === 'date') return lab + `<input id="af-${x.id}" type="date" value="${v}">`;
      return lab + `<input id="af-${x.id}" value="${v}" placeholder="${esc(x.placeholder || '')}" maxlength="${x.max || 300}">`;
    };
    bg.innerHTML = `<div class="confirm" style="max-width:380px"><h3 style="color:var(--ink)">${esc(title)}</h3>${fields.map(f).join('')}
      <div class="grid2" style="margin-top:14px"><button class="btn ghost" id="af-no">취소</button><button class="btn" id="af-yes">${esc(okLabel)}</button></div></div>`;
    document.body.appendChild(bg);
    const done = v => { bg.remove(); resolve(v); };
    bg.querySelector('#af-no').onclick = () => done(null);
    bg.querySelector('#af-yes').onclick = () => done(Object.fromEntries(fields.map(x => [x.id, (document.getElementById('af-' + x.id)?.value ?? '').trim()])));
    bg.onclick = e => { if (e.target === bg) done(null); };
    setTimeout(() => bg.querySelector('input,textarea')?.focus(), 50);
  });
}

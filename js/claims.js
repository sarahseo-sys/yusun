// ---------- 지출 청구 ----------
// 교사: 쓴 돈과 영수증 사진을 올려 청구 / 회계·관리자: 예산 항목을 붙여 지급 완료·반려 처리
// 사진은 비공개 저장소(receipts)에 올리고, 청구한 본인과 회계·관리자만 볼 수 있어요.
const CLAIM_ST = { submitted: ['접수', '#8a6510', '#faf3df'], paid: ['지급 완료', '#2c5a4c', '#e6f1ed'], rejected: ['반려', '#9a3412', '#fbeae5'] };
const MAX_RECEIPTS = 5;
const canHandle = () => isAdmin() || !!S.me?.is_treasurer;
const won = n => Number(n || 0).toLocaleString('ko-KR') + '원';
const claimTag = st => { const [l, c, b] = CLAIM_ST[st] || CLAIM_ST.submitted; return `<span class="tag" style="color:${c};background:${b};font-weight:700">${l}</span>`; };
let CL = { items: [], mine: [], all: null, view: 'mine', filter: 'submitted', year: null, pics: [], keep: [], seq: 0, draftId: null };
// 합계에 넣는 해: 지급 완료된 청구는 연결한 예산 항목의 해, 나머지는 사용한 날의 해
const claimYear = c => { const it = c.status === 'paid' && c.budget_item_id ? CL.items.find(i => i.id === c.budget_item_id) : null; return it ? it.year : +c.used_on.slice(0, 4); };

// 교사 탭 바로가기 버튼 (처리하는 사람에게는 대기 건수도 보여줘요)
function claimsShortcut() {
  setTimeout(claimsBadge, 0);
  return `<button class="btn ghost" style="grid-column:1/-1" onclick="openClaims()"><span>💳 지출 청구</span><span class="sub" id="cl-sub">${canHandle() ? '청구 처리·예산 합계' : '쓴 돈과 영수증 올리기'}</span></button>`;
}
async function claimsBadge() {
  const el = document.getElementById('cl-sub'); if (!el) return;
  if (canHandle()) {
    const { count } = await sb.from('expense_claims').select('id', { count: 'exact', head: true }).eq('status', 'submitted');
    if (document.getElementById('cl-sub') && count) document.getElementById('cl-sub').innerHTML = `<b style="color:var(--warn)">처리할 청구 ${count}건</b>`;
  } else {
    const { data } = await sb.from('expense_claims').select('id,status').eq('claimer_id', S.me.id).eq('pushed', false);
    const n = (data || []).length; // 아직 알림이 안 간(=방금 처리된) 건이 있을 때만 알려줌
    if (document.getElementById('cl-sub') && n) document.getElementById('cl-sub').innerHTML = `<b style="color:var(--accent)">처리된 청구가 있어요</b>`;
  }
}

async function loadClaimItems() {
  const { data } = await sb.from('budget_items').select('*').order('year').order('sort').order('name');
  CL.items = data || [];
}
// 청구한 날짜의 해 예산 항목 (없으면 가장 최근 해의 항목을 대신 보여줘요)
function itemsFor(yr, activeOnly = true) {
  let list = CL.items.filter(i => i.year === yr && (!activeOnly || i.active));
  if (!list.length) { const last = Math.max(0, ...CL.items.map(i => i.year)); list = CL.items.filter(i => i.year === last && (!activeOnly || i.active)); }
  return list;
}
function itemOpts(items, sel) {
  const gs = [...new Set(items.map(i => i.grp || ''))];
  return gs.map(g => { const o = items.filter(i => (i.grp || '') === g).map(i => `<option value="${i.id}" ${sel === i.id ? 'selected' : ''}>${esc(i.name)}</option>`).join(''); return g ? `<optgroup label="${esc(g)}">${o}</optgroup>` : o; }).join('');
}
const itemName = id => CL.items.find(i => i.id === id)?.name || '';

// ---------- 목록 ----------
async function openClaims(view) {
  if (view) CL.view = view; else if (!canHandle()) CL.view = 'mine';
  const my = ++CL.seq; CL.all = null; CL.err = false;
  modal('💳 지출 청구', '<div class="empty">불러오는 중…</div>');
  await loadClaimItems();
  const { data, error } = await sb.from('expense_claims').select('*').eq('claimer_id', S.me.id).order('created_at', { ascending: false }).limit(100);
  if (error) CL.err = true;
  CL.mine = data || [];
  if (canHandle()) await loadAllClaims();
  if (my !== CL.seq) return; // 그 사이 다른 창을 열었으면 늦게 온 결과로 덮어쓰지 않는다
  drawClaims();
}
async function loadAllClaims() {
  const { data, error } = await sb.from('expense_claims').select('*').order('created_at', { ascending: false }).limit(1000);
  if (error) CL.err = true;
  CL.all = data || [];
}
function drawClaims() {
  if (!/지출 청구/.test(document.querySelector('#modal .head h2')?.textContent || '')) return; // 청구 목록 창이 아닐 때(다른 창·상세)는 그리지 않는다
  const pend = (CL.all || []).filter(c => c.status === 'submitted').length;
  const tabs = canHandle() ? `<div class="chips fit" style="margin-bottom:10px">
      <button class="chip ${CL.view === 'mine' ? 'on' : ''}" onclick="claimsView('mine')">내 청구</button>
      <button class="chip ${CL.view === 'handle' ? 'on' : ''}" onclick="claimsView('handle')">처리하기${pend ? ` ${pend}` : ''}</button>
      <button class="chip ${CL.view === 'sum' ? 'on' : ''}" onclick="claimsView('sum')">합계·예산</button></div>` : '';
  document.querySelector('#modal .modal').innerHTML = `<div class="head"><h2>💳 지출 청구</h2><button class="x" onclick="closeModal()">×</button></div>${CL.err ? '<div class="card"><div class="sub" style="color:var(--warn)">청구 목록을 다 불러오지 못했어요. 인터넷을 확인하고 <button class="link-btn" onclick="openClaims()">다시 불러오기</button>를 눌러 주세요. 지금 보이는 목록은 일부일 수 있어요.</div></div>' : ''}${tabs}${CL.view === 'mine' ? mineHtml() : CL.view === 'handle' ? handleHtml() : sumHtml()}`;
}
async function claimsView(v) {
  CL.view = v;
  if (v !== 'mine' && !CL.all) { const my = CL.seq; await loadAllClaims(); if (my !== CL.seq) return; }
  drawClaims();
}
const claimRow = (c, showWho) => `<div class="list-item" onclick="openClaim('${c.id}')" style="cursor:pointer"><div class="grow"><div><span class="name">${esc(c.title)}</span></div>
  <div class="sub">${fmtDate(c.used_on)}${showWho ? ' · ' + esc(teacherName(c.claimer_id) || '(탈퇴한 선생님)') : ''}${c.budget_item_id ? ' · ' + esc(itemName(c.budget_item_id)) : ''}${c.receipts?.length ? ` · 📷 ${c.receipts.length}` : ''}</div></div>
  <div style="text-align:right"><div style="font-weight:700">${won(c.amount)}</div>${claimTag(c.status)}</div></div>`;
function mineHtml() {
  const open = CL.mine.filter(c => c.status === 'submitted'), done = CL.mine.filter(c => c.status !== 'submitted');
  const sum = CL.mine.filter(c => c.status === 'paid').reduce((a, c) => a + c.amount, 0);
  return `<button class="btn" style="width:100%;margin-bottom:10px" onclick="newClaim()">＋ 새 청구 올리기</button>
    <div class="card"><h3>처리를 기다려요 <span class="sub">${open.length}건</span></h3>${open.length ? open.map(c => claimRow(c)).join('') : '<div class="empty">기다리는 청구가 없어요</div>'}</div>
    <div class="card"><h3>처리된 청구 <span class="sub">${done.length}건${sum ? ` · 지급 ${won(sum)}` : ''}</span></h3>${done.length ? done.map(c => claimRow(c)).join('') : '<div class="empty">아직 없어요</div>'}</div>
    <div class="sub" style="text-align:center">영수증 사진은 청구한 본인과 회계·관리자 선생님만 볼 수 있어요</div>`;
}
function handleHtml() {
  const f = CL.filter, all = CL.all || [];
  const cnt = s => all.filter(c => c.status === s).length;
  const list = f === 'all' ? all : all.filter(c => c.status === f);
  const chip = (k, l) => `<button class="chip ${f === k ? 'on' : ''}" onclick="CL.filter='${k}';drawClaims()">${l}</button>`;
  return `<div class="chips fit">${chip('submitted', `접수 ${cnt('submitted')}`)}${chip('paid', `지급 완료 ${cnt('paid')}`)}${chip('rejected', `반려 ${cnt('rejected')}`)}${chip('all', '전체')}</div>
    <div class="card">${list.length ? list.map(c => claimRow(c, true)).join('') : '<div class="empty">해당하는 청구가 없어요</div>'}
      ${list.length ? `<div class="row between" style="padding-top:8px"><span class="sub">${list.length}건 합계</span><b>${won(list.reduce((a, c) => a + c.amount, 0))}</b></div>` : ''}</div>`;
}
function sumHtml() {
  const years = [...new Set(CL.items.map(i => i.year))].sort();
  if (!CL.year) { const cy = new Date().getFullYear(); CL.year = years.includes(cy) ? cy : years.length ? years[years.length - 1] : cy; }
  const yr = CL.year;
  const inYear = (CL.all || []).filter(c => claimYear(c) === yr);
  const items = CL.items.filter(i => i.year === yr);
  const paidBy = id => inYear.filter(c => c.status === 'paid' && c.budget_item_id === id);
  const sumOf = a => a.reduce((x, c) => x + c.amount, 0);
  const noItem = inYear.filter(c => c.status === 'paid' && !items.some(i => i.id === c.budget_item_id));
  const waiting = inYear.filter(c => c.status === 'submitted');
  const paidAll = inYear.filter(c => c.status === 'paid');
  const gs = [...new Set(items.map(i => i.grp || '기타'))];
  const left = (b, u) => { const r = b - u; return `<span style="color:${r < 0 ? 'var(--warn)' : 'var(--accent)'};font-weight:700">${r < 0 ? '초과 ' + won(-r) : '남음 ' + won(r)}</span>`; };
  const grpHtml = gs.map(g => {
    const its = items.filter(i => (i.grp || '기타') === g), gb = its.reduce((x, i) => x + i.amount, 0), gu = its.reduce((x, i) => x + sumOf(paidBy(i.id)), 0);
    return `<div class="card"><div class="row between"><h3 style="margin:0">${esc(g)}</h3><span class="sub">예산 ${won(gb)}</span></div>
      <div class="row between" style="margin:2px 0 6px"><span>사용 <b>${won(gu)}</b></span>${left(gb, gu)}</div>
      ${its.map(i => { const u = sumOf(paidBy(i.id)); return `<div class="list-item"><div class="grow" style="min-width:0"><div class="row between" style="align-items:flex-start"><span class="name" ${i.active ? '' : 'style="opacity:.5"'}>${esc(i.name)}${i.active ? '' : ' <span class="sub">(숨김)</span>'}</span><b style="flex:none;white-space:nowrap">${won(u)}</b></div><div class="sub">예산 ${won(i.amount)} · ${paidBy(i.id).length}건</div>${i.amount || u ? `<div class="sub" style="text-align:right">${left(i.amount, u)}</div>` : ''}</div><button class="x more" aria-label="항목 수정" onclick="editBudgetItem('${i.id}')">⋯</button></div>`; }).join('')}</div>`;
  }).join('');
  const tb = items.reduce((x, i) => x + i.amount, 0), tu = sumOf(paidAll);
  return `<div class="row between" style="margin-bottom:8px"><button class="btn ghost sm" onclick="CL.year--;drawClaims()">◀</button><b>${yr}년 예산·지급</b><button class="btn ghost sm" onclick="CL.year++;drawClaims()">▶</button></div>
    <div class="card"><div class="row between"><span class="sub">전체 예산</span><b>${won(tb)}</b></div><div class="row between"><span class="sub">지급 합계</span><b>${won(tu)}</b></div><div class="row between"><span class="sub">남은 예산</span>${left(tb, tu)}</div>
      ${waiting.length ? `<div class="row between"><span class="sub">처리 대기 ${waiting.length}건</span><span>${won(sumOf(waiting))}</span></div>` : ''}
      ${noItem.length ? `<div class="row between"><span class="sub">예산 항목 없이 지급 ${noItem.length}건</span><span>${won(sumOf(noItem))}</span></div>` : ''}</div>
    ${items.length ? grpHtml : '<div class="card"><div class="empty">이 해의 예산 항목이 없어요</div></div>'}
    <button class="btn ghost" style="width:100%;margin-bottom:8px" onclick="addBudgetItem()">＋ ${yr}년 예산 항목 추가</button>
    <button class="btn ghost" style="width:100%" onclick="claimsCsv()">⬇ ${yr}년 청구 내역 엑셀(CSV)로 받기</button>`;
}
async function addBudgetItem() {
  const v = await askForm(`${CL.year}년 예산 항목 추가`, [{ id: 'grp', label: '큰 분류 (예: 성경학교)', max: 30 }, { id: 'name', label: '항목 이름 (예: 여름성경학교)', max: 30 }, { id: 'amount', label: '예산 (원)', placeholder: '예: 2500000', max: 12 }], '추가');
  if (!v || !v.name) return;
  const sort = Math.max(0, ...CL.items.filter(i => i.year === CL.year).map(i => i.sort)) + 1;
  await q(sb.from('budget_items').insert({ year: CL.year, grp: v.grp || null, name: v.name, amount: parseInt(v.amount.replace(/[^0-9]/g, ''), 10) || 0, sort }), '추가했어요');
  await loadClaimItems(); drawClaims();
}
async function editBudgetItem(id) {
  const i = CL.items.find(x => x.id === id); if (!i) return;
  const el = document.createElement('div'); el.id = 'rm-sheet'; el.className = 'modal-bg'; el.style.zIndex = 45;
  el.innerHTML = `<div class="modal" style="padding-bottom:18px"><button class="btn ghost" id="bi-name" style="width:100%;margin-bottom:8px">이름 바꾸기</button><button class="btn ghost" id="bi-amt" style="width:100%;margin-bottom:8px">예산 금액 바꾸기</button><button class="btn ghost" id="bi-act" style="width:100%;margin-bottom:8px">${i.active ? '목록에서 숨기기' : '다시 보이기'}</button><button class="cancel-link" id="bi-no" style="display:block;margin:6px auto 0">닫기</button></div>`;
  document.body.appendChild(el);
  const close = () => el.remove(); el.onclick = e => { if (e.target === el) close(); }; el.querySelector('#bi-no').onclick = close;
  el.querySelector('#bi-name').onclick = async () => { close(); const v = await askForm('항목 이름', [{ id: 'name', value: i.name, max: 30 }]); if (!v || !v.name || v.name === i.name) return; await q(sb.from('budget_items').update({ name: v.name }).eq('id', id), '바꿨어요'); await loadClaimItems(); drawClaims(); };
  el.querySelector('#bi-amt').onclick = async () => { close(); const v = await askForm(`${i.name} 예산 (원)`, [{ id: 'amount', value: String(i.amount), max: 12 }]); if (!v) return; await q(sb.from('budget_items').update({ amount: parseInt(v.amount.replace(/[^0-9]/g, ''), 10) || 0 }).eq('id', id), '바꿨어요'); await loadClaimItems(); drawClaims(); };
  el.querySelector('#bi-act').onclick = async () => { close(); await q(sb.from('budget_items').update({ active: !i.active }).eq('id', id), i.active ? '숨겼어요' : '다시 보여요'); await loadClaimItems(); drawClaims(); };
}
function claimsCsv() {
  const yr = CL.year, cell = v => { let t = String(v ?? ''); if (/^[=+\-@\t\r]/.test(t) && !/^-?\d+$/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; }; // 엑셀에서 수식으로 실행되지 않게
  const rows = (CL.all || []).filter(c => claimYear(c) === yr).sort((a, b) => a.used_on.localeCompare(b.used_on));
  const head = ['사용일', '청구한 선생님', '내용', '금액', '상태', '예산 항목', '처리일', '메모', '반려 이유'];
  const lines = rows.map(c => [c.used_on, teacherName(c.claimer_id), c.title, c.amount, CLAIM_ST[c.status][0], itemName(c.budget_item_id), c.handled_at ? ymd(new Date(c.handled_at)) : '', c.memo || '', c.reject_reason || ''].map(cell).join(','));
  const blob = new Blob(['﻿' + [head.map(cell).join(','), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `지출청구_${yr}.csv`; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000); toast('내려받았어요');
}

// ---------- 새 청구 · 수정 ----------
// 사진은 올리기 전에 폰에서 줄여요 (긴 쪽 1600px, 한 장 200~400KB 정도) → 저장 공간을 아껴요
async function shrinkImage(file) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch (e) { bmp = await new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = URL.createObjectURL(file); }); }
  const w = bmp.width || bmp.naturalWidth, h = bmp.height || bmp.naturalHeight, k = Math.min(1, 1600 / Math.max(w, h));
  const cv = document.createElement('canvas'); cv.width = Math.round(w * k); cv.height = Math.round(h * k);
  const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(bmp, 0, 0, cv.width, cv.height);
  return await new Promise((ok, no) => cv.toBlob(b => b ? ok(b) : no(new Error('toBlob')), 'image/jpeg', 0.72));
}
function newClaim(id) {
  const c = id ? CL.mine.find(x => x.id === id) : null;
  CL.pics = []; CL.keep = c ? [...c.receipts] : []; CL.draftId = c ? c.id : crypto.randomUUID();
  modal(c ? '청구 수정' : '새 청구', `
    <div class="card stack"><h3>쓴 돈</h3>
      <label class="sub">사용한 날 <input id="cl-date" type="date" value="${esc(c?.used_on || ymd(new Date()))}" min="2020-01-01" max="${ymd(new Date())}"></label>
      <label class="sub">어디에 썼나요? <input id="cl-title" value="${esc(c?.title || '')}" maxlength="100" placeholder="예: 5세반 색종이·풀 (다이소)"></label>
      <label class="sub">금액 (원) <input id="cl-amount" inputmode="numeric" value="${c ? c.amount.toLocaleString('ko-KR') : ''}" placeholder="예: 12,500" oninput="if(/[^0-9,\s]/.test(this.value))toast('금액은 숫자만 넣어 주세요 (예: 12500)');const v=this.value.replace(/[^0-9]/g,'');this.value=v?(+v).toLocaleString('ko-KR'):''"></label>
      <label class="sub">메모 (선택) <input id="cl-memo" value="${esc(c?.memo || '')}" maxlength="300" placeholder="회계 선생님께 알릴 말"></label></div>
    <div class="card stack"><h3>영수증 사진 <span class="sub">(최대 ${MAX_RECEIPTS}장)</span></h3>
      <div id="cl-pics" class="row" style="flex-wrap:wrap;gap:8px"></div>
      <input id="cl-files" type="file" accept="image/*" multiple hidden>
      <input id="cl-cam" type="file" accept="image/*" capture="environment" hidden>
      <div class="stack" style="gap:8px"><button class="btn ghost" id="cl-shot" style="width:100%">📷 사진 찍기</button><button class="btn ghost" id="cl-add" style="width:100%">🖼 앨범에서 고르기</button></div>
      <div class="sub">글자가 잘 보이게 찍어 주세요. 올릴 때 자동으로 작게 줄여요.</div></div>
    <button class="btn" style="width:100%" id="cl-save">${c ? '수정 저장' : '청구하기'}</button>`);
  drawPics(c);
  document.getElementById('cl-add').onclick = () => document.getElementById('cl-files').click();
  document.getElementById('cl-shot').onclick = () => document.getElementById('cl-cam').click();
  document.getElementById('cl-cam').onchange = document.getElementById('cl-files').onchange = e => {
    const room = MAX_RECEIPTS - CL.keep.length - CL.pics.length;
    const imgs = [...e.target.files].filter(f => /^image\/(jpeg|png|webp|gif|bmp)/.test(f.type) || /\.(jpe?g|png|webp)$/i.test(f.name));
    const files = imgs.slice(0, Math.max(0, room));
    if (e.target.files.length > imgs.length) toast('사진 파일만 올릴 수 있어요. 아이폰 사진이 안 올라가면 카메라로 바로 찍어 주세요', 4500);
    else if (imgs.length > files.length) toast(`사진은 ${MAX_RECEIPTS}장까지 올릴 수 있어요`);
    files.forEach(f => CL.pics.push({ file: f, url: URL.createObjectURL(f) })); e.target.value = ''; drawPics(c);
  };
  document.getElementById('cl-save').onclick = () => saveClaim(c);
}
function drawPics(c) {
  const box = document.getElementById('cl-pics'); if (!box) return;
  const th = (src, fn) => `<div style="position:relative"><img src="${src}" alt="영수증" style="width:84px;height:84px;object-fit:cover;border-radius:10px;border:1px solid var(--line)"><button class="x" aria-label="사진 빼기" style="position:absolute;top:-8px;right:-8px;background:#fff;border:1px solid var(--line);border-radius:50%;width:26px;height:26px;line-height:22px" onclick="${fn}">×</button></div>`;
  box.innerHTML = CL.keep.map((p, i) => `<div class="sub" style="width:84px;height:84px;display:flex;align-items:center;justify-content:center;border-radius:10px;background:var(--accent-soft);position:relative">올린 사진 ${i + 1}<button class="x" aria-label="사진 빼기" style="position:absolute;top:-8px;right:-8px;background:#fff;border:1px solid var(--line);border-radius:50%;width:26px;height:26px;line-height:22px" onclick="CL.keep.splice(${i},1);drawPics()">×</button></div>`).join('')
    + CL.pics.map((p, i) => th(p.url, `CL.pics.splice(${i},1);drawPics()`)).join('') || '<div class="sub">아직 사진이 없어요</div>';
}
async function saveClaim(old) {
  const rawAmt = val('cl-amount'), used_on = val('cl-date'), title = val('cl-title'), memo = val('cl-memo') || null;
  const amount = /^[0-9,\s]+$/.test(rawAmt) ? parseInt(rawAmt.replace(/[^0-9]/g, ''), 10) || 0 : 0;
  if (!used_on) return toast('사용한 날을 골라 주세요');
  if (used_on < '2020-01-01' || used_on > ymd(new Date())) return toast('사용한 날이 올바르지 않아요. 날짜를 다시 확인해 주세요');
  if (!title) return toast('어디에 썼는지 적어 주세요');
  if (!(amount > 0)) return toast(rawAmt ? '금액은 숫자만 넣어 주세요 (예: 12500)' : '금액을 넣어 주세요');
  if (amount > 100000000) return toast('금액이 너무 커요. 다시 확인해 주세요');
  if (!old && !CL.keep.length && !CL.pics.length && !await askForm('영수증 사진 없이 올릴까요?', [], '그대로 올리기')) return;
  const btn = document.getElementById('cl-save'); if (!btn) return; btn.disabled = true; btn.textContent = '올리는 중…';
  const id = old?.id || CL.draftId || (CL.draftId = crypto.randomUUID()), uploaded = [];
  let sent = false, answered = false;
  try {
    for (let i = 0; i < CL.pics.length; i++) {
      let blob; try { blob = await shrinkImage(CL.pics[i].file); } catch (e) { const err = new Error('사진을 줄이지 못했어요. 다른 사진으로 해 보세요'); err.mine = true; throw err; }
      const path = `${S.me.id}/${id}/${Date.now()}-${i}.jpg`;
      const { error } = await sb.storage.from('receipts').upload(path, blob, { contentType: 'image/jpeg' });
      if (error) throw error; uploaded.push(path);
    }
    const receipts = [...CL.keep, ...uploaded];
    sent = true;
    if (old) { const { error } = await sb.from('expense_claims').update({ used_on, title, amount, memo, receipts }).eq('id', id); answered = true; if (error) throw error; }
    else { const { error } = await sb.from('expense_claims').insert({ id, used_on, title, amount, memo, receipts }); answered = true; if (error && error.code !== '23505') throw error; }
    const removed = old ? old.receipts.filter(p => !CL.keep.includes(p)) : [];
    if (removed.length) await sb.storage.from('receipts').remove(removed);
    CL.draftId = null;
    toast(old ? '수정했어요' : '청구를 올렸어요. 회계 선생님이 확인해요');
    if (document.getElementById('cl-save')) { closeModal(true); openClaims('mine'); } // 저장하는 동안 창을 닫았으면 다시 띄우지 않는다
  } catch (e) {
    console.error(e);
    // 서버에 저장 요청을 보낸 뒤 응답을 못 받았으면 저장됐을 수도 있으니 사진을 지우지 않는다 (같은 번호로 다시 눌러도 중복되지 않는다)
    if (uploaded.length && !(sent && !answered)) await sb.storage.from('receipts').remove(uploaded).catch(() => {});
    if (btn.isConnected) { btn.disabled = false; btn.textContent = old ? '수정 저장' : '청구하기'; }
    toast(e.mine ? e.message : sent && !answered ? '인터넷이 불안정해요. 청구 목록에 올라갔는지 확인한 뒤, 없으면 다시 눌러 주세요' : '올리지 못했어요: ' + errKo(e), 5000);
  }
}

// ---------- 청구 한 건 ----------
async function openClaim(id) {
  const c = [...(CL.all || []), ...CL.mine].find(x => x.id === id); if (!c) return;
  const mine = c.claimer_id === S.me.id, handler = canHandle() && (!mine || isAdmin());
  const yr = +c.used_on.slice(0, 4), items = itemsFor(yr);
  modal(esc(c.title), `
    <div class="card"><div class="row between"><b style="font-size:20px">${won(c.amount)}</b>${claimTag(c.status)}</div>
      <div class="list-item"><span class="sub" style="flex:none;margin-right:14px">사용한 날</span><span class="grow" style="text-align:right;overflow-wrap:anywhere">${fmtDate(c.used_on)}</span></div>
      <div class="list-item"><span class="sub" style="flex:none;margin-right:14px">청구한 선생님</span><span class="grow" style="text-align:right;overflow-wrap:anywhere">${esc(teacherName(c.claimer_id) || '(탈퇴한 선생님)')}</span></div>
      ${c.memo ? `<div class="list-item"><span class="sub" style="flex:none;margin-right:14px">메모</span><span class="grow" style="text-align:right;overflow-wrap:anywhere">${esc(c.memo)}</span></div>` : ''}
      ${c.budget_item_id ? `<div class="list-item"><span class="sub" style="flex:none;margin-right:14px">예산 항목</span><span class="grow" style="text-align:right;overflow-wrap:anywhere">${esc(itemName(c.budget_item_id))}</span></div>` : ''}
      ${c.status === 'rejected' && c.reject_reason ? `<div class="list-item"><span class="sub" style="flex:none;margin-right:14px">반려 이유</span><span class="grow" style="text-align:right;overflow-wrap:anywhere;color:var(--warn)">${esc(c.reject_reason)}</span></div>` : ''}
      ${c.handled_at ? `<div class="list-item"><span class="sub" style="flex:none;margin-right:14px">처리</span><span class="grow" style="text-align:right;overflow-wrap:anywhere">${esc(teacherName(c.handled_by) || '')} · ${fmtTime(c.handled_at)}</span></div>` : ''}</div>
    <div class="card"><h3>영수증 사진 <span class="sub">${c.receipts.length}장</span></h3><div id="cl-view" class="row" style="flex-wrap:wrap;gap:8px">${c.receipts.length ? '<div class="sub">불러오는 중…</div>' : '<div class="sub">올린 사진이 없어요</div>'}</div></div>
    ${handler && c.status === 'submitted' ? `<div class="card stack"><h3>처리하기</h3>
        <select id="cl-item"><option value="">예산 항목 고르기</option>${itemOpts(items, c.budget_item_id)}</select>
        ${items.length && !CL.items.some(i => i.year === yr) ? `<div class="sub">${yr}년 항목이 없어서 가장 최근 해의 항목을 보여줘요</div>` : ''}
        <div class="grid2"><button class="btn" id="cl-pay">지급 완료</button><button class="btn warn" id="cl-rej">반려</button></div></div>` : ''}
    ${handler && c.status !== 'submitted' ? `<button class="btn ghost" style="width:100%;margin-bottom:8px" id="cl-undo">접수 상태로 되돌리기</button>` : ''}
    ${canHandle() && mine && !isAdmin() && c.status === 'submitted' ? '<div class="sub" style="margin-bottom:8px">내가 올린 청구는 관리자 선생님이 처리해요</div>' : ''}
    ${mine && c.status === 'submitted' ? `<div class="grid2"><button class="btn ghost" id="cl-edit">수정</button><button class="btn warn" id="cl-del">삭제</button></div>` : ''}
    ${isAdmin() && !(mine && c.status === 'submitted') ? `<button class="btn warn" style="width:100%;margin-top:8px" id="cl-adel">청구 삭제 (관리자)</button>` : ''}`);
  if (c.receipts.length) showReceipts(c);
  const $ = s => document.getElementById(s);
  if ($('cl-edit')) $('cl-edit').onclick = () => newClaim(c.id);
  if ($('cl-del')) $('cl-del').onclick = () => delClaim(c);
  if ($('cl-adel')) $('cl-adel').onclick = () => delClaim(c);
  if ($('cl-pay')) $('cl-pay').onclick = async () => {
    const bid = $('cl-item').value; if (!bid) return toast('예산 항목을 먼저 골라 주세요');
    if (!await askForm(`${won(c.amount)} 지급 완료로 할까요?`, [], '지급 완료')) return;
    await handleClaim(c, { status: 'paid', budget_item_id: bid }, '지급 완료로 바꿨어요');
  };
  if ($('cl-rej')) $('cl-rej').onclick = async () => {
    let v;
    do { v = await askForm('반려할까요?', [{ id: 'why', label: '이유 (청구한 선생님께 보여요)', placeholder: '예: 영수증 글자가 안 보여요', max: 200, value: v?.why || '' }], '반려'); if (!v) return; if (!v.why) toast('반려 이유를 적어 주세요'); } while (!v.why);
    await handleClaim(c, { status: 'rejected', reject_reason: v.why, budget_item_id: null }, '반려했어요');
  };
  if ($('cl-undo')) $('cl-undo').onclick = async () => {
    if (!await askForm('접수 상태로 되돌릴까요?', [], '되돌리기')) return;
    await handleClaim(c, { status: 'submitted' }, '되돌렸어요');
  };
}
// 처리는 '내가 본 그 상태·금액' 그대로일 때만 반영한다. 그 사이 다른 사람이 바꿨거나 청구한 선생님이 고쳤으면 알려 주고 목록을 새로 불러온다.
async function handleClaim(c, patch, okMsg) {
  const rows = await q(sb.from('expense_claims').update(patch).eq('id', c.id).eq('status', c.status).eq('amount', c.amount).select('id'));
  if (!rows || !rows.length) toast('그 사이 청구가 바뀌었어요. 목록을 새로 불러왔어요. 다시 확인해 주세요', 5000); else toast(okMsg);
  afterHandle();
}
async function afterHandle() { CL.all = null; closeModal(true); await openClaims('handle'); }
async function showReceipts(c) {
  const { data, error } = await sb.storage.from('receipts').createSignedUrls(c.receipts, 3600);
  const box = document.getElementById('cl-view'); if (!box) return;
  const urls = (data || []).map(x => x.signedUrl).filter(Boolean);
  if (error || !urls.length) { box.innerHTML = '<div class="sub">사진을 불러오지 못했어요</div>'; return; }
  box.innerHTML = urls.map((u, i) => `<img src="${u}" alt="영수증 ${i + 1}" data-i="${i}" style="width:96px;height:96px;object-fit:cover;border-radius:10px;border:1px solid var(--line);cursor:zoom-in">`).join('');
  box.querySelectorAll('img').forEach(im => im.onclick = () => {
    const el = document.createElement('div'); el.id = 'img-sheet'; el.className = 'modal-bg'; el.style.cssText = 'z-index:60;background:rgba(0,0,0,.85);align-items:center;overflow:auto';
    el.innerHTML = `<div style="position:relative;max-width:100%"><img src="${urls[+im.dataset.i]}" alt="영수증 크게" style="max-width:100%;max-height:92vh;display:block;margin:auto"><button class="x" aria-label="닫기" style="position:fixed;top:12px;right:12px;background:#fff;border-radius:50%;width:40px;height:40px">×</button></div>`;
    el.onclick = () => el.remove(); document.body.appendChild(el);
  });
}
async function delClaim(c) {
  if (!await askDelete('이 청구를 지울까요?', `${c.title} · ${won(c.amount)}\n사진도 함께 지워지고 되돌릴 수 없어요.`)) return;
  await q(sb.from('expense_claims').delete().eq('id', c.id), '지웠어요'); // 청구를 먼저 지우고, 성공한 뒤에 사진을 지운다
  if (c.receipts.length) await sb.storage.from('receipts').remove(c.receipts).catch(() => {});
  CL.mine = CL.mine.filter(x => x.id !== c.id); if (CL.all) CL.all = CL.all.filter(x => x.id !== c.id);
  closeModal(true); openClaims(CL.view);
}

// ---------- 관리 ----------
async function viewAdmin() {
  view().innerHTML = topbar('관리') + '<div class="empty">불러오는 중…</div>';
  await loadCore();
  const pending = S.teachers.filter(t => !t.approved);
  const month = ymd(new Date()).slice(0, 7);
  const { data: codeRow } = await sb.from('app_settings').select('value').eq('key', 'signup_code').maybeSingle();
  const signupCode = (codeRow?.value || '').trim();
  const { data: att } = await sb.from('attendance').select('child_id,sunday,status').gte('sunday', month + '-01').lte('sunday', lastSunday());
  const stats = S.classes.map(c => {
    const kids = S.children.filter(k => k.class_id === c.id), ids = new Set(kids.map(k => k.id));
    const days = [...new Set((att || []).filter(a => a.status === 'present').map(a => a.sunday))];
    const ok = (att || []).filter(a => ids.has(a.child_id) && a.status === 'present').length;
    const total = kids.reduce((n, k) => n + kidDays(k, days, new Set((att || []).filter(a => a.child_id === k.id && a.status === 'present').map(a => a.sunday))).length, 0);
    return { c, ok, total, rate: total ? Math.round(ok / total * 100) : null };
  });
  view().innerHTML = topbar('관리') + `
    ${pending.length ? `<div class="card"><h3>가입 승인 대기 ${pending.length}</h3>
      ${pending.map(t => `<div class="list-item"><div class="grow name">${esc(t.name)}<div class="sub">${fmtTime(t.created_at)} 신청</div></div>
        <button class="btn sm" onclick="approve('${t.id}')">승인</button><button class="btn warn sm" onclick="rejectT('${t.id}')">거절</button></div>`).join('')}</div>` : ''}
    <div class="card"><div class="row between"><h3>📢 팝업 공지</h3><button class="btn sm" onclick="openNotice()">+ 공지</button></div><div id="notice-admin"><div class="empty">불러오는 중…</div></div></div>
    <div class="card"><div class="row between"><h3>가입 코드</h3><button class="btn ghost sm" id="code-edit">${signupCode ? '바꾸기' : '만들기'}</button></div>
      <div class="sub">${signupCode ? `선생님이 가입할 때 이 코드를 넣으면 승인 없이 바로 시작해요. 코드를 모르면 승인 대기로 가요.` : '코드를 만들면 선생님이 승인 없이 바로 가입할 수 있어요. 지금은 꺼져 있어요.'}</div>
      ${signupCode ? `<div class="row between" style="margin-top:8px"><b style="font-size:20px;letter-spacing:1px" id="code-val">${esc(signupCode)}</b><button class="btn ghost sm" id="code-off">끄기</button></div>` : ''}</div>
    <div class="card"><h3>교사 역할·반 배정</h3>
      ${S.teachers.filter(t => t.approved).map(t => {
        const cls = S.tclasses.filter(y => y.teacher_id === t.id).map(y => `${className(y.class_id)} ${y.position}`).join(', ');
        return `<div class="list-item" onclick="openTeacher('${t.id}')"><div class="grow"><span class="name">${esc(t.name)}</span>${titleTag(t)}<span class="tag">${ROLE_LABEL[t.role]}</span>${t.is_treasurer ? '<span class="tag gold">회계</span>' : ''}${cls || t.duties.length ? `<div class="sub">${[cls ? esc(cls) : '', t.duties.length ? esc(t.duties.join(', ')) : ''].filter(Boolean).join(' · ')}</div>` : ''}</div><span class="sub">›</span></div>`;
      }).join('')}</div>
    <div class="card"><h3>이번 달 반별 출석률</h3>
      ${stats.map(s => `<div style="margin:8px 0"><div class="row between"><span>${esc(s.c.name)}</span><span class="sub">${s.rate == null ? '기록 없음' : `${s.rate}% (${s.ok}/${s.total})`}</span></div><div class="bar"><i style="width:${s.rate || 0}%"></i></div></div>`).join('')}</div>
    <div class="card row between"><div><h3 style="margin:0">반 편성·진급</h3><div class="sub">새해에 한 반씩 올리거나 아이 반을 옮겨요</div></div><button class="btn ghost sm" onclick="openPromote()">열기</button></div>
    <div class="card row between"><div><h3 style="margin:0">빠진 아이 <span class="sub" id="gone-n"></span></h3><div class="sub">명단에서 뺀 아이를 보고 다시 넣어요</div></div><button class="btn ghost sm" onclick="openGone()">열기</button></div>
    <div class="card row between"><div><h3 style="margin:0">월간 보고</h3><div class="sub">한 달 출석 요약과 6개월 추이, 엑셀로 받기</div></div><button class="btn ghost sm" style="flex:none" onclick="openMonthly()">열기</button></div>
    <div class="card row between"><div><h3 style="margin:0">변경 기록</h3><div class="sub">누가 언제 무엇을 바꿨는지 1년 동안 남아요</div></div><button class="btn ghost sm" style="flex:none" onclick="openChangeLog()">열기</button></div>
    <div class="card row between"><div><h3 style="margin:0">달란트 항목</h3><div class="sub">선생님들도 '+달란트' 창에서 항목을 만들 수 있어요</div></div><button class="btn ghost sm" style="white-space:nowrap;flex:none" onclick="openItemManager()">항목 관리</button></div>
    <div class="card"><h3>백업</h3><div class="sub" style="margin-bottom:8px">무료 플랜은 자동 백업이 없어요. 한 달에 한 번 내려받아 두세요.</div>
      <button class="btn" style="width:100%" onclick="backup()">전체 데이터 엑셀로 내려받기</button></div>`;
  loadNoticeAdmin();
  document.getElementById('code-edit').onclick = () => editSignupCode(signupCode);
  const off = document.getElementById('code-off');
  if (off) off.onclick = async () => { if (!await askDelete('가입 코드를 끌까요?', '끄면 새로 가입하는 선생님은 모두 승인 대기가 돼요.', '끄기')) return; await q(sb.from('app_settings').upsert({ key: 'signup_code', value: '', updated_at: new Date().toISOString() }), '껐어요'); viewAdmin(); };
}
async function editSignupCode(cur) {
  const v = await askForm(cur ? '가입 코드 바꾸기' : '가입 코드 만들기', [{ id: 'code', label: '새 코드 (6~20자, 영문·숫자·한글)', value: cur || '', placeholder: '예: good2027' }]);
  if (!v) return;
  const code = (v.code || '').trim();
  if (code.length < 6 || code.length > 20 || /\s/.test(code)) return toast('공백 없이 6~20자로 적어주세요');
  await q(sb.from('app_settings').upsert({ key: 'signup_code', value: code, updated_at: new Date().toISOString() }), '저장했어요');
  viewAdmin();
}
// 진급: 반 순서(sort)대로 한 단계 위 반으로, 마지막 반(7세반)은 졸업(명단에서 빼기)
function openPromote(auto) {
  const cls = [...S.classes].sort((a, b) => a.sort - b.sort);
  const up = cid => { const i = cls.findIndex(c => c.id === cid); return i >= 0 && i < cls.length - 1 ? cls[i + 1].id : 'grad'; };
  const target = k => auto ? up(k.class_id) : k.class_id;
  modal('반 편성·진급', `<div class="card"><button class="btn ghost" style="width:100%" onclick="openPromote(true)">모든 아이 한 반씩 올리기 (미리 채우기)</button>
      <div class="sub" style="margin-top:6px">버튼은 아래 칸을 미리 채우기만 해요. 확인하고 고친 뒤 맨 아래 '저장'을 눌러야 바뀌어요. ${esc(cls[cls.length - 1]?.name || '')} 아이는 '졸업'으로 채워져요.</div></div>
    ${(() => { let first = true; return cls.map(c => { const ks = S.children.filter(k => k.class_id === c.id); if (!ks.length) return ''; const nx = up(c.id), nxName = nx === 'grad' ? '졸업' : esc(cls.find(x => x.id === nx)?.name || ''); const open = first; first = false;
      return `<details class="card acc" ${open ? 'open' : ''}><summary>${esc(c.name)} <span class="sub">${ks.length}명</span></summary>
        <div class="sub" style="margin-bottom:4px">켜면 ${nxName}${nx === 'grad' ? '(명단에서 빠져요)' : '으로 올라가고'}, 끄면 ${esc(c.name)}에 남아요.</div>
        ${ks.map(k => `<div class="list-item pm-row" data-up="${nx}" data-from="${c.id}"><span class="grow">${esc(k.name)}</span><span class="tag pm-tag"></span>
          <select class="pm" data-kid="${k.id}" data-from="${k.class_id}" style="display:none">${cls.map(x => `<option value="${x.id}" ${target(k) === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}<option value="grad" ${target(k) === 'grad' ? 'selected' : ''}>졸업</option></select>
          <button class="pm-sw" role="switch" aria-label="${esc(k.name)} ${nxName}${nx === 'grad' ? '' : '으로'} 올리기"></button></div>`).join('')}</details>`; }).join(''); })()}
    <button class="btn" style="width:100%" id="pm-save">저장</button>`);
  const pmPaint = row => {
    const sel = row.querySelector('.pm'), stay = sel.value === sel.dataset.from;
    row.querySelector('.pm-sw').classList.toggle('on', !stay); row.querySelector('.pm-sw').setAttribute('aria-checked', !stay); // 켜면 올라감, 끄면 유지
    const t = row.querySelector('.pm-tag'); t.className = 'tag pm-tag ' + (stay ? 'warn' : 'ok');
    t.textContent = stay ? `${className(+sel.dataset.from)} 유지` : sel.value === 'grad' ? '졸업' : `${className(+sel.value)}으로`;
  };
  document.querySelectorAll('.pm-row').forEach(row => {
    pmPaint(row);
    row.querySelector('.pm-sw').onclick = () => { const sel = row.querySelector('.pm'); sel.value = sel.value === sel.dataset.from ? row.dataset.up : sel.dataset.from; pmPaint(row); };
  });
  document.getElementById('pm-save').onclick = async () => {
    const ch = [...document.querySelectorAll('.pm')].filter(s => s.value !== s.dataset.from);
    if (!ch.length) return toast('바뀐 반이 없어요');
    const grad = ch.filter(s => s.value === 'grad').length;
    if (!await askDelete(`${ch.length}명의 반을 바꿀까요?`, `${ch.length - grad}명 반 이동${grad ? `, ${grad}명 졸업(명단에서 빠지고 기록은 남아요)` : ''}`, '바꾸기')) return;
    let done = 0;
    try { for (const s of ch) { await q(sb.from('children').update(s.value === 'grad' ? { active: false } : { class_id: +s.value }).eq('id', s.dataset.kid)); done++; } }
    catch (e) { await loadCore(); closeModal(true); viewAdmin(); return toast(`${ch.length}명 중 ${done}명만 바뀌었어요. 명단을 확인하고 나머지를 다시 해 주세요`, 6000); } // 중간에 끊기면 얼마나 반영됐는지 알려준다
    toast(`${ch.length}명 반을 바꿨어요`); await loadCore(); closeModal(true); viewAdmin();
  };
}
// 승인: 역할·사역·반을 정하는 창에서 함께 저장
function approve(id) { openTeacher(id, true); }
// 지운 선생님의 로그인 계정도 함께 지운다 (그래야 같은 이메일로 다시 가입할 수 있어요). 실패해도 화면 동작에는 영향 없음
function dropAuthUser(id) { sb.functions.invoke('notify-signup', { body: { action: 'delete_user', user_id: id } }).catch(e => console.error(e)); }
async function rejectT(id) {
  if (!await askDelete(`${teacherName(id)} 선생님의 가입 신청을 거절할까요?`, '거절하면 승인 대기 목록에서 사라져요.', '거절')) return;
  await q(sb.from('teachers').delete().eq('id', id), '거절했어요'); dropAuthUser(id); viewAdmin();
  // 거절당한 사람이 로그인하면 '이 계정으로는 들어갈 수 없어요' 안내가 떠요
}
function openTeacher(id, approving = false) {
  const t = S.teachers.find(x => x.id === id);
  const tc = S.tclasses.filter(y => y.teacher_id === id);
  modal(`${esc(t.name)} 선생님`, `<div class="card stack"><h3>이름</h3><input id="tt-name" value="${esc(t.name)}" maxlength="20">
      <label class="sub">직책 (선택) <input id="tt-title" list="tt-titles" value="${esc(t.title)}" maxlength="10" placeholder="예: 부장, 총무, 서기"></label><datalist id="tt-titles">${['부장', '총무', '서기', '회계'].map(x => `<option value="${x}">`).join('')}</datalist>
      <div class="row between"><span class="sub" id="tt-email">가입 이메일: 확인하려면 누르세요</span><button class="btn ghost sm" id="tt-email-btn">이메일 확인</button></div></div>
    <div class="card stack"><h3>역할</h3>
      <select id="tt-role">${Object.entries(ROLE_LABEL).map(([k, l]) => `<option value="${k}" ${t.role === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <label class="row" style="padding:8px 0 0"><input type="checkbox" id="tt-treasurer" ${t.is_treasurer ? 'checked' : ''} style="width:20px;height:20px">회계 담당 <span class="sub">(지출 청구를 처리해요)</span></label>
      <div class="sub">관리자: 모든 반 수정·교사 승인 / 교사: 배정된 반만 수정 / 설교자: 교사와 같아요 (반이 배정되면 그 반을 수정). 주일 예배 정보는 모든 선생님이 수정해요</div></div>
    <div class="card"><h3>사역</h3>${DUTIES.map(d => `<label class="row" style="padding:4px 0"><input type="checkbox" class="tt-duty" value="${d}" ${t.duties.includes(d) ? 'checked' : ''} style="width:20px;height:20px">${d} <span class="sub">${DUTY_DESC[d]}</span></label>`).join('')}</div>
    <div class="card"><h3>반 배정</h3>${S.classes.map(c => { const cur = tc.find(y => y.class_id === c.id); return `<div class="row" style="padding:4px 0"><span class="grow">${esc(c.name)}</span>
      <select class="tt-cls" data-cid="${c.id}" style="width:120px"><option value="">-</option><option ${cur?.position === '담임' ? 'selected' : ''}>담임</option><option ${cur?.position === '보조' ? 'selected' : ''}>보조</option></select></div>`; }).join('')}</div>
    ${approving ? '<div class="sub" style="margin-bottom:8px">역할과 반을 정한 뒤 승인하면 바로 앱을 쓸 수 있어요.</div>' : ''}
    <button class="btn" style="width:100%" id="tt-save">${approving ? '승인하고 저장' : '저장'}</button>
    ${t.id !== S.me.id && !approving ? `<button class="btn warn" style="width:100%;margin-top:8px" id="tt-del">계정 삭제 (그만둔 선생님)</button>` : ''}`);
  document.getElementById('tt-email-btn').onclick = async () => {
    const email = await q(sb.rpc('admin_teacher_email', { tid: id }));
    document.getElementById('tt-email').textContent = '가입 이메일: ' + (email || '없음');
  };
  document.getElementById('tt-save').onclick = async () => {
    const duties = [...document.querySelectorAll('.tt-duty:checked')].map(x => x.value);
    const newRole = val('tt-role');
    if (t.role === 'admin' && newRole !== 'admin' && !S.teachers.some(x => x.id !== id && x.role === 'admin' && x.approved)) return toast('관리자가 한 명뿐이라 역할을 바꿀 수 없어요. 다른 선생님을 먼저 관리자로 정해 주세요', 4500);
    const upd = await q(sb.from('teachers').update({ name: val('tt-name') || t.name, title: val('tt-title').trim() || null, role: newRole, is_treasurer: document.getElementById('tt-treasurer').checked, duties, ...(approving ? { approved: true } : {}) }).eq('id', id).select('id'));
    if (!upd || !upd.length) return toast('저장되지 않았어요. 관리자 권한이 바뀌었는지 확인해 주세요', 4500);
    // 반 배정: 새 배정을 먼저 넣고 빠진 반만 지운다 (중간에 끊겨도 기존 배정이 통째로 사라지지 않게)
    const rows = [...document.querySelectorAll('.tt-cls')].filter(s => s.value).map(s => ({ teacher_id: id, class_id: +s.dataset.cid, position: s.value }));
    if (rows.length) await q(sb.from('teacher_classes').upsert(rows, { onConflict: 'teacher_id,class_id' }));
    const keep = rows.map(r => r.class_id);
    await q(keep.length ? sb.from('teacher_classes').delete().eq('teacher_id', id).not('class_id', 'in', `(${keep.join(',')})`) : sb.from('teacher_classes').delete().eq('teacher_id', id));
    toast(approving ? `${val('tt-name') || t.name} 선생님을 승인했어요` : '저장했어요'); closeModal(); await loadCore(); if (id === S.me.id) S.me = S.teachers.find(x => x.id === id); render();
  };
  const del = document.getElementById('tt-del');
  if (del) del.onclick = async () => { if (!await askDelete(`${t.name} 선생님 계정을 삭제할까요?`, '앱에 더 이상 들어올 수 없어요. 그동안 남긴 기록은 지워지지 않아요.')) return; await q(sb.from('teachers').delete().eq('id', id), '삭제했어요'); dropAuthUser(id); closeModal(); viewAdmin(); };
}
let itemBack = null;
function backToItems() { if (S.tab === 'admin') viewAdmin(); else openItemManager(itemBack); }
async function openItemManager(childId) {
  itemBack = childId || null;
  const { data: u } = await sb.from('talent_item_usage').select('*');
  const uses = Object.fromEntries((u || []).map(x => [x.item_id, x.uses]));
  modal('달란트 항목 관리', `<div class="card">
      ${S.items.map(i => `<div class="list-item"><div class="grow"><span class="name">${esc(i.name)}</span> <span class="sub">+${i.points}${i.active ? '' : ' · 사용 안 함'}</span><div class="sub">지급 ${uses[i.id] || 0}건${i.created_by ? ' · ' + esc(teacherName(i.created_by)) + ' 만듦' : ''}</div></div>
        ${isAdmin() || i.created_by === S.me.id ? `<button class="btn warn sm" onclick="delItem(${i.id})">삭제</button>` : ''}</div>`).join('')}
      <div class="row" style="margin-top:8px"><input id="it-new2" placeholder="새 항목 (예: 전도)" class="grow"><button class="btn sm" onclick="addItem('it-new2')">추가</button></div>
      <div class="sub" style="margin-top:6px">항목은 누구나 만들 수 있고, 만든 선생님과 관리자만 지울 수 있어요. 이미 지급된 항목은 지급을 모두 취소해야 지울 수 있어요.</div></div>`,
    childId ? () => openTalent(childId) : null);
}
async function addItem(inputId, childId) {
  const name = val(inputId); if (!name) return toast('항목 이름을 적어주세요');
  if (S.items.some(i => i.name === name)) return toast('같은 이름의 항목이 이미 있어요');
  await q(sb.from('talent_items').insert({ name, points: 1, sort: S.items.length + 1, created_by: S.me.id }), `'${name}' 항목을 만들었어요`);
  await loadCore();
  if (childId) openTalent(childId); else backToItems();
}
async function delItem(id) {
  const it = S.items.find(i => i.id === id);
  const { data: logs } = await sb.from('talent_logs').select('*').eq('item_id', id).order('sunday', { ascending: false });
  if (logs && logs.length) return openItemUsage(id);
  if (!await askDelete(`'${it.name}' 항목을 삭제할까요?`, '이 항목으로 지급된 달란트는 없어요.')) return;
  await q(sb.from('talent_items').delete().eq('id', id), '항목을 삭제했어요');
  await loadCore(); closeModal(true); backToItems();
}
async function openItemUsage(id) {
  const it = S.items.find(i => i.id === id);
  const { data: logs } = await sb.from('talent_logs').select('*').eq('item_id', id).order('sunday', { ascending: false });
  const list = logs || [];
  const blocked = list.filter(l => !canEditChild(l.child_id)).length;
  modal(`'${esc(it.name)}' 지급 내역`, `
    <div class="card">${list.length ? `<div class="sub" style="margin-bottom:6px">이 항목으로 지급된 달란트가 ${list.length}건 있어서 바로 지울 수 없어요. 아래에서 모두 취소하면 삭제할 수 있어요.</div>
      ${list.map(l => `<div class="list-item"><div class="grow"><span class="name">${esc(childById(l.child_id)?.name || '(명단에서 뺀 아이)')}</span><span class="tag">${esc(className(childById(l.child_id)?.class_id))}</span><div class="sub">${fmtDate(l.sunday)} · +${l.points} · ${esc(teacherName(l.created_by))}</div></div>
        ${canEditChild(l.child_id) ? `<button class="btn warn sm" onclick="cancelTalent('${l.id}','${l.child_id}',()=>openItemUsage(${id}))">지급 취소</button>` : '<span class="sub">담당 반 아님</span>'}</div>`).join('')}
      ${blocked ? `<div class="sub" style="margin-top:6px">${blocked}건은 다른 반이라 그 반 선생님이나 관리자가 취소해야 해요.</div>` : ''}`
      : `<div class="sub">지급 내역이 모두 취소됐어요. 이제 항목을 삭제할 수 있어요.</div><button class="btn warn" style="width:100%;margin-top:10px" onclick="delItem(${id})">'${esc(it.name)}' 항목 삭제</button>`}</div>`, backToItems);
}
async function backup() {
  if (!window.XLSX) { await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
  const all = async (table, order) => { let out = [], from = 0; for (;;) { const { data } = await sb.from(table).select('*').order(order).range(from, from + 999); out = out.concat(data || []); if (!data || data.length < 1000) return out; from += 1000; } };
  const kidName = id => S.children.find(c => c.id === id)?.name || '';
  const [kids, att, tl, pr, ob, sf, gd] = await Promise.all([all('children', 'name'), all('attendance', 'sunday'), all('talent_logs', 'created_at'), all('prayer_requests', 'created_at'), all('observations', 'created_at'), all('safety_notes', 'created_at'), all('guardians', 'created_at')]);
  const wb = XLSX.utils.book_new();
  const add = (name, rows) => XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), name);
  add('아이', kids.map(k => ({ 이름: k.name, 반: className(k.class_id), 성별: k.gender, 생일월: k.birth_month, 생일일: k.birth_day, 특이사항: k.note, 형제: k.family_id ? kids.filter(x => x.family_id === k.family_id && x.id !== k.id).map(x => x.name).join(', ') : '', 재적: k.active ? 'O' : 'X' })));
  add('출석', att.map(a => ({ 주일: a.sunday, 아이: kidName(a.child_id), 반: className(childById(a.child_id)?.class_id), 상태: STATUS_LABEL[a.status] })));
  add('달란트', tl.map(l => ({ 주일: l.sunday, 아이: kidName(l.child_id), 항목: l.label, 점수: l.points, 메모: l.memo, 기록: teacherName(l.created_by) })));
  add('기도제목', pr.map(p => ({ 날짜: p.created_at.slice(0, 10), 아이: kidName(p.child_id), 내용: p.content, 응답: p.answered ? 'O' : '' })));
  add('관찰기록', ob.map(o => ({ 날짜: o.created_at.slice(0, 10), 아이: kidName(o.child_id), 내용: o.content, 기록: teacherName(o.created_by) })));
  add('안전메모', sf.map(s => ({ 아이: kidName(s.child_id), 내용: s.content })));
  add('보호자', gd.map(g => ({ 아이: kidName(g.child_id), 관계: g.relation, 이름: g.name, 직분: g.title, 메모: g.memo })));
  XLSX.writeFile(wb, `유치부_백업_${ymd(new Date())}.xlsx`);
}

// 명단에서 빠진 아이 보기·되살리기 (관리 탭, 관리자만)
async function goneKids() {
  const { data } = await sb.from('children').select('id,name,class_id').eq('active', false).order('name');
  return data || [];
}
const viewAdminGoneBase = viewAdmin;
viewAdmin = async function () {
  await viewAdminGoneBase();
  if (S.tab !== 'admin') return;
  const n = (await goneKids()).length, el = document.getElementById('gone-n');
  if (el) el.textContent = n ? `${n}명` : '';
};
async function openGone() {
  const ks = await goneKids();
  modal('빠진 아이', ks.length ? `<div class="card"><div class="sub" style="margin-bottom:6px">되살리면 마지막에 있던 반으로 돌아가고, 출석·달란트 기록도 그대로 보여요.</div>${ks.map(k => `<div class="list-item"><div class="grow"><span class="name">${esc(k.name)}</span> <span class="tag">${esc(className(k.class_id))}</span></div><button class="btn ghost sm" style="flex:none" data-revive="${k.id}" data-name="${esc(k.name)}">되살리기</button></div>`).join('')}</div>` : '<div class="card"><div class="empty">빠진 아이가 없어요</div></div>');
  document.querySelectorAll('[data-revive]').forEach(b => b.onclick = async () => {
    if (!await askDelete(`${b.dataset.name} 아이를 다시 명단에 넣을까요?`, '마지막에 있던 반으로 돌아가요.', '되살리기')) return;
    await q(sb.from('children').update({ active: true }).eq('id', b.dataset.revive), '명단에 다시 넣었어요');
    await loadCore(); closeModal(true); viewAdmin();
  });
}

// 변경 기록 (관리자만): 종류·선생님으로 걸러 보기. 기록은 서버 트리거가 자동으로 남겨요
const LOG_KIND = { child: '아이 정보', safety: '안전 메모', move: '반 이동', gone: '빼기·되살리기', att: '출석', notice: '공지' };
let logFilter = { kind: '', who: '' };
async function openChangeLog() {
  const { data, error } = await sb.from('change_log').select('id,at,actor_name,kind,summary').order('at', { ascending: false }).limit(300);
  if (error) return toast('기록을 불러오지 못했어요');
  const rows = data || [], names = [...new Set(rows.map(r => r.actor_name).filter(Boolean))];
  const list = rows.filter(r => (!logFilter.kind || r.kind === logFilter.kind) && (!logFilter.who || r.actor_name === logFilter.who));
  const dt = a => { const d = new Date(a); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  modal('변경 기록', `<div class="card"><div class="chips pick"><button class="chip ${logFilter.kind ? '' : 'on'}" data-k="">전체</button>${Object.entries(LOG_KIND).map(([k, l]) => `<button class="chip ${logFilter.kind === k ? 'on' : ''}" data-k="${k}">${l}</button>`).join('')}</div>
    <select id="log-who" style="margin-top:8px"><option value="">모든 선생님</option>${names.map(n => `<option ${logFilter.who === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
    <div class="sub" style="margin:6px 0">최근 300건까지 보여요. 안전 메모는 내용 없이 '수정했다'만 남아요.</div>
    ${list.length ? list.map(r => `<div class="list-item"><div class="grow">${esc(r.summary)}<div class="sub">${dt(r.at)} · ${esc(r.actor_name || '알 수 없음')}</div></div></div>`).join('') : '<div class="empty">기록이 없어요</div>'}</div>`);
  document.querySelectorAll('#modal [data-k]').forEach(b => b.onclick = () => { logFilter.kind = b.dataset.k; openChangeLog(); });
  document.getElementById('log-who').onchange = e => { logFilter.who = e.target.value; openChangeLog(); };
}
// 아이 카드 맨 아래 '마지막 수정' 한 줄 (이름·시각만, 모든 선생님)
const openChildLastBase = openChild;
openChild = async function (id) {
  await openChildLastBase(id);
  const m = document.querySelector('#modal .modal'); if (!m) return;
  const { data } = await sb.rpc('last_change', { p_target: id });
  const r = Array.isArray(data) ? data[0] : data;
  if (r && r.at && document.querySelector('#modal .modal') === m) { const d = new Date(r.at); m.insertAdjacentHTML('beforeend', `<div class="sub" style="text-align:center;margin:8px 0">마지막 수정 ${esc(r.actor_name || '')} · ${d.getMonth() + 1}/${d.getDate()}</div>`); }
};

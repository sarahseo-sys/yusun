// ---------- 출석 ----------
async function viewAtt() {
  const my = S._attSeq = (S._attSeq || 0) + 1; // 날짜·반을 연달아 바꾸면 늦게 온 옛 응답은 그리지 않는다
  const date = S.attDate, cid = S.attClass;
  const isAll = cid === 'all', flt = S.attFilter || 'all';
  const kids = isAll ? S.children.slice() : S.children.filter(c => c.class_id === cid);
  const { data } = await sb.from('attendance').select('*').eq('sunday', date).in('child_id', kids.map(k => k.id).length ? kids.map(k => k.id) : ['00000000-0000-0000-0000-000000000000']);
  S.attendance = data || [];
  const absent2 = await fetchAbsentSet();
  if (my !== S._attSeq) return;
  const editable = isAll ? false : canEditClass(cid);
  const by = id => S.attendance.find(a => a.child_id === id);
  const cnt = S.attendance.filter(a => a.status === 'present').length;
  const isPresent = k => by(k.id)?.status === 'present';
  const shown = kids.filter(k => flt === 'all' || (flt === 'present' ? isPresent(k) : !isPresent(k)));
  const kidRow = k => {
    const a = by(k.id); const st = a?.status;
    const warn = safetyOf(k.id).length;
    return `<div class="list-item" style="flex-wrap:wrap">
          <div class="grow" onclick="openChild('${k.id}')"><span class="name kid-link">${esc(k.name)} ›</span>${GENDER_TAG(k.gender)}${warn ? ' <span class="tag warn">⚠ 안전</span>' : ''}${absent2.has(k.id) ? ' <span class="tag gold">2주 결석</span>' : ''}${k.birth_month ? '' : '<div class="sub"><span class="nobday">생일 미입력</span></div>'}</div>
          <button class="status ${st === 'present' ? 'present' : 'todo'}" onclick="tapStatus('${k.id}')">${st === 'present' ? '✓ 출석' : '출석 체크'}</button>
        </div>`;
  };
  const listHtml = !shown.length ? `<div class="empty">${kids.length ? (flt === 'present' ? '출석한 아이가 없어요' : '결석한 아이가 없어요') : `아직 이 반에 등록된 아이가 없어요${editable ? '. 오른쪽 위의 \'+ 아이\'를 눌러 추가해 주세요' : ''}`}</div>`
    : isAll ? S.classes.map(c => { const g = shown.filter(k => k.class_id === c.id); return g.length ? `<div class="sub" style="font-weight:600;margin:10px 0 2px">${esc(c.name)} · ${g.length}명</div>${g.map(kidRow).join('')}` : ''; }).join('')
    : shown.map(kidRow).join('');
  const canAdd = isAdmin() || myClassIds().length;
  view().innerHTML = topbar('출석', canAdd ? '<button class="btn ghost sm" onclick="openChildForm()">+ 아이</button>' : '') + `
    <div class="card row between">
      <button class="btn ghost sm" onclick="S.attDate=addDays(S.attDate,-7);viewAtt()">◀</button>
      <button class="cal-title" style="text-align:center" aria-label="날짜 골라서 이동" onclick="openAttDate()"><div class="name">${fmtDate(date)} 주일 ▾</div><div class="sub">${date === lastSunday() ? '이번 주' : '눌러서 다른 날짜 고르기'}</div></button>
      <button class="btn ghost sm" ${date >= lastSunday() ? 'disabled' : ''} onclick="S.attDate=addDays(S.attDate,7);viewAtt()">▶</button>
    </div>
    <input id="att-q" placeholder="🔍 아이 이름 검색 (모든 반)" value="${esc(S.attQuery)}" style="margin-bottom:10px" oninput="S.attQuery=this.value;showKidSearch()">
    <div id="kid-search"></div>
    <div class="chips fit"><button class="chip ${isAll ? 'on' : ''}" onclick="S.attClass='all';viewAtt()">전체</button>${S.classes.map(c => `<button class="chip ${c.id === cid ? 'on' : ''}" onclick="S.attClass=${c.id};viewAtt()">${esc(c.name)}${myClassIds().includes(c.id) ? ' ★' : ''}</button>`).join('')}</div>
    <div class="card">
      <div class="row between" style="margin-bottom:4px"><h3 style="margin:0">${isAll ? '전체' : esc(className(cid))} · ${cnt}/${kids.length}명</h3>
        ${!isAll && kids.length ? `<button class="btn ghost sm" onclick="allPresent()">모두 출석</button>` : ''}</div>
      <div class="chips" style="margin:6px 0">${[['all', `전체 ${kids.length}`], ['present', `출석 ${cnt}`], ['absent', `결석 ${kids.length - cnt}`]].map(([v, l]) => `<button class="chip ${flt === v ? 'on' : ''}" data-flt="${v}" onclick="S.attFilter='${v}';viewAtt()">${l}</button>`).join('')}</div>
      ${!editable && !isAll ? '<div class="sub">다른 반이에요. 출석 체크는 도와줄 수 있고, 정보 수정은 담당 반만 할 수 있어요.</div>' : ''}
      ${listHtml}
      <button class="link-btn" style="margin-top:6px" onclick="openAttStats()">📅 출석 현황 보기 ›</button>
    </div>
    <div class="sub">'출석 체크'를 누르면 출석, 다시 누르면 취소돼요. 체크하지 않은 아이는 결석으로 계산돼요.</div>`;
  showKidSearch();
}
// 이름 검색: 모든 반에서 찾고, 누르면 아이 정보가 열림
function showKidSearch() {
  const box = document.getElementById('kid-search'); if (!box) return;
  const qy = S.attQuery.trim();
  if (!qy) { box.innerHTML = ''; return; }
  const found = S.children.filter(c => c.name.includes(qy));
  box.innerHTML = `<div class="card">${found.length ? found.map(c => `<div class="list-item" onclick="openChild('${c.id}')"><div class="grow"><span class="name kid-link">${esc(c.name)} ›</span>${GENDER_TAG(c.gender)}<span class="tag">${esc(className(c.class_id))}</span></div></div>`).join('') : '<div class="empty">찾는 아이가 없어요</div>'}</div>`;
}
// 출석 버튼: 누르면 출석, 다시 누르면 해제. 출석이 아니면 결석.
async function tapStatus(childId) {
  const on = S.attendance.find(a => a.child_id === childId)?.status === 'present';
  const name = childById(childId)?.name || '';
  if (on) await q(sb.from('attendance').delete().eq('child_id', childId).eq('sunday', S.attDate), `${name} 출석 해제`);
  else await q(sb.from('attendance').upsert({ child_id: childId, sunday: S.attDate, status: 'present', updated_by: S.me.id, updated_at: new Date().toISOString() }), `${name} 출석 체크`);
  viewAtt();
}
async function allPresent() {
  const kids = S.children.filter(c => c.class_id === S.attClass && !S.attendance.some(a => a.child_id === c.id));
  if (!kids.length) return toast('이미 모두 체크했어요');
  if (!await askForm(`${className(S.attClass)} ${kids.length}명을 모두 출석으로 할까요?`, [], '모두 출석')) return;
  await q(sb.from('attendance').upsert(kids.map(k => ({ child_id: k.id, sunday: S.attDate, status: 'present', updated_by: S.me.id })), { onConflict: 'child_id,sunday' }), `${kids.length}명 출석 체크`);
  viewAtt();
}

// ---------- 출석 현황 ----------
// 출석 현황: 기간을 고르고, 반을 누르면 아래에 그 반 아이별 출석률이 보여요
const AS_PRESETS = [['month', '이번 달'], ['m3', '최근 3개월'], ['year', '올해'], ['all', '전체'], ['custom', '직접']];
function asRange(p) {
  const t = ymd(new Date()), y = t.slice(0, 4);
  if (p === 'month') return [t.slice(0, 7) + '-01', t];
  if (p === 'm3') { const d = new Date(), day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() - 3); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return [ymd(d), t]; }
  if (p === 'year') return [y + '-01-01', t];
  if (p === 'all') return ['2000-01-01', t];
  return [S.asFrom, S.asTo];
}
async function openAttStats() {
  S.asPreset = S.asPreset || 'year';
  if (!S.asClass || !S.classes.some(c => c.id === S.asClass)) S.asClass = myClassIds()[0] || S.classes[0]?.id;
  modal('📅 출석 현황', `<div class="chips" id="as-pre">${AS_PRESETS.map(([k, l]) => `<button class="chip" data-p="${k}" onclick="asSetPreset('${k}')">${l}</button>`).join('')}</div>
    <div id="as-custom" class="row" style="display:none;margin-bottom:10px"><input id="as-from" type="date" class="grow"><span class="sub">~</span><input id="as-to" type="date" class="grow"><button class="btn sm" onclick="asApplyCustom()">조회</button></div>
    <div id="as-body"><div class="empty">불러오는 중…</div></div>`);
  asLoad();
}
function asSetPreset(p) {
  S.asPreset = p;
  if (p === 'custom') { const [f, t] = S.asFrom ? [S.asFrom, S.asTo] : asRange('m3'); document.getElementById('as-from').value = f; document.getElementById('as-to').value = t; }
  asLoad();
}
function asApplyCustom() {
  const f = val('as-from'), t = val('as-to');
  if (!f || !t) return toast('시작일과 끝나는 날을 모두 골라주세요');
  if (f > t) return toast('시작일이 끝나는 날보다 늦어요');
  S.asFrom = f; S.asTo = t; asLoad();
}
async function asLoad() {
  document.querySelectorAll('#as-pre .chip').forEach(b => b.classList.toggle('on', b.dataset.p === S.asPreset));
  const cu = document.getElementById('as-custom'); if (cu) cu.style.display = S.asPreset === 'custom' ? 'flex' : 'none';
  if (S.asPreset === 'custom' && !S.asFrom) { const [f, t] = asRange('m3'); S.asFrom = f; S.asTo = t; document.getElementById('as-from').value = f; document.getElementById('as-to').value = t; }
  const [from, to] = asRange(S.asPreset);
  const body = document.getElementById('as-body'); if (!body) return;
  body.innerHTML = '<div class="empty">불러오는 중…</div>';
  // 1000줄을 넘어도 빠짐없이 가져온다 (한 번에 1000줄까지만 오기 때문)
  const pageAll = async mk => { const out = []; for (let i = 0; i < 20; i++) { const { data, error } = await mk().range(i * 1000, i * 1000 + 999); if (error) return { data: out, error }; out.push(...(data || [])); if ((data || []).length < 1000) break; } return { data: out }; };
  const at = await pageAll(() => sb.from('attendance').select('child_id,sunday,status').gte('sunday', from).lte('sunday', to).order('sunday').order('child_id'));
  if (at.error) { body.innerHTML = '<div class="empty">불러오지 못했어요. 인터넷을 확인하고 다시 열어 주세요</div>'; return; }
  S.asAtt = (at.data || []).filter(a => a.status === 'present');
  S.asDays = [...new Set((at.data || []).map(a => a.sunday))].sort();
  asRender(from, to);
}
// 출석률 분모: 아이가 등록된 날 이후의 주일 + 그 아이가 출석한 주일 (등록 전 주일을 결석으로 세지 않음)
// 연말(2026-12-31)까지 등록한 아이는 출석을 센 첫 주일(12/6)부터 센다. 그 이후에 들어온 아이는 실제 등록일부터.
const joinedYmd = k => {
  if (!(k && k.created_at)) return '0000-00-00';
  const d = new Date(new Date(k.created_at).getTime() + 9 * 36e5).toISOString().slice(0, 10);
  return d > '2026-12-06' && d <= '2026-12-31' ? '2026-12-06' : d;
};
const kidDays = (k, days, attended) => days.filter(d => d >= joinedYmd(k) || attended.has(d));
function asRender(from, to) {
  const body = document.getElementById('as-body'); if (!body) return;
  const [f, t] = from ? [from, to] : asRange(S.asPreset);
  const days = S.asDays, all = S.children;
  const cnt = k => S.asAtt.filter(a => a.child_id === k.id).length;
  const attSet = k => new Set(S.asAtt.filter(a => a.child_id === k.id).map(a => a.sunday));
  const dayList = k => kidDays(k, days, attSet(k));
  const rate = list => { const den = list.reduce((a, k) => a + dayList(k).length, 0); return den ? Math.round(list.reduce((a, k) => a + cnt(k), 0) / den * 100) + '%' : '-'; };
  const cls = S.classes.find(c => c.id === S.asClass);
  const ks = all.filter(k => k.class_id === S.asClass).sort((a, b) => cnt(b) - cnt(a) || a.name.localeCompare(b.name, 'ko'));
  body.innerHTML = `<div class="sub" style="margin-bottom:8px">${f === '2000-01-01' ? '처음' : fmtDate(f)} ~ ${fmtDate(t)} · 출석 기록된 주일 ${days.length}번</div>
    <div class="card"><h3>전체 아이 ${all.length}명</h3>
      <div style="text-align:center"><div class="sub">전체 출석률</div><div class="big">${rate(all)}</div></div></div>
    <div class="card"><h3>반별 <span class="sub">(반을 누르면 아래에 아이별로 보여요)</span></h3>${S.classes.map((c, ci) => { const cs = all.filter(k => k.class_id === c.id); return `<div class="list-item" style="cursor:pointer;${c.id === S.asClass ? 'background:#eaf6f3;border-radius:10px' : ''}" onclick="S.asClass=S.classes[${ci}].id;asRender();document.getElementById('as-class').scrollIntoView({behavior:'smooth',block:'start'})">
      <span class="grow name">${c.id === S.asClass ? '▸ ' : ''}${esc(c.name)} <span class="sub">${cs.length}명 · 출석률 ${rate(cs)}</span></span><span class="sub">›</span></div>`; }).join('')}</div>
    <div class="card" id="as-class"><h3>${esc(cls?.name || '')} 아이별 출석</h3>
      ${ks.length ? ks.map(k => `<div class="list-item" onclick="openChild('${k.id}')" style="cursor:pointer"><div class="grow">${esc(k.name)}${GENDER_TAG(k.gender)}
        <div class="sub">출석 ${cnt(k)}/${dayList(k).length}회${dayList(k).length ? ` (${Math.round(cnt(k) / dayList(k).length * 100)}%)` : ''}</div>
        ${dayList(k).length ? `<div style="display:flex;flex-wrap:wrap;gap:3px;margin:4px 0">${dayList(k).map(d => { const on = S.asAtt.some(a => a.child_id === k.id && a.sunday === d); return `<span title="${fmtDate(d)} ${on ? '출석' : '결석'}" style="width:10px;height:10px;border-radius:50%;background:${on ? 'var(--accent)' : '#e3e3e3'}"></span>`; }).join('')}</div>` : ''}</div><span class="sub">›</span></div>`).join('') : '<div class="empty">이 반에 아이가 없어요</div>'}</div>
    <div class="sub">동그라미는 주일별 출석(초록)·결석(회색). 이름을 누르면 아이 정보가 열려요.</div>`;
}

function openChildForm(childId) {
  const c = childId ? childById(childId) : null;
  const classes = S.classes.filter(x => canEditClass(x.id));
  modal(c ? '아이 정보 수정' : '아이 추가', `<div class="stack">
    <input id="cf-name" placeholder="이름 (예: 김하은 또는 김하○)" value="${esc(c?.name)}">
    <div class="chips" style="flex-wrap:wrap">${classes.map(x => `<label class="chip${(c ? c.class_id : (myClassIds()[0] || S.attClass)) === x.id ? ' on' : ''}" style="cursor:pointer"><input type="radio" name="cf-class" value="${x.id}" ${(c ? c.class_id : (myClassIds()[0] || S.attClass)) === x.id ? 'checked' : ''} style="display:none" onchange="document.querySelectorAll('[name=cf-class]').forEach(r=>r.parentElement.classList.toggle('on',r.checked))">${esc(x.name)}</label>`).join('')}</div>
    <div class="grid2"><label class="item-chip row" style="justify-content:center"><input type="radio" name="cf-g" value="남" ${c?.gender === '남' ? 'checked' : ''} style="width:18px;height:18px">남자</label><label class="item-chip row" style="justify-content:center"><input type="radio" name="cf-g" value="여" ${c?.gender === '여' ? 'checked' : ''} style="width:18px;height:18px">여자</label></div>
    <div class="grid2"><select id="cf-bm"><option value="">생일 월 (선택)</option>${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}" ${c?.birth_month === i + 1 ? 'selected' : ''}>${i + 1}월</option>`).join('')}</select>
      <select id="cf-bd"><option value="">일</option>${Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}" ${c?.birth_day === i + 1 ? 'selected' : ''}>${i + 1}일</option>`).join('')}</select></div>
    <label class="row" style="gap:6px"><input type="checkbox" id="cf-lunar" ${c?.birth_lunar ? 'checked' : ''} style="width:20px;height:20px">음력 생일 <span class="sub">(양력으로 바꿔서 보여줘요)</span></label>
    <div class="sub" id="cf-bd-preview" style="color:var(--accent);font-weight:600;min-height:18px"></div>
    <textarea id="cf-note" placeholder="특이사항 (성향, 분리불안, 좋아하는 것 등)">${esc(c?.note)}</textarea>
    <div class="sub">연락처·생년월일·주소는 넣지 않아요.</div>
    <button class="btn" style="width:100%" id="cf-save">저장</button>
    ${c ? `<button class="btn warn" style="width:100%" id="cf-del">명단에서 빼기</button>` : ''}</div>`);
  const cfLunar = document.getElementById('cf-lunar'), cfPrev = document.getElementById('cf-bd-preview');
  const cfPreview = () => {
    const m = +val('cf-bm') || 0, d = +val('cf-bd') || 0;
    if (cfPrev) cfPrev.textContent = cfLunar?.checked ? (LunarK.lunarPreview(m, d) || (m && !d ? '일까지 고르면 양력 날짜를 보여줘요' : '')) : '';
  };
  ['cf-bm', 'cf-bd'].forEach(id => { const el = document.getElementById(id); if (el) el.onchange = cfPreview; });
  if (cfLunar) cfLunar.onchange = cfPreview;
  cfPreview();
  document.getElementById('cf-save').onclick = async () => {
    const bm = val('cf-bm') ? +val('cf-bm') : null, bd = bm && val('cf-bd') ? +val('cf-bd') : null;
    const lunar = !!cfLunar?.checked;
    const row = { name: val('cf-name'), class_id: +(document.querySelector('input[name=cf-class]:checked')?.value || 0), gender: document.querySelector('input[name=cf-g]:checked')?.value || null, birth_month: bm, birth_day: bd, note: val('cf-note') || null };
    if (!row.name) return toast('이름을 적어주세요');
    if (!row.class_id) return toast('반을 골라주세요');
    if (lunar && bm && !bd) return toast('음력 생일은 일까지 골라 주세요');
    if (lunar && bd > 30) return toast('음력은 29일 또는 30일까지예요');
    if (!lunar && bd && bd > new Date(2024, bm, 0).getDate()) return toast(`${bm}월에는 ${bd}일이 없어요`);
    if (S.hasBirthLunar) row.birth_lunar = lunar;
    if (c) await q(sb.from('children').update(row).eq('id', c.id), '저장했어요');
    else await q(sb.from('children').insert(row), '추가했어요');
    await loadCore(); closeModal(); render(); if (c) openChild(c.id);
  };
  if (c) document.getElementById('cf-del').onclick = async () => {
    if (!await askDelete(`${c.name}을(를) 명단에서 뺄까요?`, '출석·기도제목 기록은 남고, 명단과 출석 화면에서만 사라져요.', '명단에서 빼기')) return;
    await q(sb.from('children').update({ active: false }).eq('id', c.id), '명단에서 뺐어요');
    await loadCore(); closeModal(); render();
  };
}

async function openChild(childId) {
  const c = childById(childId); if (!c) return;
  const ed = canEditChild(childId);
  const sibs = c.family_id ? S.children.filter(x => x.family_id === c.family_id && x.id !== c.id) : [];
  const famIds = [c.id, ...sibs.map(x => x.id)];
  const [pr, ob, at, gd] = await Promise.all([
    sb.from('prayer_requests').select('*').eq('child_id', childId).order('created_at', { ascending: false }),
    sb.from('observations').select('*').eq('child_id', childId).order('created_at', { ascending: false }),
    sb.from('attendance').select('child_id,sunday,status').gte('sunday', addDays(lastSunday(), -77)).eq('status', 'present'),
    sb.from('guardians').select('*').in('child_id', famIds).order('created_at'),
  ]);
  const sf = safetyOf(childId);
  const recDays = [...new Set((at.data || []).map(a => a.sunday))].sort().reverse(); // 누군가 출석 체크한 주일 = 예배가 있었던 주일
  const mine = new Set((at.data || []).filter(a => a.child_id === childId).map(a => a.sunday));
  const att = recDays.filter(d => d >= joinedYmd(c) || mine.has(d)).map(d => ({ sunday: d, present: mine.has(d) }));
  const rate = att.length ? Math.round(att.filter(a => a.present).length / att.length * 100) : null;
  modal(`${esc(c.name)} ${GENDER_TAG(c.gender)}<span class="tag">${esc(className(c.class_id))}</span>`, `
    <div class="row" style="margin-bottom:12px;gap:6px;flex-wrap:wrap">
      ${rate != null ? `<span class="tag" style="font-size:13px;padding:5px 10px">최근 출석률 ${rate}%</span>` : ''}
      ${(() => { const nb = c.birth_lunar ? LunarK.nextBirthday(c, ymd(new Date())) : null; const t = c.birth_month ? (c.birth_lunar ? `🎂 음력 ${c.birth_month}월${c.birth_day ? ' ' + c.birth_day + '일' : ''}${nb ? ` · 양력 ${nb.y}년 ${nb.m}월 ${nb.d}일` : ''}` : `🎂 ${c.birth_month}월${c.birth_day ? ' ' + c.birth_day + '일' : ''}`) : (ed ? '🎂 생일 등록하기' : '생일 미등록'); return ed ? `<button class="tag ${c.birth_month ? '' : 'boy'}" id="bd-chip" style="font-size:13px;padding:5px 10px;cursor:pointer;border:0" onclick="editChildBirth('${c.id}')">${t}</button>` : `<span class="tag" style="font-size:13px;padding:5px 10px">${t}</span>`; })()}
    </div>
    <div id="bd-panel"></div>
    <div class="card" style="border:1.5px solid var(--warn)"><h3>⚠ 안전 메모 <span class="sub">(모든 교사가 봐요)</span></h3>
      ${sf.length ? sf.map(s => `<div class="safety row between" style="margin-bottom:6px"><span class="grow">${esc(s.content)}</span>${ed ? `${moreBtn(`editRow('safety_notes','${s.id}','${c.id}',true)`, `delRow('safety_notes','${s.id}','${c.id}',true)`)}` : ''}</div>`).join('') : '<div class="empty">없음</div>'}
      ${ed ? addLine('safety_notes', c.id, '예: 땅콩 알레르기, 계단 주의') : ''}</div>
    <div class="card" id="note-card"><h3>특이사항 <span class="sub">늘 알아둘 것 (예: 낯을 가려요)</span></h3><div id="note-body" style="white-space:pre-wrap;font-size:14px">${ed ? `<button class="edit-tap" onclick="editChildNote('${c.id}')"><span style="white-space:pre-wrap">${c.note ? esc(c.note) : '<span class="sub">눌러서 적어요</span>'}</span></button>` : (c.note ? esc(c.note) : '<span class="empty">없음</span>')}</div></div>
    <details class="card acc" data-sec="pr" ${S.openSec.has('pr') ? 'open' : ''} ontoggle="this.open ? S.openSec.add('pr') : S.openSec.delete('pr')"><summary>🙏 기도제목 <span class="sub">${(() => { const n = (pr.data || []).filter(p => !p.answered).length; return n ? `기다리는 기도 ${n}개` : (pr.data || []).length ? '모두 응답됨' : '없음'; })()}</span></summary>
      ${(pr.data || []).length ? pr.data.map(p => `<div class="list-item"><input type="checkbox" ${p.answered ? 'checked' : ''} ${ed ? '' : 'disabled'} style="width:20px;height:20px;accent-color:var(--accent)" onchange="toggleAnswered('${p.id}', this.checked, '${c.id}')">
        <div class="grow"><span class="${p.answered ? 'muted-line' : ''}">${p.restricted ? '🔒 ' : ''}${esc(p.content)}</span><div class="sub">${fmtTime(p.created_at)}${p.answered ? ' · 응답됨' : ''}${p.restricted ? ' · 담임·보조만' : ''}</div></div>
        ${ed ? `${moreBtn(`editRow('prayer_requests','${p.id}','${c.id}')`, `delRow('prayer_requests','${p.id}','${c.id}')`)}` : ''}</div>`).join('') : '<div class="empty">없음</div>'}
      ${ed ? addLine('prayer_requests', c.id, '기도제목 추가') : ''}</details>
    <details class="card acc" data-sec="ob" ${S.openSec.has('ob') ? 'open' : ''} ontoggle="this.open ? S.openSec.add('ob') : S.openSec.delete('ob')"><summary>📝 관찰 기록 <span class="sub">${(ob.data || []).length ? (ob.data || []).length + '건' : '없음'} · 그날 있었던 일</span></summary>
      ${(ob.data || []).length ? ob.data.map(o => `<div class="list-item"><div class="grow">${esc(o.content)}<div class="sub">${fmtTime(o.created_at)} · ${esc(teacherName(o.created_by))}</div></div>${ed ? `${moreBtn(`editRow('observations','${o.id}','${c.id}')`, `delRow('observations','${o.id}','${c.id}')`)}` : ''}</div>`).join('') : '<div class="empty">없음</div>'}
      ${ed ? addLine('observations', c.id, '오늘 있었던 일, 상담 내용') : ''}</details>
    <details class="card acc" data-sec="gd" ${S.openSec.has('gd') ? 'open' : ''} ontoggle="this.open ? S.openSec.add('gd') : S.openSec.delete('gd')"><summary>👪 보호자 메모 <span class="sub">${(gd.data || []).length}건 · 연락처는 적지 않아요</span></summary>
      ${(gd.data || []).length ? gd.data.map(g => `<div class="list-item"><div class="grow"><span class="name">${esc(g.relation)}</span> ${esc(g.name || '')}${g.title ? ` <span class="tag">${esc(g.title)}</span>` : ''}${g.child_id !== c.id ? ` <span class="sub">· ${esc(childById(g.child_id)?.name || '')} 카드에서 등록</span>` : ''}${g.memo ? `<div class="sub" style="white-space:pre-wrap">${esc(g.memo)}</div>` : ''}</div>
        ${canEditChild(g.child_id) ? `${moreBtn(`editGuardian('${g.id}','${c.id}')`, `delGuardian('${g.id}','${c.id}')`)}` : ''}</div>`).join('') : '<div class="empty">없음</div>'}
      ${sibs.length ? '<div class="sub" style="margin-top:4px">형제 카드에 적은 보호자 메모도 함께 보여요.</div>' : ''}
      ${ed ? `<div class="stack" style="margin-top:8px"><div class="grid2"><select id="gd-rel"><option>어머니</option><option>아버지</option><option>할머니</option><option>할아버지</option><option>기타</option></select><input id="gd-title" placeholder="직분 (예: 집사)"></div>
        <input id="gd-name" placeholder="이름 (선택)"><input id="gd-memo" placeholder="메모 (예: 2부 예배 후 데리러 오심)">
        <button class="btn sm" style="width:100%" onclick="addGuardian('${c.id}')">보호자 메모 추가</button></div>` : ''}</details>
    <details class="card acc" data-sec="sib" ${S.openSec.has('sib') ? 'open' : ''} ontoggle="this.open ? S.openSec.add('sib') : S.openSec.delete('sib')"><summary>👫 형제 <span class="sub">${sibs.length}명</span></summary>
      ${sibs.length ? sibs.map(x => `<div class="list-item" onclick="openChild('${x.id}')"><div class="grow"><span class="name">${esc(x.name)}</span>${GENDER_TAG(x.gender)}<span class="tag">${esc(className(x.class_id))}</span></div><span class="sub">›</span></div>`).join('') : '<div class="empty">연결된 형제가 없어요</div>'}
      ${ed ? `<div class="row" style="margin-top:8px"><select id="sib-pick" class="grow"><option value="">형제 고르기 (모든 반)</option>${S.children.filter(x => x.id !== c.id && !(c.family_id && x.family_id === c.family_id)).map(x => `<option value="${x.id}">${esc(x.name)} · ${esc(className(x.class_id))}</option>`).join('')}</select><button class="btn sm" onclick="linkSib('${c.id}')">연결</button></div>
        ${c.family_id ? `<button class="btn warn sm" style="margin-top:8px" onclick="unlinkSib('${c.id}')">이 아이를 형제 연결에서 빼기</button>` : ''}` : ''}</details>
    <details class="card acc" data-sec="att" ${S.openSec.has('att') ? 'open' : ''} ontoggle="this.open ? S.openSec.add('att') : S.openSec.delete('att')"><summary>📅 출석 기록 <span class="sub">최근 ${att.length}주</span></summary>${att.length ? att.map(a => `<div class="list-item"><div class="grow">${fmtDate(a.sunday)}</div><span class="status ${a.present ? 'present' : 'absent'}" style="min-width:52px;padding:4px 0;text-align:center;font-size:12px">${a.present ? '출석' : '결석'}</span></div>`).join('') : '<div class="empty">없음</div>'}</details>
    ${ed ? `<div class="card row between"><div><h3 style="margin:0">이름·반 관리</h3><div class="sub">이름, 반, 성별을 바꾸거나 명단에서 빼요</div></div><button class="btn ghost sm" style="flex:none" onclick="openChildForm('${c.id}')">정보 수정</button></div>` : '<div class="sub">보기 전용이에요 (담당 반 아이만 수정할 수 있어요)</div>'}`);
}

// 생일·특이사항은 팝업 없이 그 자리에서 고쳐요 (이름·반·성별은 맨 아래 '정보 수정')
async function saveChildFields(id, fields) {
  await q(sb.from('children').update(fields).eq('id', id), '저장했어요');
  await loadCore(); render(); openChild(id);
}
function editChildBirth(id) {
  const box = document.getElementById('bd-panel'); if (!box) return;
  if (box.innerHTML) { box.innerHTML = ''; return; }
  const c = childById(id);
  box.innerHTML = `<div class="card"><div class="sub" style="margin-bottom:6px">생일 (연도는 받지 않아요)</div><div class="grid2">
    <select id="bd-m"><option value="">월</option>${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}" ${c.birth_month === i + 1 ? 'selected' : ''}>${i + 1}월</option>`).join('')}</select>
    <select id="bd-d"><option value="">일</option>${Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}" ${c.birth_day === i + 1 ? 'selected' : ''}>${i + 1}일</option>`).join('')}</select></div>
    <label class="row" style="gap:6px;margin-top:8px"><input type="checkbox" id="bd-lunar" ${c.birth_lunar ? 'checked' : ''} style="width:20px;height:20px">음력 생일 <span class="sub">(양력으로 바꿔 보여줘요)</span></label>
    <div class="sub" id="bd-preview" style="color:var(--accent);font-weight:600;min-height:18px"></div>
    <div class="grid2" style="margin-top:8px"><button class="btn ghost sm" id="bd-no">취소</button><button class="btn sm" id="bd-ok">저장</button></div></div>`;
  const bdLunar = document.getElementById('bd-lunar'), bdPrev = document.getElementById('bd-preview');
  const bdPreview = () => {
    const m = +val('bd-m') || 0, d = +val('bd-d') || 0;
    if (bdPrev) bdPrev.textContent = bdLunar?.checked ? (LunarK.lunarPreview(m, d) || (m && !d ? '일까지 고르면 양력 날짜를 보여줘요' : '')) : '';
  };
  ['bd-m', 'bd-d'].forEach(id => { const el = document.getElementById(id); if (el) el.onchange = bdPreview; });
  if (bdLunar) bdLunar.onchange = bdPreview;
  bdPreview();
  document.getElementById('bd-no').onclick = () => { box.innerHTML = ''; };
  document.getElementById('bd-ok').onclick = () => {
    const bm = val('bd-m') ? +val('bd-m') : null, bd = bm && val('bd-d') ? +val('bd-d') : null;
    const lunar = !!bdLunar?.checked;
    if (lunar && bm && !bd) return toast('음력 생일은 일까지 골라 주세요');
    if (lunar && bd > 30) return toast('음력은 29일 또는 30일까지예요');
    if (!lunar && bd && bd > new Date(2024, bm, 0).getDate()) return toast(`${bm}월에는 ${bd}일이 없어요`);
    saveChildFields(id, S.hasBirthLunar ? { birth_month: bm, birth_day: bd, birth_lunar: lunar } : { birth_month: bm, birth_day: bd });
  };
}
function editChildNote(id) {
  const body = document.getElementById('note-body'); if (!body || document.getElementById('note-in')) return;
  const c = childById(id);
  body.innerHTML = `<textarea id="note-in" placeholder="성향, 분리불안, 좋아하는 것 등" style="min-height:90px">${esc(c.note)}</textarea>
    <div class="grid2" style="margin-top:8px"><button class="btn ghost sm" id="note-no">취소</button><button class="btn sm" id="note-ok">저장</button></div>`;
  document.getElementById('note-in').focus();
  document.getElementById('note-no').onclick = () => openChild(id);
  document.getElementById('note-ok').onclick = () => saveChildFields(id, { note: val('note-in') || null });
}

function addLine(table, childId, ph) {
  const lock = table === 'prayer_requests' ? `<label class="sub" style="display:flex;align-items:center;gap:6px;margin-top:6px"><input type="checkbox" id="add-restricted" style="width:16px;height:16px"> 담임·보조만 보기 (다른 선생님께는 안 보여요)</label>` : '';
  return `<div class="row" style="margin-top:8px"><input id="add-${table}" placeholder="${ph}" class="grow"><button class="btn sm" onclick="addRow('${table}','${childId}')">추가</button></div>${lock}`;
}
async function addRow(table, childId) {
  const content = val('add-' + table); if (!content) return;
  const row = { child_id: childId, content, created_by: S.me.id };
  if (table === 'prayer_requests' && document.getElementById('add-restricted')?.checked) row.restricted = true;
  await q(sb.from(table).insert(row), '추가했어요');
  if (table === 'safety_notes') await loadCore();
  openChild(childId);
}
async function linkSib(childId) {
  const other = val('sib-pick'); if (!other) return toast('연결할 형제를 골라주세요');
  await q(sb.rpc('link_siblings', { a: childId, b: other }), `${childById(other)?.name}와(과) 형제로 연결했어요`);
  await loadCore(); openChild(childId);
}
async function unlinkSib(childId) {
  if (!await askDelete('형제 연결에서 뺄까요?', `${childById(childId)?.name}만 연결에서 빠지고, 다른 형제끼리의 연결은 그대로 남아요.`, '연결 해제')) return;
  await q(sb.rpc('unlink_sibling', { a: childId }), '형제 연결을 해제했어요');
  await loadCore(); openChild(childId);
}
const PHONE_RE = /0\d{1,2}[-. ]?\d{3,4}[-. ]?\d{4}/;
async function addGuardian(childId) {
  const row = { child_id: childId, relation: val('gd-rel'), name: val('gd-name') || null, title: val('gd-title') || null, memo: val('gd-memo') || null, created_by: S.me.id };
  if (PHONE_RE.test([row.name, row.title, row.memo].join(' '))) return toast('연락처(전화번호)는 저장하지 않아요');
  if (!row.name && !row.title && !row.memo) return toast('이름, 직분, 메모 중 하나는 적어주세요');
  await q(sb.from('guardians').insert(row), '보호자 메모를 추가했어요');
  openChild(childId);
}
async function delGuardian(id, childId) {
  if (!await askDelete('이 보호자 메모를 삭제할까요?')) return;
  await q(sb.from('guardians').delete().eq('id', id), '삭제했어요');
  openChild(childId);
}
const ROW_LABEL = { safety_notes: '안전 메모', prayer_requests: '기도제목', observations: '관찰 기록' };
async function delRow(table, id, childId, reload) {
  if (!await askDelete(`이 ${ROW_LABEL[table]}를 삭제할까요?`)) return;
  await q(sb.from(table).delete().eq('id', id), '삭제했어요');
  if (reload) await loadCore();
  openChild(childId);
}
async function editRow(table, id, childId, reload) {
  const { data: row } = await sb.from(table).select('*').eq('id', id).maybeSingle();
  if (!row) return toast('이미 지워진 기록이에요');
  const isP = table === 'prayer_requests', SC = ['모든 선생님', '담임·보조만'];
  const v = await askForm(`${ROW_LABEL[table]} 수정`, [{ id: 'content', value: row.content, type: 'textarea', rows: 70 }].concat(isP ? [{ id: 'scope', label: '보여줄 범위', type: 'select', options: SC, value: row.restricted ? SC[1] : SC[0] }] : []));
  if (!v) return;
  if (!v.content) return toast('내용을 적어주세요');
  const upd = {}; if (v.content !== row.content) upd.content = v.content;
  if (isP && (v.scope === SC[1]) !== !!row.restricted) upd.restricted = v.scope === SC[1];
  if (!Object.keys(upd).length) return;
  await q(sb.from(table).update(upd).eq('id', id), '고쳤어요');
  if (reload) await loadCore();
  openChild(childId);
}
async function editGuardian(id, childId) {
  const { data: g } = await sb.from('guardians').select('*').eq('id', id).maybeSingle();
  if (!g) return toast('이미 지워진 메모예요');
  const v = await askForm('보호자 메모 수정', [
    { id: 'relation', label: '관계', type: 'select', value: g.relation, options: ['어머니', '아버지', '할머니', '할아버지', '기타'] },
    { id: 'title', label: '직분', value: g.title, placeholder: '예: 집사' },
    { id: 'name', label: '이름', value: g.name },
    { id: 'memo', label: '메모', value: g.memo, type: 'textarea', rows: 60 }]);
  if (!v) return;
  if (PHONE_RE.test([v.name, v.title, v.memo].join(' '))) return toast('연락처(전화번호)는 저장하지 않아요');
  if (!v.name && !v.title && !v.memo) return toast('이름, 직분, 메모 중 하나는 적어주세요');
  await q(sb.from('guardians').update({ relation: v.relation, title: v.title || null, name: v.name || null, memo: v.memo || null }).eq('id', id), '고쳤어요');
  openChild(childId);
}
async function toggleAnswered(id, answered, childId) { await q(sb.from('prayer_requests').update({ answered }).eq('id', id), answered ? '응답됨 🙌' : null); openChild(childId); }

// 출석 날짜 바로 가기: 달을 고르면 그 달 주일이 나열돼요 (미래 주일은 제외)
function openAttDate(ym) {
  const last = lastSunday(), lastYm = last.slice(0, 7), first = '2026-01';
  ym = ym || S.attDate.slice(0, 7);
  const [y, m] = ym.split('-').map(Number), mv = k => ymd(new Date(y, m - 1 + k, 1)).slice(0, 7);
  const suns = []; for (let d = new Date(y, m - 1, 1); d.getMonth() === m - 1; d.setDate(d.getDate() + 1)) if (d.getDay() === 0 && ymd(d) <= last) suns.push(ymd(d));
  modal('출석 날짜 고르기', `<div class="row between" style="margin-bottom:10px"><button class="btn ghost sm" ${ym <= first ? 'disabled' : ''} onclick="openAttDate('${mv(-1)}')">◀</button><b style="font-size:17px">${y}년 ${m}월</b><button class="btn ghost sm" ${ym >= lastYm ? 'disabled' : ''} onclick="openAttDate('${mv(1)}')">▶</button></div>
    <div class="chips pick" style="flex-wrap:wrap">${suns.length ? suns.map(d => `<button class="chip ${d === S.attDate ? 'on' : ''}" style="min-width:calc(33% - 6px);text-align:center" onclick="goAttDate('${d}')">${parse(d).getDate()}일${d === last ? ' (이번 주)' : ''}</button>`).join('') : '<div class="sub">이 달에는 아직 주일이 없어요</div>'}</div>
    <button class="btn ghost" style="width:100%;margin-top:10px" onclick="goAttDate('${last}')">이번 주로</button>`);
}
function goAttDate(d) { S.attDate = d; closeModal(true); viewAtt(); window.scrollTo(0, 0); }

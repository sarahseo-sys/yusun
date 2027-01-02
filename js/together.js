// ---------- 교사 탭 (교사 공간) ----------
// 바로가기 · 알림 받기 · 이달 섬김표 · 교사 기도제목 · 교사 명단
let tpShowAll = false;
async function viewTogether() {
  view().innerHTML = topbar('교사 공간') + '<div class="empty">불러오는 중…</div>';
  const t = ymd(new Date()), mStart = t.slice(0, 7) + '-01';
  const mEnd = ymd(new Date(+t.slice(0, 4), +t.slice(5, 7), 0));
  const [su, tp] = await Promise.all([
    sb.from('sundays').select('*').gte('sunday', mStart).lte('sunday', mEnd),
    sb.from('teacher_prayers').select('*').order('created_at', { ascending: false }).limit(100),
  ]);
  if (S.tab !== 'together') return;
  const approved = S.teachers.filter(x => x.approved);
  const order = { admin: 0, preacher: 1, teacher: 2 };
  const list = [...approved].sort((a, b) => order[a.role] - order[b.role] || a.name.localeCompare(b.name, 'ko'));
  // 이달의 주일 목록
  const suns = []; for (let d = parse(mStart); ymd(d) <= mEnd; d.setDate(d.getDate() + 1)) if (d.getDay() === 0) suns.push(ymd(d));
  const plan = d => (su.data || []).find(x => x.sunday === d);
  const who = id => id ? (id === S.me.id ? `<b class="me-duty">${esc(teacherName(id))} T</b>` : esc(teacherName(id)) + ' T') : '<span class="sub">미정</span>';
  const canPlan = true; // 승인된 모든 선생님이 수정
  const prays = (tp.data || []).filter(p => S.teachers.some(x => x.id === p.teacher_id));
  const open = prays.filter(p => !p.answered), done = prays.filter(p => p.answered);
  const prayRow = p => {
    const mine = p.teacher_id === S.me.id, can = mine || isAdmin();
    return `<div class="list-item"><input type="checkbox" ${p.answered ? 'checked' : ''} ${mine ? '' : 'disabled'} style="width:20px;height:20px;accent-color:var(--accent);flex:none" onchange="tpToggle('${p.id}', this.checked)">
      <div class="grow"><span class="${p.answered ? 'muted-line' : ''}">${esc(p.content)}</span><div class="sub">${esc(teacherName(p.teacher_id))} T · ${fmtTime(p.created_at)}${p.answered ? ' · 응답됨' : ''}</div></div>
      ${can ? `${moreBtn(`tpEdit('${p.id}')`, `tpDel('${p.id}')`)}` : ''}</div>`;
  };
  S.tprays = prays;
  view().innerHTML = topbar('교사 공간') + `
    <div class="shortcuts">
      <button class="btn ghost" onclick="openAttStats()"><span>📅 출석 현황</span><span class="sub">반별·아이별 출석률</span></button>
      <button class="btn ghost" onclick="openNotice()"><span>📢 공지 쓰기</span><span class="sub">팝업 공지·나눔 올리기</span></button>
      ${claimsShortcut()}
    </div>
    <div class="card"><h3>🗓️ ${+t.slice(5, 7)}월 섬김표</h3>
      ${suns.map(d => { const s = plan(d); const mineRow = dutyMine(s); return `<div class="list-item${mineRow ? ' mine-row' : ''}" ${canPlan ? `onclick="openSermon('${d}', viewTogether)" style="cursor:pointer"` : ''}><div class="grow"><span class="name">${fmtDate(d)}</span>${d < t ? ' <span class="sub">지남</span>' : ''}
        <div class="sub">기도 ${who(s?.prayer_by)} · 특송·헌금 ${classWho(s?.offering_class || s?.special_class)}</div>${s?.activity || s?.activity_by ? `<div class="sub">활동 ${s.activity ? esc(s.activity) : '미정'}${s.activity_by ? ' · ' + who(s.activity_by) : ''}</div>` : ''}</div>${canPlan ? '<span class="sub">›</span>' : ''}</div>`; }).join('')}
      </div>
    <details class="card acc" data-sec="tp" ${S.openSec.has('tp') ? 'open' : ''} ontoggle="this.open ? S.openSec.add('tp') : S.openSec.delete('tp')"><summary>🙏 교사 기도제목 <span class="sub">${open.length ? `기다리는 기도 ${open.length}개` : '서로 기도해요'}</span></summary>
      ${open.length ? open.map(prayRow).join('') : '<div class="empty">아직 올라온 기도제목이 없어요</div>'}
      ${done.length ? `<button class="link-btn" onclick="tpShowAll=!tpShowAll;viewTogether()">${tpShowAll ? '응답된 기도제목 접기' : `응답된 기도제목 ${done.length}개 보기`}</button>${tpShowAll ? done.map(prayRow).join('') : ''}` : ''}
      <div class="row" style="margin-top:8px"><input id="tp-new" class="grow" placeholder="내 기도제목 나누기" maxlength="300"><button class="btn sm" onclick="tpAdd()">올리기</button></div></details>
    <button class="card pray-link" onclick="openPrayers()"><span class="grow"><span class="name">🙏 반별 기도제목</span><span class="sub" style="display:block;margin-top:2px">모아보기·카톡 복사</span></span><span class="pray-chev" aria-hidden="true">›</span></button>
    <details class="card acc" data-sec="tl" ${S.openSec.has('tl') ? 'open' : ''} ontoggle="this.open ? S.openSec.add('tl') : S.openSec.delete('tl')"><summary>👩‍🏫 선생님 <span class="sub">${approved.length}명</span></summary>${list.map(x => {
      const cls = S.tclasses.filter(y => y.teacher_id === x.id).map(y => `${className(y.class_id)} ${y.position}`).join(', ');
      return `<div class="list-item"><div class="me-btn" style="display:flex;align-items:center;justify-content:center;flex:none">${esc(avatarText(x.name))}</div><div class="grow"><span class="name">${esc(x.name)}</span>${titleTag(x)}${x.role !== 'teacher' ? `<span class="tag">${ROLE_LABEL[x.role]}</span>` : ''}
        ${[cls ? esc(cls) : '', x.duties.length ? esc(x.duties.join(', ')) : '', x.birth_month ? `🎂 ${esc(LunarK.birthdayShortNext(x, ymd(new Date())))}` : ''].filter(Boolean).length ? `<div class="sub">${[cls ? esc(cls) : '', x.duties.length ? esc(x.duties.join(', ')) : '', x.birth_month ? `🎂 ${esc(LunarK.birthdayShortNext(x, ymd(new Date())))}` : ''].filter(Boolean).join(' · ')}</div>` : ''}</div></div>`;
    }).join('')}
      <div class="sub" style="margin-top:6px">역할·반·사역은 관리자가 정하고, 생일은 각자 마이페이지에서 넣어요.</div></details>
    <div id="push-slot"></div>`;
}
async function tpAdd() {
  const content = val('tp-new'); if (!content) return toast('기도제목을 적어주세요');
  await q(sb.from('teacher_prayers').insert({ teacher_id: S.me.id, content }), '기도제목을 나눴어요');
  viewTogether();
}
async function tpToggle(id, answered) { await q(sb.from('teacher_prayers').update({ answered }).eq('id', id), answered ? '응답됨 🙌' : null); viewTogether(); }
async function tpEdit(id) {
  const p = S.tprays.find(x => x.id === id); if (!p) return;
  const v = await askForm('기도제목 수정', [{ id: 'content', value: p.content, type: 'textarea', rows: 70 }]);
  if (!v || !v.content || v.content === p.content) return;
  await q(sb.from('teacher_prayers').update({ content: v.content }).eq('id', id), '고쳤어요'); viewTogether();
}
async function tpDel(id) {
  if (!await askDelete('이 기도제목을 삭제할까요?')) return;
  await q(sb.from('teacher_prayers').delete().eq('id', id), '삭제했어요'); viewTogether();
}
// ---------- 일정 탭 (캘린더: 설교·일정·생일) ----------
async function viewCal() {
  view().innerHTML = topbar('일정') + '<div class="empty">불러오는 중…</div>';
  S.calMonth = S.calMonth || ymd(new Date()).slice(0, 7);
  const [cy, cm] = S.calMonth.split('-').map(Number);
  const mStart = `${S.calMonth}-01`, mEnd = ymd(new Date(cy, cm, 0));
  const [ev, su] = await Promise.all([
    sb.from('events').select('*').lte('day', mEnd).gte('day', addDays(mStart, -62)).order('day'),
    sb.from('sundays').select('*').gte('sunday', mStart).lte('sunday', mEnd),
  ]);
  S.events = (ev.data || []).filter(e => (e.end_day || e.day) >= mStart);
  S.sundays = su.data || [];
  const { data: t } = await sb.from('tasks').select('*').order('done').order('due', { nullsFirst: false }).limit(60);
  S.tasks = fresh(t || []);
  const today = ymd(new Date());
  const { data: up } = await sb.from('events').select('*').or(`day.gte.${today},end_day.gte.${today}`).order('day').limit(10);
  S.upcoming = up || [];
  view().innerHTML = topbar('일정') + calendarCard() + upcomingCard() + taskCard() + curriculumCard();
}
// 2027년 커리큘럼(주일별 설교·핵심구절·활동·담당)을 엑셀로 받기. 앱에 있는 현재 내용 그대로라서 선생님이 고친 것도 반영돼요
function curriculumCard() {
  return `<div class="card"><h3>📚 2027 커리큘럼</h3><div class="sub" style="margin:4px 0 10px">1년치 설교·핵심구절·예배 후 활동·담당을 엑셀 한 장으로 받아요. 지금 앱에 있는 내용 그대로예요.</div>
    <button class="btn ghost" style="width:100%" id="cur-xlsx" onclick="downloadCurriculum(this)">2027 커리큘럼 엑셀로 받기</button></div>`;
}
async function downloadCurriculum(btn) {
  btn.disabled = true; const old = btn.textContent; btn.textContent = '만드는 중…';
  try {
    if (!window.XLSX) { await new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'; sc.onload = ok; sc.onerror = no; document.head.appendChild(sc); }); }
    const { data, error } = await sb.from('sundays').select('*').gte('sunday', '2027-01-01').lte('sunday', '2027-12-31').order('sunday');
    if (error) throw error;
    const rows = (data || []).map(s => {
      const m = /^(\d+)과\s*(.*)$/.exec(s.title || ''), v = VERSES[s.sunday];
      return { 날짜: s.sunday, 과: m ? m[1] + '과' : '', 제목: m ? m[2] : (s.title || ''), 본문: s.scripture || '', 핵심구절: v ? v[0] : (s.memory_verse || ''), 핵심구절_말씀: v ? v[1] : '',
        활동: s.activity || '', 준비물: s.supplies || '', 진행방법: s.guide_how || '', 시간_분: s.guide_minutes || '', 연령별팁: s.guide_tips || '', 주의사항: s.guide_caution || '',
        기도: s.prayer_by ? teacherName(s.prayer_by) + ' T' : '', 특송헌금: (s.offering_class || s.special_class) ? className(s.offering_class || s.special_class) : '', 활동담당: s.activity_by ? teacherName(s.activity_by) + ' T' : '',
        활동상태: !s.activity ? '' : s.guide_idea ? '아이디어(미확정)' : '확정' };
    });
    if (!rows.length) { toast('2027년 주일 정보가 아직 없어요'); return; }
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [12, 6, 30, 16, 14, 50, 26, 40, 60, 8, 40, 30, 10, 10, 10, 16].map(w => ({ wch: w }));
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, '2027 커리큘럼');
    XLSX.writeFile(wb, '2027_유치부_커리큘럼.xlsx'); toast('엑셀을 받았어요');
  } catch (e) { toast('엑셀을 만들지 못했어요. 잠시 후 다시 시도해 주세요'); }
  finally { btn.disabled = false; btn.textContent = old; }
}
// 다가오는 일정 3개: 달력을 넘기지 않아도 바로 보여요. 누르면 그날로 달력이 이동해요
function upcomingCard() {
  const today = ymd(new Date()), ms = S.calMonth + '-01', me = S.calMonth + '-31';
  // 지금 보는 달 목록에 이미 나온 일정은 빼요 (같은 일정이 두 번 보이지 않게)
  const list = (S.upcoming || []).filter(e => !(e.day <= me && (e.end_day || e.day) >= ms)).slice(0, 3);
  if (!list.length) return '';
  return `<div class="card"><h3>📌 다가오는 일정</h3>${list.length ? list.map(e => { const d = e.day < today ? today : e.day;
    return `<div class="list-item" style="cursor:pointer" onclick="S.calDay='${d}';S.calMonth='${d.slice(0, 7)}';viewCal();window.scrollTo(0,0)"><div class="grow"><span class="name">${esc(e.title)}</span><div class="sub">${fmtDate(e.day)}${e.end_day && e.end_day !== e.day ? ' ~ ' + fmtDate(e.end_day) : ''}</div></div><span class="sub">›</span></div>`; }).join('') : '<div class="empty">다가오는 일정이 없어요</div>'}</div>`;
}
// 준비할 일 전체 목록 (홈에는 이번 주 것만 보임)
function taskCard() {
  const todo = S.tasks.filter(x => !x.done), done = S.tasks.filter(x => x.done).sort((a, b) => (b.done_at || '').localeCompare(a.done_at || ''));
  return `<div class="card"><div class="row between"><h3>🧺 준비할 일 전체</h3><button class="btn sm" onclick="openTask()">+ 추가</button></div>
    ${todo.length ? todo.map(x => taskRow(x, viewCal)).join('') : '<div class="empty">할 일이 없어요</div>'}
    ${done.length ? `<div class="sub" style="margin:12px 0 0;font-weight:600">✔ 완료 (1주일 뒤 자동 삭제)</div>${done.map(x => taskRow(x, viewCal)).join('')}` : ''}</div>`;
}
function dayItems(d) {
  const [, m, dd] = d.split('-').map(Number), yr = +d.slice(0, 4);
  const out = [];
  const su = S.sundays.find(x => x.sunday === d);
  if (su && su.title) out.push({ kind: 'sm', label: su.title });
  S.events.filter(e => e.day <= d && (e.end_day || e.day) >= d).forEach(e => out.push({ kind: 'ev', e, label: e.title }));
  if (!chantOverride(yr, m, S.events) && d === lastSundayOf(yr, m)) out.push({ kind: 'ch', label: '챈트발표' }); // 매월 마지막 주일
  const bdOn = p => { const s = LunarK.birthSolar(p, yr); return !!s && s.m === m && s.d === dd; };
  S.teachers.filter(t => t.approved && bdOn(t)).forEach(t => out.push({ kind: 'tb', label: `${t.name} T 생일` }));
  S.children.filter(bdOn).forEach(c => out.push({ kind: 'kb', label: `${c.name}(${className(c.class_id)}) 생일` }));
  return out;
}
// 달력 아래: 그달의 설교 아닌 일정(일정·생일)을 날짜를 고르지 않아도 날짜순으로 모두 보여줘요. 누르면 그날이 선택돼요
function monthListCard(y, m) {
  const ym = `${y}-${String(m).padStart(2, '0')}`, mStart = `${ym}-01`, mEnd = ymd(new Date(y, m, 0));
  const md = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`, wk = d => '일월화수목금토'[parse(d).getDay()];
  const items = [];
  S.events.forEach(e => { const end = e.end_day || e.day; if (end < mStart || e.day > mEnd) return; const go = e.day < mStart ? mStart : e.day;
    items.push({ go, k: 0, date: end !== e.day ? `${md(e.day)}~${md(end)}` : `${md(e.day)} (${wk(e.day)})`, icon: '📌', label: e.title, sub: e.memo }); });
  // 생일은 아이마다 흩어 놓지 않고, 그달 '생일파티'(첫 주일 예배 중) 한 줄로 묶어요. 날짜를 안 적은 아이도 같이 들어가요 (음력은 그 해 양력 달로)
  const bdIn = p => { const s = LunarK.birthSolar(p, y); return !!s && s.m === m; };
  const bt = S.teachers.filter(t => t.approved && bdIn(t)), bk = S.children.filter(bdIn);
  if (bt.length || bk.length) { const fs = firstSunday(y, m);
    items.push({ go: fs, k: 1, date: `${md(fs)} (일)`, icon: '🎂', label: `${m}월 생일파티 · ${bt.length + bk.length}명`, sub: [...bt.map(t => `🎉 ${t.name} T`), ...bk.map(c => `${c.name}(${className(c.class_id)})`)].join(', ') }); }
  if (!chantOverride(y, m, S.events)) { const cd = lastSundayOf(y, m); items.push({ go: cd, k: 2, date: `${md(cd)} (일)`, icon: '🎤', label: '챈트발표', sub: '매월 마지막 주일' }); }
  items.sort((a, b) => a.go.localeCompare(b.go) || a.k - b.k);
  return `<div class="card" id="month-list"><h3>📋 ${m}월 일정</h3>${items.length ? items.map(it => `<div class="list-item ml-row" onclick="S.calDay='${it.go}';viewCal()"><span class="ml-date">${it.date}</span><div class="grow">${it.icon} ${esc(it.label)}${it.sub ? `<div class="sub">${esc(it.sub)}</div>` : ''}</div></div>`).join('') : '<div class="empty">이 달은 등록된 일정이 없어요</div>'}</div>`;
}
// 달력에서 주일을 고르면 평소엔 한 줄(제목)만 보이고, 누르면 주일 카드가 펼쳐져요. 홈에서 카드 제목을 눌러 오면 펼쳐진 채로 열려요
function calSundayBlock(day) {
  const s = S.sundays.find(x => x.sunday === day), open = S.calSunOpen === day;
  return `<button class="card cal-sun-line" onclick="toggleCalSunday('${day}')"><span>📖 <b>${fmtDate(day)} 주일</b> · ${s && s.title ? esc(s.title) : '<span class="sub">설교 미입력</span>'}</span><span class="sub">${open ? '▴' : '▾'}</span></button>`
    + (open ? sundayCard(day, s, '주일', true, viewCal) : '');
}
function toggleCalSunday(day) { S.calSunOpen = S.calSunOpen === day ? null : day; viewCal(); }
function calendarCard() {
  const [y, m] = S.calMonth.split('-').map(Number);
  const first = new Date(y, m - 1, 1).getDay(), last = new Date(y, m, 0).getDate();
  const today = ymd(new Date());
  if (!S.calDay || S.calDay.slice(0, 7) !== S.calMonth) S.calDay = today.slice(0, 7) === S.calMonth ? today : `${S.calMonth}-01`;
  const cells = [];
  for (let i = 0; i < first; i++) cells.push('<div></div>');
  for (let d = 1; d <= last; d++) {
    const ds = `${S.calMonth}-${String(d).padStart(2, '0')}`, items = dayItems(ds), dow = (first + d - 1) % 7;
    cells.push(`<button class="cd${ds === today ? ' today' : ''}${ds === S.calDay ? ' sel' : ''}" onclick="S.calDay='${ds}';document.getElementById('cal').outerHTML=calendarCard()">
      <span class="n" style="${dow === 0 ? 'color:var(--warn)' : ''}">${d}</span>
      ${items.length ? `<span class="dots" title="${esc(items.map(it => it.label).join(', '))}">${items.slice(0, 3).map(it => `<i class="dt k-${it.kind}"></i>`).join('')}${items.length > 3 ? '<i class="dt-more">+</i>' : ''}</span>` : ''}</button>`);
  }
  const sel = dayItems(S.calDay);
  const mv = k => { const dt = new Date(y, m - 1 + k, 1); return ymd(dt).slice(0, 7); };
  const isSun = parse(S.calDay).getDay() === 0;
  return `<div id="cal"><div class="card"><div class="row between"><button class="btn ghost sm" onclick="S.calMonth='${mv(-1)}';viewCal()">◀</button>
      <button class="cal-title" onclick="openMonthPicker()">🗓️ ${y}년 ${m}월 ▾</button><button class="btn ghost sm" onclick="S.calMonth='${mv(1)}';viewCal()">▶</button></div>
    <div class="cal" style="margin-top:8px">${['일', '월', '화', '수', '목', '금', '토'].map((w, i) => `<div class="wd" style="${i === 0 ? 'color:var(--warn)' : ''}">${w}</div>`).join('')}${cells.join('')}</div>
    <div class="row between" style="margin-top:10px"><span class="name">${fmtDate(S.calDay)}</span><button class="btn sm" onclick="openEvent('${S.calDay}')">+ 일정</button></div>
    ${sel.filter(it => it.kind !== 'sm').length ? sel.filter(it => it.kind !== 'sm').map(it => `<div class="list-item"><div class="grow">${it.kind === 'ev' ? '📌' : it.kind === 'ch' ? '🎤' : '🎂'} ${esc(it.label)}${it.kind === 'ev' ? `<div class="sub">${it.e.end_day && it.e.end_day !== it.e.day ? `${fmtDate(it.e.day)}~${fmtDate(it.e.end_day)} · ` : ''}${esc(teacherName(it.e.created_by))}${it.e.memo ? ' · ' + esc(it.e.memo) : ''}</div>` : ''}</div>
      ${it.kind === 'ev' && (it.e.created_by === S.me.id || isAdmin()) ? `${moreBtn(`openEvent('${it.e.day}','${it.e.id}')`, `delEvent('${it.e.id}')`)}` : ''}</div>`).join('') : ''}
    ${sel.length ? '' : '<div class="empty">이날은 일정이 없어요</div>'}
    <div class="cal-legend"><span><i class="dt k-sm"></i>설교</span><span><i class="dt k-ev"></i>일정</span><span><i class="dt k-kb"></i>생일</span><span><i class="dt k-ch"></i>챈트</span></div></div>
    ${isSun ? calSundayBlock(S.calDay) : ''}
    ${monthListCard(y, m)}</div>`;
}
function openEvent(day, id) {
  const ev = id ? S.events.find(x => x.id === id) : null;
  modal(ev ? '일정 수정' : '일정 추가', `<div class="stack"><input id="ev-title" placeholder="예: 가족초청주일, 야외예배" maxlength="80" value="${esc(ev?.title)}">
    <div class="grid2"><label class="sub">시작일<input id="ev-day" type="date" value="${ev ? ev.day : day}"></label><label class="sub">끝나는 날 (선택)<input id="ev-end" type="date" value="${ev?.end_day || ''}"></label></div>
    <input id="ev-memo" placeholder="메모 (선택: 장소, 준비물 등)" value="${esc(ev?.memo)}">
    <button class="btn" style="width:100%" id="ev-save">${ev ? '저장' : '추가'}</button></div>`);
  document.getElementById('ev-save').onclick = async () => {
    const title = val('ev-title'), d = val('ev-day'), e = val('ev-end') || null;
    if (!title) return toast('일정 이름을 적어주세요');
    if (!d) return toast('날짜를 골라주세요');
    if (e && e < d) return toast('끝나는 날이 시작일보다 빨라요');
    const row = { day: d, end_day: e && e !== d ? e : null, title, memo: val('ev-memo') || null };
    if (ev) await q(sb.from('events').update(row).eq('id', ev.id), '일정을 고쳤어요');
    else await q(sb.from('events').insert({ ...row, created_by: S.me.id }), '일정을 추가했어요');
    S.calMonth = d.slice(0, 7); S.calDay = d; closeModal(true); viewCal();
  };
}
async function delEvent(id) {
  const e = S.events.find(x => x.id === id);
  if (!await askDelete('이 일정을 삭제할까요?', e ? `${fmtDate(e.day)} · ${e.title}` : '')) return;
  await q(sb.from('events').delete().eq('id', id), '삭제했어요'); viewCal();
}

// 준비할 일 추가·수정 (id가 있으면 수정 창)
async function openTask(after = viewCal, id = null) {
  const t = id ? (await sb.from('tasks').select('*').eq('id', id).maybeSingle()).data : null;
  if (id && !t) return toast('이미 지워진 할 일이에요');
  const cur = t ? (t.assignee ? 't:' + t.assignee : t.duty ? 'd:' + t.duty : '') : '';
  const canDel = t && (t.created_by === S.me.id || t.assignee === S.me.id || isAdmin());
  modal(t ? '준비할 일 수정' : '준비할 일 추가', `<div class="stack"><input id="tk-title" placeholder="예: 성탄 장식 교체, 간식 30인분" value="${esc(t?.title)}">
    <div class="grid2"><label class="sub">시작 (여러 주 준비일 때)<input id="tk-start" type="date" value="${t?.start || ''}"></label><label class="sub">마감<input id="tk-due" type="date" value="${t ? (t.due || '') : nextSunday()}"></label></div>
    <div class="sub">시작일을 넣으면 그날부터 마감까지 홈 '이번 주 준비'에 D-day와 함께 계속 보여요.</div>
    <select id="tk-who"><option value="">담당: 전체</option><optgroup label="파트">${DUTIES.map(d => `<option value="d:${d}" ${cur === 'd:' + d ? 'selected' : ''}>${d}</option>`).join('')}</optgroup>
      <optgroup label="선생님">${S.teachers.filter(x => x.approved).map(x => `<option value="t:${x.id}" ${cur === 't:' + x.id ? 'selected' : ''}>${esc(x.name)} T</option>`).join('')}</optgroup></select>
    <button class="btn" style="width:100%" id="tk-save">${t ? '저장' : '추가'}</button>
    ${canDel ? `<button class="btn warn" style="width:100%" id="tk-del">삭제</button>` : ''}
    ${t && !canDel ? '<div class="sub">삭제는 만든 선생님·담당 선생님·관리자만 할 수 있어요.</div>' : ''}</div>`);
  document.getElementById('tk-save').onclick = async () => {
    if (!val('tk-title')) return toast('할 일을 적어주세요');
    const who = val('tk-who');
    if (val('tk-start') && val('tk-due') && val('tk-start') > val('tk-due')) return toast('시작일이 마감보다 늦어요');
    const row = { title: val('tk-title'), start: val('tk-start') || null, due: val('tk-due') || null, duty: who.startsWith('d:') ? who.slice(2) : null, assignee: who.startsWith('t:') ? who.slice(2) : null };
    if (t) await q(sb.from('tasks').update(row).eq('id', t.id), '수정했어요');
    else await q(sb.from('tasks').insert({ ...row, created_by: S.me.id }), '추가했어요');
    closeModal(true); after();
  };
  if (canDel) document.getElementById('tk-del').onclick = async () => {
    if (!await askDelete('이 할 일을 삭제할까요?', t.title)) return;
    await q(sb.from('tasks').delete().eq('id', t.id), '삭제했어요');
    closeModal(true); after();
  };
}

// 달력 제목을 누르면 연·월을 골라 바로 이동
function openMonthPicker(yr) {
  const [cy, cm] = S.calMonth.split('-').map(Number);
  const y = yr || cy, t = ymd(new Date()).slice(0, 7);
  modal('이동할 달 고르기', `<div class="row between" style="margin-bottom:10px"><button class="btn ghost sm" onclick="openMonthPicker(${y - 1})">◀</button><b style="font-size:17px">${y}년</b><button class="btn ghost sm" onclick="openMonthPicker(${y + 1})">▶</button></div>
    <div class="chips pick" style="flex-wrap:wrap">${Array.from({ length: 12 }, (_, i) => { const ym = `${y}-${String(i + 1).padStart(2, '0')}`; return `<button class="chip ${ym === S.calMonth ? 'on' : ''}" style="width:calc(25% - 5px);text-align:center;${ym === t && ym !== S.calMonth ? 'border-color:var(--accent);color:var(--accent)' : ''}" onclick="goMonth('${ym}')">${i + 1}월</button>`; }).join('')}</div>
    <button class="btn ghost" style="width:100%;margin-top:10px" onclick="goMonth('${t}')">오늘로</button>`);
}
function goMonth(ym) { S.calMonth = ym; closeModal(true); viewCal(); window.scrollTo(0, 0); }

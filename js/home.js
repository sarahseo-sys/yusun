var ABSENCE_FROM = '2026-12-06'; // 연속 결석은 이 날 예배부터 센다
// 2주 연속 결석 중인 아이 번호 모음 (출석탭의 '2주 결석' 표시용; 홈 카드와 같은 기준)
// 최근 2번의 (오늘을 뺀) 기록된 주일에 모두 출석하지 않은 아이. 그 주일에 아직 등록 전이던 아이는 뺀다.
function absentKids(att) {
  const today = ymd(new Date());
  const days = [...new Set(att.map(a => a.sunday))].filter(d => d >= ABSENCE_FROM && d < today).sort().slice(-2);
  if (days.length < 2) return { days, kids: [] };
  return { days, kids: S.children.filter(c => days.every(d => d >= joinedYmd(c)) && !att.some(a => a.child_id === c.id && days.includes(a.sunday) && a.status === 'present')) };
}
async function fetchAbsentSet() {
  const { data } = await sb.from('attendance').select('child_id,sunday,status').gte('sunday', addDays(lastSunday(), -21)).lte('sunday', lastSunday());
  return new Set(absentKids(data || []).kids.map(c => c.id));
}
// ---------- 다가오는 일정 (한 달) ----------
// 홈 기준 달: 그 달의 마지막 주일(챈트발표)이 지나면 다음 달로 넘어가요.
// 마지막 주일 당일은 그 달 그대로, 다음 날(월요일)부터 다음 달이에요.
function homeBaseMonth(today = ymd(new Date())) {
  const y = +today.slice(0, 4), m = +today.slice(5, 7);
  if (today > lastSundayOf(y, m)) return m === 12 ? { y: y + 1, m: 1 } : { y, m: m + 1 };
  return { y, m };
}
// 홈 '다가오는 일정 (한 달)'에 보여 줄 기본 일정이에요. 오늘부터 30일 안에 드는 것만 날짜순으로 보여요.
// 다만 오늘부터 30일이 홈 기준 달의 마지막 날보다 앞이면(예: 12/30의 1월 → 1/31) 그 달 마지막 날까지는 보여 줘요.
// 날짜·시간·장소를 고치거나 새 일정을 더하려면 이 배열만 고치면 돼요.
// (일정 탭에서 서버에 추가한 일정도 함께 보이고, 같은 날 같은 일정은 한 번만 나와요)
const UPCOMING_DAYS = 30;
const UPCOMING_EVENTS = [
  { day: '2026-12-26', title: '달란트시장 준비', memo: '오후 3시' },
  { day: '2026-12-27', title: '졸업 및 수료, 달란트', memo: '' },
  { day: '2027-01-09', title: '전국 어린이 대회', memo: '오후 12시 · 천안 고려신학대학원 (충절로 535-31)' },
  { day: '2027-01-10', title: '가족초청주일', memo: '피자, 치킨, 주먹밥 등' },
];
// 같은 일정인지 비교할 때 쓰는 제목: 띄어쓰기·문장부호를 빼고 소문자로
const evNorm = s => String(s || '').replace(/[\s,·\/~()\-\[\]'"ㆍ]/g, '').toLowerCase();
const evBigrams = s => { const a = []; for (let i = 0; i < s.length - 1; i++) a.push(s.slice(i, i + 2)); return a; };
function sameEvent(a, b) {
  if ((a.day || '') !== (b.day || '')) return false;
  const x = evNorm(a.title), y = evNorm(b.title);
  if (!x || !y) return false;
  if (x === y || x.includes(y) || y.includes(x)) return true;
  const A = evBigrams(x), B = evBigrams(y); if (!A.length || !B.length) return false;
  const pool = [...B]; let hit = 0;
  A.forEach(g => { const i = pool.indexOf(g); if (i >= 0) { hit++; pool.splice(i, 1); } });
  return 2 * hit / (A.length + B.length) >= 0.6;
}
// 일정 탭의 서버 일정 + 기본 일정을 합쳐 오늘부터 30일 안의 것만 날짜순으로 (같은 날 같은 일정은 서버 쪽 하나만)
// 매월 마지막 주일 '챈트발표'와 매월 첫 주일 '생일파티'는 그 달에 서버 일정이 없어도 자동으로 넣어요.
// bday를 안 넘기면 앱 데이터(S)의 선생님·아이 명단을 쓰고, 단위 테스트에서는 { teachers, children }을 넘겨요.
// '다가오는 일정 (한 달)'의 끝 날짜: 오늘부터 30일, 또는 홈 기준 달의 마지막 날(그중 늦은 날)
function upcomingEnd(today = ymd(new Date())) {
  const b = homeBaseMonth(today), d30 = addDays(today, UPCOMING_DAYS), baseEnd = ymd(new Date(b.y, b.m, 0));
  return baseEnd > d30 ? baseEnd : d30;
}
function upcomingList(evRows, today = ymd(new Date()), bday = null) {
  const last = upcomingEnd(today);
  const inRange = e => e && e.day && e.title && (e.end_day || e.day) >= today && e.day <= last;
  const out = (evRows || []).filter(inRange).map(e => ({ day: e.day, end_day: e.end_day && e.end_day !== e.day ? e.end_day : null, title: e.title, memo: e.memo || '' }));
  UPCOMING_EVENTS.forEach(e => {
    if (!inRange(e)) return;
    const hit = out.find(x => sameEvent(x, e));
    if (hit) { if (!hit.memo && e.memo) hit.memo = e.memo; return; }
    out.push({ day: e.day, end_day: null, title: e.title, memo: e.memo || '' });
  });
  const bd = bday || (typeof S !== 'undefined' && S ? { teachers: S.teachers || [], children: S.children || [] } : { teachers: [], children: [] });
  const addAuto = ev => { if (!out.some(x => sameEvent(x, ev))) out.push(ev); };
  for (let y = +today.slice(0, 4), m = +today.slice(5, 7), ey = +last.slice(0, 4), em = +last.slice(5, 7); y < ey || (y === ey && m <= em);) {
    // 매월 마지막 주일은 챈트발표 — 그 달에 챈트발표 일정을 직접 넣었으면 그 일정을 쓰고, 없으면 자동으로
    if (!chantOverride(y, m, evRows)) {
      const d = lastSundayOf(y, m);
      if (d >= today && d <= last) addAuto({ day: d, end_day: null, title: '챈트발표', memo: '매월 마지막 주일' });
    }
    // 매월 첫 주일은 생일파티 — 그 달에 생일(월)이 있는 승인된 선생님·아이가 1명 이상일 때만 (음력은 그 해 양력 달로)
    const fs = firstSunday(y, m);
    const bdIn = p => { const s = LunarK.birthSolar(p, y); return !!s && s.m === m; };
    if (fs >= today && fs <= last) {
      const bt = (bd.teachers || []).filter(t => t.approved && bdIn(t)), bk = (bd.children || []).filter(bdIn);
      if (bt.length + bk.length > 0) {
        const names = [...bt.map(t => `${t.name} T`), ...bk.map(c => c.name)].join(', ');
        addAuto({ day: fs, end_day: null, title: `${m}월 생일파티 · ${bt.length + bk.length}명`, memo: names || '매월 첫 주일 예배 중' });
      }
    }
    if (++m > 12) { m = 1; y++; }
  }
  return out.sort((a, b) => a.day.localeCompare(b.day) || a.title.localeCompare(b.title, 'ko'));
}
function homeUpcomingCard(evRows, today = ymd(new Date())) {
  const list = upcomingList(evRows, today);
  const md = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
  const wk = d => '일월화수목금토'[parse(d).getDay()];
  return `<div class="card" id="upcoming-card"><div class="row between"><h3>🗓️ 다가오는 일정 <span class="sub">(한 달)</span></h3>${list.length ? `<span class="sub">${list.length}개</span>` : ''}</div>
    ${list.length ? list.map(e => {
      const n = Math.round((parse(e.day) - parse(today)) / 864e5);
      const isToday = e.day === today, ongoing = e.day < today;
      const badge = isToday ? '<span class="ev-dday today">오늘</span>' : ongoing ? '<span class="ev-dday soon">진행 중</span>' : `<span class="ev-dday${n <= 7 ? ' soon' : ''}">D-${n}</span>`;
      return `<div class="list-item ev-item"><div class="ev-date${isToday ? ' today' : parse(e.day).getDay() === 0 ? ' sun' : ''}"><span class="md">${md(e.day)}</span>${e.end_day ? `<span class="wk">~${md(e.end_day)}</span>` : ''}<span class="wk">${wk(e.day)}</span></div>
        <div class="grow"><div class="ev-top"><span class="ev-title">${esc(e.title)}</span>${badge}</div>${e.memo ? `<div class="ev-memo">${esc(e.memo)}</div>` : ''}</div></div>`;
    }).join('') : '<div class="empty">앞으로 한 달 동안 잡힌 일정이 없어요</div>'}</div>`;
}

// ---------- 홈 ----------
async function viewHome() {
  const sun = nextSunday();
  view().innerHTML = topbar('이번 주일') + '<div class="empty">불러오는 중…</div>';
  const next = sun;                                // 월~일: 그 주의 주일(월~토는 다가오는 주일, 일요일은 오늘)이 '이번 주일'
  const nowD = new Date(), today = ymd(nowD);
  // 홈에 보이는 생일파티·챈트발표·일정은 '홈 기준 달'을 따라요 (그 달의 마지막 주일이 지나면 다음 달로)
  const base = homeBaseMonth(today), thisYear = base.y, month = base.m, nextMonth = month % 12 + 1;
  const cmStart = ymd(new Date(thisYear, month - 1, 1)), cmEnd = ymd(new Date(thisYear, month, 0));
  const [sermon, tasks, recentAtt, pgAll, chantEv, evUp] = await Promise.all([
    sb.from('sundays').select('*').in('sunday', [...new Set([sun, next, pagerStart(next)])]),
    sb.from('tasks').select('*').order('due', { nullsFirst: false }).limit(80),
    sb.from('attendance').select('child_id,sunday,status').gte('sunday', addDays(lastSunday(), -21)).lte('sunday', lastSunday()),
    sb.from('sundays').select('*').gte('sunday', next).lte('sunday', PAGER_LAST), // 넘겨 볼 주일을 한 번에 받아 두면 넘길 때 기다림이 없고, 카드 높이도 미리 맞출 수 있어요
    sb.from('events').select('day,title').ilike('title', '%챈트%').gte('day', cmStart).lte('day', cmEnd), // 챈트발표 날짜를 관리자가 직접 넣은 경우
    sb.from('events').select('*').or(`day.gte.${today},end_day.gte.${today}`).lte('day', upcomingEnd(today)).order('day'), // 홈 '다가오는 일정 (한 달)'
  ]);
  const plan = d => (sermon.data || []).find(x => x.sunday === d);
  S.sunday = plan(sun);
  const myDuties = S.me.duties;
  const allTasks = fresh(tasks.data || []);
  const mineOrAll = t => isAdmin() || t.assignee === S.me.id || (!t.assignee && (!t.duty || myDuties.includes(t.duty)));
  // 이번 주 마감이거나, 시작일이 지난 여러 주짜리 준비는 마감 전까지 계속 보여줌
  const tasksShown = allTasks.filter(t => !t.done && (!t.due || t.due <= sun || (t.start && t.start <= sun)) && mineOrAll(t)).slice(0, 12);
  const tasksDone = allTasks.filter(t => t.done && mineOrAll(t)).sort((a, b) => (b.done_at || '').localeCompare(a.done_at || ''));

  // 최근 2번의 기록된 주일 모두 출석하지 않은 아이 (2026-12-06 예배부터 센다: 그 전 기록은 제외)
  const att = recentAtt.data || [];
  const { days, kids: absent } = absentKids(att);
  // 결석이 시작된 주일 이후의 연락 기록
  let contacts = [];
  if (absent.length) contacts = (await sb.from('absence_contacts').select('*').in('child_id', absent.map(c => c.id)).gte('created_at', days[0] + 'T00:00:00+09:00').order('created_at', { ascending: false })).data || [];
  const contactOf = id => contacts.find(x => x.child_id === id);
  const bdayGroup = m => {
    const yr = m >= month ? thisYear : thisYear + 1;
    const solOf = p => LunarK.birthSolar(p, yr);
    const bdIn = p => { const s = solOf(p); return !!s && s.m === m; };
    const dayOf = p => { const s = solOf(p); return s && s.d ? s.d : 99; };
    const kids = S.children.filter(bdIn).sort((a, b) => dayOf(a) - dayOf(b));
    const ts = S.teachers.filter(t => t.approved && bdIn(t)).sort((a, b) => dayOf(a) - dayOf(b));
    const party = firstSunday(yr, m); // 생일파티는 매월 첫 주일 예배 중에
    return { m, yr, kids, ts, party, soon: partySoon(party) };
  };
  const bdays = [bdayGroup(month), bdayGroup(nextMonth)].filter(g => g.kids.length || g.ts.length);

  const chant = chantDay(thisYear, month, chantEv.data || []);
  const chantBanner = partySoon(chant) ? `<div class="chant-line">🎤 ${chant === ymd(new Date()) ? '오늘은' : '이번 주일은'} <b>챈트발표</b> 날이에요</div>` : '';
  const pc = pendingCount();
  const pendingBanner = pc ? `<button class="card pend-banner" onclick="S.tab='admin';render()"><span>🔔 가입 승인 대기 <b>${pc}명</b></span><span class="pb-go">승인하기 ›</span></button>` : '';
  view().innerHTML = topbar('홈') + `
    ${pendingBanner}${chantBanner}
    <div id="sun-pager" data-noswipe="${pagerStart(next) > next ? '1' : ''}">${(S.pager = { anchor: next, day: pagerStart(next), rows: Object.fromEntries([...(pgAll.data || []), ...(sermon.data || [])].map(x => [x.sunday, x])), full: !pgAll.error }, pagerInner(S.pager.day, plan(S.pager.day)))}</div>
    ${homeUpcomingCard(evUp && !evUp.error ? evUp.data : [], today)}
    ${(() => {
      // 내 할 일: 나에게 맡겨졌거나 내 사역(또는 전체)에 걸린 준비 + 이번 주일 내 담당
      const mine = t => t.assignee === S.me.id || (!t.assignee && (!t.duty || myDuties.includes(t.duty)));
      const myTasks = allTasks.filter(t => !t.done && (!t.due || t.due <= sun || (t.start && t.start <= sun)) && mine(t)).slice(0, 12);
      const sp = plan(sun) || {}, md = `${+sun.slice(5, 7)}/${+sun.slice(8, 10)}`;
      const oc = sp.offering_class || sp.special_class;
      const duties = [
        sp.prayer_by === S.me.id ? `🙏 주일 기도 담당` : '',
        oc && myClassIds().includes(oc) ? `🎵 특송·헌금 (${esc(className(oc))})` : '',
        sp.activity_by === S.me.id ? `✂ 예배 후 활동${sp.activity ? ' · ' + esc(sp.activity) : ''}` : '',
      ].filter(Boolean).map(x => `<div class="list-item"><span class="grow">${x}</span><span class="sub">${md}</span></div>`).join('');
      const n = myTasks.length + (duties ? duties.split('list-item').length - 1 : 0);
      if (!n) return '';
      return `<div class="card my-todo" id="my-todo"><div class="row between"><h3>✅ 이번 주 내 할 일 ${n ? `<span class="tag ok">${n}</span>` : ''}</h3><button class="btn ghost sm" onclick="openTask(viewHome)">+ 추가</button></div>
        ${duties}${myTasks.map(t => taskRow(t, viewHome)).join('')}</div>`;
    })()}
    ${absent.length ? `<div class="card absent-card"><h3>💌 2주 연속 결석 <span class="tag warn">${absent.length}명</span></h3><div class="sub" style="margin-bottom:6px">연락이나 심방이 필요할 수 있어요</div>${absent.map(c => { const k = contactOf(c.id); return `<div class="list-item"><div class="grow" onclick="openChild('${c.id}')"><span class="name">${esc(c.name)}</span> <span class="tag">${esc(className(c.class_id))}</span>
        ${k ? `<div class="sub">✔ ${fmtTime(k.created_at)} ${esc(teacherName(k.created_by))} T ${k.method ? esc(k.method) : '연락'}${k.memo ? ' · ' + esc(k.memo) : ''}</div>` : '<div class="sub">아직 아무도 연락하지 않았어요</div>'}</div>
        ${k ? (k.created_by === S.me.id || isAdmin() ? `<button class="cancel-link" onclick="undoContact('${k.id}')">취소</button>` : '') : `<button class="btn ghost sm" style="flex:none" onclick="markContact('${c.id}')">연락함</button>`}</div>`; }).join('')}</div>` : ''}
    <div class="card fold-card" id="fold-card">
      <details id="fold-pray" hidden><summary class="row between"><span>🙏 반별 기도제목</span><span class="sub" id="fold-pray-n"></span></summary></details>
      ${bdays.length ? `<details id="fold-bday" ${bdays.some(g => g.soon) ? 'open' : ''}><summary class="row between"><span>🎂 ${month}월·${nextMonth}월 생일파티</span><span class="sub">${bdays.reduce((n, g) => n + g.kids.length + g.ts.length, 0)}명 ›</span></summary>${bdays.map(g => `<div style="margin:8px 0 4px" class="name">${g.m}월 생일파티${g.soon ? ' <span class="tag warn">이번 주</span>' : ''}</div>
      ${g.ts.map(t => `<span class="tag" style="font-size:13px;padding:4px 10px;margin:2px">🎉 ${esc(t.name)} T ${esc(LunarK.birthdayShort(t, g.yr))}</span>`).join('')}
      ${g.kids.map(c => `<span class="tag gold" style="font-size:13px;padding:4px 10px;margin:2px">${esc(c.name)} · ${esc(className(c.class_id))}${c.birth_month ? ' ' + esc(LunarK.birthdayShort(c, g.yr)) : ''}</span>`).join('')}`).join('')}</details>` : ''}
    </div>
  `;
  keepOpenDay = null;
  bindPager();
  checkNoticePopup();
}

// 그 달의 첫 주일 (생일파티를 하는 날)
// 생일파티 주간(파티 하는 주일의 월요일부터 그 주일까지)이면 true — 홈 생일 줄을 펼쳐 보여줘요
function partySoon(party, today = ymd(new Date())) { const n = Math.round((parse(party) - parse(today)) / 864e5); return n >= 0 && n <= 6; }
// 매월 마지막 주일은 챈트발표 — 그 달에 관리자가 '챈트발표' 일정을 직접 넣었으면 그 날짜를 써요
function lastSundayOf(y, m) { const d = new Date(y, m, 0); d.setDate(d.getDate() - d.getDay()); return ymd(d); }
function chantOverride(y, m, evs) { const ym = `${y}-${String(m).padStart(2, '0')}`; return (evs || []).filter(e => /챈트\s*발표/.test(e.title || '') && (e.day || '').slice(0, 7) === ym).map(e => e.day).sort()[0] || null; }
function chantDay(y, m, evs) { return chantOverride(y, m, evs) || lastSundayOf(y, m); }
function firstSunday(y, m) { const d = new Date(y, m - 1, 1); d.setDate(1 + (7 - d.getDay()) % 7); return ymd(d); }
// ---------- 주일 계획 (설교 + 예배 순서 담당) ----------
// 기도는 선생님, 특송·헌금은 반(그 반 담임·보조가 준비)
const ROLES = [['prayer_by', '기도'], ['offering_class', '특송·헌금']]; // 특송·헌금은 한 세트: 같은 반이 맡음 (저장할 때 special_class에도 같은 값)
const isClassKey = k => k.endsWith('_class');
const classWho = cid => cid ? (myClassIds().includes(cid) ? `<b class="me-duty">${esc(className(cid))}</b>` : esc(className(cid))) : '<span class="sub">미정</span>';
const dutyMine = s => !!s && (['prayer_by', 'activity_by'].some(k => s[k] === S.me.id) || ['special_class', 'offering_class'].some(k => s[k] && myClassIds().includes(s[k])));
let keepOpenDay = null; // 저장 후 다시 그릴 때 펼쳐 둘 주일
const sunMap = {}; // 화면에 그려진 주일 정보 (칸을 눌러 수정할 때 현재 값을 찾는 용도)
function sundayCard(day, s, label, full, after) {
  sunMap[day] = s || {};
  const can = true; // 예배 정보는 승인된 모든 선생님이 수정
  const fn = after === viewHome ? 'viewHome' : 'viewCal';
  const btn = h => h.replace('<span class="sub">미정</span>', '<span class="undecided">미정</span>');
  const who = id => id ? (id === S.me.id ? `<b class="me-duty">${esc(teacherName(id))} T</b>` : esc(teacherName(id)) + ' T') : '<span class="sub">미정</span>';
  const valOf = (k) => isClassKey(k) ? classWho(s?.[k] || (k === 'offering_class' ? s?.special_class : null)) : who(s?.[k]);
  const roles = ROLES.map(([k, l]) => `<button class="role-cell" onclick="editRole('${day}','${k}','${fn}')"><span class="sub">${l}</span><span>${btn(valOf(k))}</span></button>`).join('');
  const act = `<div class="act-row"><span class="sub">활동</span><button class="act-cell grow" onclick="editActivity('${day}','${fn}')">${s?.activity ? esc(s.activity) : '<span class="undecided">미정</span>'}${s?.activity && s.guide_idea ? ' <span class="idea-badge" role="img" aria-label="아이디어" title="아이디어(확정 아님)">💡</span>' : ''}</button><button class="tag-btn" onclick="editRole('${day}','activity_by','${fn}')">${s?.activity_by ? who(s.activity_by) : '<span class="undecided">담당 미정</span>'}</button></div>`;
  const sup = `<div class="act-row"><span class="sub">준비물</span><button class="act-cell grow" onclick="editSupplies('${day}','${fn}')">${s?.supplies ? esc(s.supplies) : '<span class="undecided">미정</span>'}</button></div>`;
  const gd = s?.guide_how ? `<button class="btn ghost sm guide-btn" onclick="openGuide('${day}','${fn}')">활동 방법 보기</button>` : '';
  return `<div class="card"><div class="row between">${after === viewHome ? `<h3 class="cal-link" onclick="goSundayCal('${day}')">📖 ${label} · ${fmtDate(day)} <span class="sub">›</span></h3>` : `<h3>📖 ${label} · ${fmtDate(day)}</h3>`}${can ? `<button class="btn ghost sm" onclick="openSermon('${day}', ${fn}, 'sermon')">${s && s.title ? '수정' : '입력'}</button>` : ''}</div>
    ${s && s.title ? `<div class="big" style="font-size:${full ? 18 : 16}px">${esc(s.title)}</div>
      ${s.scripture ? `<div class="sub" style="margin:4px 0 6px">본문 ${esc(s.scripture)}</div>` : ''}
      ${full && (s.memory_verse || VERSES[day]) ? (() => { const v = VERSES[day], ref = v ? v[0] : s.memory_verse; const txt = v ? v[1] : ''; return `<div class="verse" onclick="toggleVerse(this)">핵심구절 · ${esc(ref)}${txt ? `<div class="verse-txt">${esc(txt)}</div><div class="verse-more">더보기 ▾</div>` : ''}</div>`; })() : ''}` : '<div class="empty">아직 설교가 올라오지 않았어요</div>'}
    <div class="roles">${roles}</div>${act}${sup}${gd}<div id="rp-${day}"></div>${s?.updated_by ? `<div class="sub" style="margin-top:6px;text-align:right;font-size:11px">마지막 수정 ${esc(teacherName(s.updated_by))} · ${fmtTime(s.updated_at)}</div>` : ''}</div>`;
}
// 홈 '다음 주일' 카드: 왼쪽으로 밀면 다음 주, 오른쪽으로 밀면 이전 주 (다음 주일 ~ 2027년 마지막 주일). 아래 ‹ › 버튼과 '다음 주일로' 버튼으로도 넘겨요
const PAGER_LAST = '2028-12-31';
const pgWeeks = (a, b) => Math.round((parse(b) - parse(a)) / 864e5 / 7);
// 주일 번호는 해마다 새로 세요: 2026년은 2025-12-28~2026-12-27(53주), 2027년은 2027-01-03~2027-12-26(52주), 2028년은 2028-01-02~2028-12-31(53주)
const PG_YEARS = [['2025-12-28', '2026-12-27'], ['2027-01-03', '2027-12-26'], ['2028-01-02', '2028-12-31']];
function weekNo(day) { const y = PG_YEARS.find(([f, l]) => day >= f && day <= l) || PG_YEARS[1]; return [pgWeeks(y[0], day) + 1, pgWeeks(y[0], y[1]) + 1]; }
function pagerStart(anchor) { const d = S.pagerDay; return d && d >= anchor && d <= PAGER_LAST ? d : anchor; }
function pagerInner(day, row) {
  const a = S.pager.anchor, [i, n] = weekNo(day);
  const mid = day === a ? `<span class="sub">밀어서 다음 주일 보기 · ${i}번째 / 총 ${n}주</span>` : `<button class="btn ghost sm" onclick="pageSunday(0)">↩ 이번 주일 · ${i}/${n}주</button>`;
  return sundayCard(day, row, day === a ? '이번 주일' : '주일', true, viewHome)
    + `<div class="pager-nav"><button class="btn ghost sm" aria-label="이전 주일" onclick="pageSunday(-1)" ${day <= a ? 'disabled' : ''}>‹</button>${mid}<button class="btn ghost sm" aria-label="다음 주일 보기" onclick="pageSunday(1)" ${day >= PAGER_LAST ? 'disabled' : ''}>›</button></div>`;
}
async function pageSunday(d) {
  const P = S.pager; if (!P) return;
  const day = d === 0 ? P.anchor : addDays(P.day, 7 * d);
  if (day < P.anchor || day > PAGER_LAST || day === P.day) return;
  if (!P.full && !(day in P.rows)) { const { data } = await sb.from('sundays').select('*').eq('sunday', day).maybeSingle(); P.rows[day] = data || undefined; }
  const box = document.getElementById('sun-pager'); if (!box) return;
  P.day = day; S.pagerDay = day;
  box.innerHTML = pagerInner(day, P.rows[day]);
  box.dataset.noswipe = day > P.anchor ? '1' : '';
  box.classList.remove('pg-l', 'pg-r'); void box.offsetWidth; box.classList.add(d > 0 ? 'pg-l' : 'pg-r');
}
// 활동·준비물 칸 글이 길어 여러 줄이 될 때: 두세 글자만 넘쳐 줄이 바뀌면 글자 간격을 살짝 좁혀 한 줄 줄이고, 2줄 이상이면 줄 간격을 좁혀요
// 핵심구절 말씀은 3줄까지만 보이고, 더 길면 '더보기'를 눌러 그 자리에서 펼쳐요 (카드가 너무 커지지 않게)
function fitVerses(root = document) {
  root.querySelectorAll('.verse-txt:not(.open)').forEach(el => el.parentElement.classList.toggle('has-more', el.scrollHeight > el.clientHeight + 1));
}
function toggleVerse(box) {
  const t = box.querySelector('.verse-txt'); if (!t || !box.classList.contains('has-more')) return;
  t.classList.toggle('open'); box.querySelector('.verse-more').textContent = t.classList.contains('open') ? '접기 ▴' : '더보기 ▾';
}
function fitCells(root = document) {
  fitVerses(root);
  root.querySelectorAll('.act-cell').forEach(el => {
    el.style.letterSpacing = ''; el.style.lineHeight = '';
    const lines = () => {
      const r = document.createRange(); r.selectNodeContents(el);
      const tops = [...r.getClientRects()].filter(x => x.width).map(x => x.top).sort((a, b) => a - b);
      return tops.reduce((n, t, i) => n + (i && t - tops[i - 1] > 8 ? 1 : 0), tops.length ? 1 : 0);
    };
    let n = lines(); if (n < 2) return;
    const n0 = n;
    for (const ls of [-0.01, -0.02, -0.03, -0.04, -0.05, -0.06]) { el.style.letterSpacing = ls + 'em'; n = lines(); if (n < n0) break; }
    if (n >= n0) { el.style.letterSpacing = ''; n = n0; }
    if (n >= 2) el.style.lineHeight = '1.3';
  });
}
new MutationObserver(() => { clearTimeout(window._fitT); window._fitT = setTimeout(() => fitCells(), 30); }).observe(document.body, { childList: true, subtree: true });
window.addEventListener('resize', () => fitCells());
// 넘기는 모든 주일 카드를 눈에 안 보이게 미리 그려서 가장 큰 높이를 재고, 카드 높이를 그 값으로 고정해요 (넘길 때 커졌다 작아졌다 하지 않게)
function fixPagerHeight(el) {
  const P = S.pager; if (!P) return;
  const probe = document.createElement('div'); probe.style.cssText = `position:absolute;visibility:hidden;left:0;top:0;width:${el.clientWidth}px;pointer-events:none`; probe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(probe); let max = 0;
  for (let d = P.anchor; d <= PAGER_LAST; d = addDays(d, 7)) { probe.innerHTML = sundayCard(d, P.rows[d], '주일', true, viewHome); fitCells(probe); max = Math.max(max, probe.firstElementChild.offsetHeight); }
  probe.remove(); sundayCard(P.day, P.rows[P.day], '', true, viewHome); // sunMap을 화면 상태로 되돌림
  if (max) el.style.setProperty('--pgh', max + 'px');
}
function bindPager() {
  const el = document.getElementById('sun-pager'); if (!el) return; let st = null;
  fixPagerHeight(el);
  el.addEventListener('touchstart', e => { const t = e.touches[0]; st = e.touches.length === 1 && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) ? { x: t.clientX, y: t.clientY, at: Date.now() } : null; }, { passive: true });
  el.addEventListener('touchend', e => {
    if (!st) return; const t = e.changedTouches[0], dx = t.clientX - st.x, dy = Math.abs(t.clientY - st.y), ms = Date.now() - st.at; st = null;
    if (ms > 800 || Math.abs(dx) < 60 || dy > Math.abs(dx) * 0.6) return;
    if (dx < 0) pageSunday(1); else if (S.pager && S.pager.day > S.pager.anchor) pageSunday(-1);
  }, { passive: true });
  el.addEventListener('touchcancel', () => { st = null; }, { passive: true });
}
// 홈 주일 카드 제목을 누르면 일정 탭의 달력이 그 주일로 열려요
function goSundayCal(day) { S.calSunOpen = day; S.calDay = day; S.calMonth = day.slice(0, 7); S.tab = 'cal'; render(); window.scrollTo(0, 0); }
// 담당 칸을 누르면 그 자리에 선택지가 펼쳐지고, 고르면 바로 저장돼요 (그 칸만 저장해서 다른 사람이 정한 칸을 덮어쓰지 않음)
const PICK_LABEL = { prayer_by: '기도', offering_class: '특송·헌금 (같은 반이 함께)', activity_by: '활동 담당' };
function editRole(day, key, fn) {
  const box = document.getElementById('rp-' + day); if (!box) return;
  if (box.dataset.key === key) { box.innerHTML = ''; box.dataset.key = ''; return; }
  const s = sunMap[day] || {};
  const cur = key === 'offering_class' ? (s.offering_class || s.special_class || null) : (s[key] || null);
  const opts = isClassKey(key) ? S.classes.map(c => [c.id, c.name]) : S.teachers.filter(t => t.approved).map(t => [t.id, t.name + ' T']);
  box.dataset.key = key;
  box.innerHTML = `<div class="pick-panel"><div class="sub" style="margin-bottom:6px">${PICK_LABEL[key]}</div><div class="chips pick">`
    + `<button class="chip ${cur ? '' : 'on'}" data-v="" onclick="setRole('${day}','${key}',this.dataset.v,'${fn}')">미정</button>`
    + opts.map(([id, nm]) => `<button class="chip ${cur === id ? 'on' : ''}" data-v="${id}" onclick="setRole('${day}','${key}',this.dataset.v,'${fn}')">${esc(nm)}</button>`).join('') + `</div></div>`;
}
async function saveSundayFields(day, fields, fn) {
  const row = Object.assign({ sunday: day, updated_by: S.me.id, updated_at: new Date().toISOString() }, fields);
  if ('offering_class' in fields) { row.special_class = fields.offering_class; row.special_by = null; row.offering_by = null; }
  await q(sb.from('sundays').upsert(row), '저장했어요');
  window[fn]();
}
function setRole(day, key, v, fn) { keepOpenDay = day; saveSundayFields(day, { [key]: v === '' ? null : (isClassKey(key) ? +v : v) }, fn); }
function editActivity(day, fn) {
  const box = document.getElementById('rp-' + day); if (!box) return;
  if (box.dataset.key === 'activity') { box.innerHTML = ''; box.dataset.key = ''; return; }
  box.dataset.key = 'activity';
  box.innerHTML = `<div class="pick-panel"><div class="row"><input id="ra-${day}" class="grow" maxlength="60" placeholder="예: 성탄 카드 만들기" value="${esc((sunMap[day] || {}).activity || '')}"><button class="btn sm" id="ra-ok-${day}">확인</button></div></div>`;
  const inp = document.getElementById('ra-' + day); inp.focus();
  const save = () => (keepOpenDay = day, saveSundayFields(day, { activity: inp.value.trim() || null }, fn));
  document.getElementById('ra-ok-' + day).onclick = save;
  inp.onkeydown = e => { if (e.key === 'Enter') save(); };
}
async function openSermon(sun, after = viewHome, mode = 'all') {
  const { data: s0 } = await sb.from('sundays').select('*').eq('sunday', sun).maybeSingle();
  const s = s0 || {};
  const fnName = after === viewHome ? 'viewHome' : after === viewCal ? 'viewCal' : 'viewTogether';
  const pickClass = k => `<select id="sm-${k}"><option value="">미정</option>${S.classes.map(c => `<option value="${c.id}" ${(s[k] || (k === 'offering_class' ? s.special_class : null)) === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>`;
  const pick = (k) => `<select id="sm-${k}"><option value="">미정</option>${S.teachers.filter(t => t.approved).map(t => `<option value="${t.id}" ${s[k] === t.id ? 'selected' : ''}>${esc(t.name)} T</option>`).join('')}</select>`;
  const dutyPart = mode === 'sermon' ? '<div class="sub">기도·특송·헌금·활동 담당은 화면에서 칸을 눌러 바로 정할 수 있어요.</div>' : `
    <h3 style="margin:8px 0 0">예배 순서 담당</h3>
    ${ROLES.map(([k, l]) => `<label class="row"><span style="width:72px" class="sub">${l}</span>${isClassKey(k) ? pickClass(k) : pick(k)}</label>`).join('')}
    <div class="sub">특송·헌금은 반을 고르면 그 반 담임·보조 선생님께 알림이 가요.</div>
    <label class="row"><span style="width:72px" class="sub">활동</span><input id="sm-activity" placeholder="예: 성탄 카드 만들기" value="${esc(s.activity)}"></label>
    <label class="row"><span style="width:72px" class="sub">활동 담당</span>${pick('activity_by')}</label>`;
  modal(`${fmtDate(sun)} ${mode === 'sermon' ? '설교' : '주일 계획'}`, `<div class="stack">
    <h3 style="margin:4px 0 0">설교</h3>
    <input id="sm-title" placeholder="설교 제목" value="${esc(s.title)}">
    <input id="sm-scr" placeholder="본문 (예: 마가복음 10:13-16)" value="${esc(s.scripture)}">
    <input id="sm-verse" placeholder="핵심구절" value="${esc(s.memory_verse)}">${dutyPart}
    <button class="btn" style="width:100%" id="sm-save">저장</button></div>`);
  document.getElementById('sm-save').onclick = async () => {
    // 바뀐 칸만 저장해요 (다른 선생님이 그 사이에 바꾼 칸을 덮어쓰지 않도록)
    const cur = { title: val('sm-title'), scripture: val('sm-scr'), memory_verse: val('sm-verse') };
    if (mode !== 'sermon') {
      cur.activity = val('sm-activity'); cur.prayer_by = val('sm-prayer_by'); cur.activity_by = val('sm-activity_by'); cur.offering_class = val('sm-offering_class');
    }
    const orig = k => k === 'offering_class' ? (s.offering_class || s.special_class || '') : (s[k] || '');
    const fields = {};
    Object.entries(cur).forEach(([k, v]) => { if ((v || '') !== String(orig(k))) fields[k] = k === 'offering_class' ? (+v || null) : (v || null); });
    if (!Object.keys(fields).length) { closeModal(true); return toast('바뀐 내용이 없어요'); }
    try { await saveSundayFields(sun, fields, fnName); closeModal(true); } catch (e) { /* 저장 실패하면 입력한 내용이 그대로 남도록 창을 닫지 않는다 */ }
  };
}
function editSupplies(day, fn) {
  const box = document.getElementById('rp-' + day); if (!box) return;
  if (box.dataset.key === 'supplies') { box.innerHTML = ''; box.dataset.key = ''; return; }
  box.dataset.key = 'supplies';
  box.innerHTML = `<div class="pick-panel"><div class="row"><input id="rs-${day}" class="grow" maxlength="300" placeholder="예: 색종이, 풀, 가위" value="${esc((sunMap[day] || {}).supplies || '')}"><button class="btn sm" id="rs-ok-${day}">확인</button></div></div>`;
  const inp = document.getElementById('rs-' + day); inp.focus();
  const save = () => (keepOpenDay = day, saveSundayFields(day, { supplies: inp.value.trim() || null }, fn));
  document.getElementById('rs-ok-' + day).onclick = save;
  inp.onkeydown = e => { if (e.key === 'Enter') save(); };
}
// 예배 후 활동 가이드: 진행 방법·연령별 팁·주의사항. 승인된 모든 선생님이 수정, 회의에서 정해지면 '확정'으로 표시(💡 표시가 사라짐)
function openGuide(day, fn) {
  const s = sunMap[day] || {}; if (!s.guide_how) return;
  const sec = (t, b) => b ? `<div><div class="sub" style="margin:10px 0 3px">${t}</div><div style="white-space:pre-wrap;line-height:1.55">${esc(b)}</div></div>` : '';
  modal(esc(s.activity || '예배 후 활동'), `<div class="stack">
    ${s.guide_idea ? '<div class="idea-note">💡 아직 확정된 활동이 아니에요. 교사 회의 후에 정해져요.</div>' : ''}
    <div class="sub">${fmtDate(day)} · ${esc(s.title || '')}${s.guide_minutes ? ` · 약 ${s.guide_minutes}분` : ''}</div>
    ${sec('준비물', s.supplies)}${sec('진행 방법', s.guide_how)}${sec('연령별 팁', s.guide_tips)}${sec('주의사항', s.guide_caution)}
    <div class="grid2" style="margin-top:8px"><button class="btn ghost" id="gd-edit">내용 수정</button><button class="btn ${s.guide_idea ? '' : 'ghost'}" id="gd-flag">${s.guide_idea ? '확정으로 표시' : '다시 아이디어로'}</button></div></div>`);
  document.getElementById('gd-edit').onclick = () => editGuide(day, fn);
  document.getElementById('gd-flag').onclick = async () => {
    if (s.guide_idea && !(await askForm('이 활동을 확정할까요?', [], '확정'))) return;
    await saveGuide(day, { guide_idea: !s.guide_idea }, fn, s.guide_idea ? '확정했어요. 💡 표시가 사라졌어요' : '다시 아이디어로 바꿨어요');
  };
}
async function saveGuide(day, fields, fn, msg) {
  const { error } = await sb.from('sundays').update(Object.assign({ updated_by: S.me.id, updated_at: new Date().toISOString() }, fields)).eq('sunday', day);
  if (error) return toast('저장하지 못했어요. 다시 시도해 주세요');
  toast(msg || '저장했어요'); closeModal(true); await window[fn](); openGuide(day, fn);
}
async function editGuide(day, fn) {
  const s = sunMap[day] || {};
  const v = await askForm('활동 내용 수정', [
    { id: 'activity', label: '활동 이름', value: s.activity, max: 60 },
    { id: 'supplies', label: '준비물', type: 'textarea', rows: 70, value: s.supplies },
    { id: 'how', label: '진행 방법', type: 'textarea', rows: 140, value: s.guide_how },
    { id: 'min', label: '시간 (분)', value: s.guide_minutes ?? '', max: 3 },
    { id: 'tips', label: '연령별 팁', type: 'textarea', rows: 80, value: s.guide_tips },
    { id: 'caut', label: '주의사항', type: 'textarea', rows: 60, value: s.guide_caution }]);
  if (!v) return;
  const min = v.min === '' ? null : +v.min;
  if (min !== null && !(min >= 1 && min <= 180)) return toast('시간은 1~180분으로 적어 주세요');
  const cur = { activity: v.activity || null, supplies: v.supplies || null, guide_how: v.how || null, guide_minutes: min, guide_tips: v.tips || null, guide_caution: v.caut || null };
  const fields = {}; Object.entries(cur).forEach(([k, x]) => { if ((x ?? null) !== (s[k] ?? null)) fields[k] = x; });
  if (!Object.keys(fields).length) return toast('바뀐 내용이 없어요');
  await saveGuide(day, fields, fn);
}
async function doneTask(id, done) { await q(sb.from('tasks').update({ done, done_by: done ? S.me.id : null }).eq('id', id), done ? '완료! 아래 완료 목록으로 옮겼어요' : '다시 할 일로 돌렸어요'); }
// 완료 후 7일 지난 항목은 화면에서도 숨김 (서버에서 매일 자동 삭제)
const fresh = list => list.filter(t => !t.done || !t.done_at || Date.now() - new Date(t.done_at) < 7 * 864e5);
const dday = d => Math.round((parse(d) - parse(ymd(new Date()))) / 864e5);
function taskWho(t) {
  if (t.assignee) return `<span class="tag">${esc(teacherName(t.assignee) || '?')} T</span>`;
  if (t.duty) return `<span class="tag">${esc(t.duty)}</span>`;
  return '<span class="tag gold">전체</span>';
}
function taskRow(t, after) {
  const fn = after === viewHome ? 'viewHome' : 'viewCal';
  return `<div class="list-item"><input type="checkbox" ${t.done ? 'checked' : ''} style="width:20px;height:20px;accent-color:var(--accent);flex:none" onchange="doneTask('${t.id}', this.checked).then(${fn})">
    <div class="grow" onclick="openTask(${fn}, '${t.id}')" style="cursor:pointer"><span class="${t.done ? 'muted-line' : ''}">${esc(t.title)}</span> ${taskWho(t)}<div class="sub">${t.start && t.due ? `${fmtDate(t.start)}~${fmtDate(t.due)}` : t.due ? fmtDate(t.due) : '날짜 없음'}${!t.done && t.due ? ` <span class="tag ${dday(t.due) <= 7 ? 'warn' : ''}">${dday(t.due) > 0 ? 'D-' + dday(t.due) : dday(t.due) === 0 ? 'D-day' : '지남'}</span>` : ''}${t.done && t.done_by ? ` · ${esc(teacherName(t.done_by))} 완료` : ''}</div></div>
    <button class="btn ghost sm" onclick="openTask(${fn}, '${t.id}')">수정</button></div>`;
}

// 2주 연속 결석 아이: 누가 연락했는지 남겨서 겹치거나 빠지지 않게
async function markContact(childId) {
  const v = await askForm(`${childById(childId)?.name} 연락 기록`, [{ id: 'method', type: 'select', label: '연락 방법', options: ['전화', '문자', '방문', '연락 안 됨'], value: '전화' }, { id: 'memo', label: '메모 (선택)', placeholder: '예: 감기로 쉬는 중, 다음 주 온대요' }], '연락함으로 표시');
  if (!v) return;
  await q(sb.from('absence_contacts').insert({ child_id: childId, method: v.method || null, memo: v.memo || null, created_by: S.me.id }), '연락했다고 표시했어요');
  viewHome();
}
async function undoContact(id) {
  if (!await askDelete('연락 표시를 취소할까요?', '', '취소하기')) return;
  await q(sb.from('absence_contacts').delete().eq('id', id), '취소했어요');
  viewHome();
}

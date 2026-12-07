// ---------- 홈 ----------
async function viewHome() {
  const sun = nextSunday();
  view().innerHTML = topbar('이번 주일') + '<div class="empty">불러오는 중…</div>';
  const isSun = sun === ymd(new Date());          // 오늘이 주일일 때만 '이번 주일'을 보여줌
  const next = isSun ? addDays(sun, 7) : sun;      // 월~토에는 다가오는 주일이 '다음 주일'
  const [sermon, tasks, recentAtt] = await Promise.all([
    sb.from('sundays').select('*').in('sunday', [sun, next]),
    sb.from('tasks').select('*').order('due', { nullsFirst: false }).limit(80),
    sb.from('attendance').select('child_id,sunday,status').gte('sunday', addDays(lastSunday(), -21)).lte('sunday', lastSunday()),
  ]);
  const plan = d => (sermon.data || []).find(x => x.sunday === d);
  S.sunday = plan(sun);
  const myDuties = S.me.duties;
  const allTasks = fresh(tasks.data || []);
  const mineOrAll = t => isAdmin() || t.assignee === S.me.id || (!t.assignee && (!t.duty || myDuties.includes(t.duty)));
  // 이번 주 마감이거나, 시작일이 지난 여러 주짜리 준비는 마감 전까지 계속 보여줌
  const tasksShown = allTasks.filter(t => !t.done && (!t.due || t.due <= sun || (t.start && t.start <= sun)) && mineOrAll(t)).slice(0, 12);
  const tasksDone = allTasks.filter(t => t.done && mineOrAll(t)).sort((a, b) => (b.done_at || '').localeCompare(a.done_at || ''));

  // 최근 2번의 기록된 주일 모두 출석하지 않은 아이
  const att = recentAtt.data || [];
  const days = [...new Set(att.map(a => a.sunday))].sort().slice(-2);
  let absent = [];
  if (days.length === 2) absent = S.children.filter(c => !att.some(a => a.child_id === c.id && days.includes(a.sunday) && a.status === 'present'));
  // 결석이 시작된 주일 이후의 연락 기록
  let contacts = [];
  if (absent.length) contacts = (await sb.from('absence_contacts').select('*').in('child_id', absent.map(c => c.id)).gte('created_at', days[0] + 'T00:00:00+09:00').order('created_at', { ascending: false })).data || [];
  const contactOf = id => contacts.find(x => x.child_id === id);
  const month = new Date().getMonth() + 1, nextMonth = month % 12 + 1;
  const bdayGroup = m => {
    const kids = S.children.filter(c => c.birth_month === m).sort((a, b) => (a.birth_day || 99) - (b.birth_day || 99));
    const ts = S.teachers.filter(t => t.approved && t.birth_month === m).sort((a, b) => a.birth_day - b.birth_day);
    return { m, kids, ts };
  };
  const bdays = [bdayGroup(month), bdayGroup(nextMonth)].filter(g => g.kids.length || g.ts.length);

  const pc = pendingCount();
  const pendingBanner = pc ? `<button class="card pend-banner" onclick="S.tab='admin';render()"><span>🔔 가입 승인 대기 <b>${pc}명</b></span><span class="pb-go">승인하기 ›</span></button>` : '';
  view().innerHTML = topbar('홈') + `
    ${pendingBanner}
    ${isSun ? sundayCard(sun, plan(sun), '오늘 주일', true, viewHome) : ''}
    ${sundayCard(next, plan(next), '다음 주일', isSun ? false : true, viewHome)}
    <div class="card"><div class="row between"><h3>🧺 이번 주 준비</h3><button class="btn ghost sm" onclick="openTask(viewHome)">+ 추가</button></div>
      ${tasksShown.length ? tasksShown.map(t => taskRow(t, viewHome)).join('') : '<div class="empty">남은 준비가 없어요</div>'}
      ${tasksDone.length ? `<div class="sub" style="margin:12px 0 0;font-weight:600">✔ 완료 (1주일 뒤 자동 삭제)</div>${tasksDone.map(t => taskRow(t, viewHome)).join('')}` : ''}
    </div>
    ${absent.length ? `<div class="card"><h3>💌 2주 연속 결석</h3><div class="sub" style="margin-bottom:6px">연락이나 심방이 필요할 수 있어요</div>${absent.map(c => { const k = contactOf(c.id); return `<div class="list-item"><div class="grow" onclick="openChild('${c.id}')"><span class="name">${esc(c.name)}</span> <span class="tag">${esc(className(c.class_id))}</span>
        ${k ? `<div class="sub">✔ ${fmtTime(k.created_at)} ${esc(teacherName(k.created_by))} T 연락${k.memo ? ' · ' + esc(k.memo) : ''}</div>` : '<div class="sub">아직 아무도 연락하지 않았어요</div>'}</div>
        ${k ? (k.created_by === S.me.id || isAdmin() ? `<button class="cancel-link" onclick="undoContact('${k.id}')">취소</button>` : '') : `<button class="btn ghost sm" style="flex:none" onclick="markContact('${c.id}')">연락함</button>`}</div>`; }).join('')}</div>` : ''}
    ${bdays.length ? `<div class="card"><h3>🎂 생일 (${month}월·${nextMonth}월)</h3>${bdays.map(g => `<div style="margin:8px 0 4px" class="name">${g.m}월${g.m === month ? ' · 이번 달' : ' · 다음 달'}</div>
      ${g.ts.map(t => `<span class="tag" style="font-size:13px;padding:4px 10px;margin:2px">🎉 ${esc(t.name)} T ${t.birth_month}/${t.birth_day}</span>`).join('')}
      ${g.kids.map(c => `<span class="tag gold" style="font-size:13px;padding:4px 10px;margin:2px">${esc(c.name)} · ${esc(className(c.class_id))}${c.birth_day ? ' ' + c.birth_month + '/' + c.birth_day : ''}</span>`).join('')}`).join('')}</div>` : ''}
  `;
  checkNoticePopup();
}

// ---------- 주일 계획 (설교 + 예배 순서 담당) ----------
// 기도는 선생님, 특송·헌금은 반(그 반 담임·보조가 준비)
const ROLES = [['prayer_by', '기도'], ['special_class', '특송'], ['offering_class', '헌금']];
const isClassKey = k => k.endsWith('_class');
const classWho = cid => cid ? (myClassIds().includes(cid) ? `<b class="me-duty">${esc(className(cid))}</b>` : esc(className(cid))) : '<span class="sub">미정</span>';
const dutyMine = s => !!s && (['prayer_by', 'activity_by'].some(k => s[k] === S.me.id) || ['special_class', 'offering_class'].some(k => s[k] && myClassIds().includes(s[k])));
function sundayCard(day, s, label, full, after) {
  const can = true; // 예배 정보는 승인된 모든 선생님이 수정
  const fn = after === viewHome ? 'viewHome' : 'viewCal';
  const who = id => id ? (id === S.me.id ? `<b class="me-duty">${esc(teacherName(id))} T</b>` : esc(teacherName(id)) + ' T') : '<span class="sub">미정</span>';
  const roles = s ? ROLES.map(([k, l]) => [l, isClassKey(k) ? classWho(s[k]) : who(s[k])]) : [];
  const act = s && (s.activity || s.activity_by) ? `<div class="act-row"><span class="sub">활동</span><span class="grow">${s.activity ? esc(s.activity) : '<span class="sub">미정</span>'}</span>${s.activity_by ? `<span class="tag">${who(s.activity_by)}</span>` : ''}</div>` : '';
  return `<div class="card"><div class="row between"><h3>📖 ${label} · ${fmtDate(day)}</h3>${can ? `<button class="btn ghost sm" onclick="openSermon('${day}', ${fn})">${s ? '수정' : '입력'}</button>` : ''}</div>
    ${s && s.title ? `<div class="big" style="font-size:${full ? 18 : 16}px">${esc(s.title)}</div>
      ${s.scripture ? `<div class="sub" style="margin:4px 0 6px">본문 ${esc(s.scripture)}</div>` : ''}
      ${full && s.memory_verse ? `<div class="verse">핵심구절 · ${esc(s.memory_verse)}</div>` : ''}
      ${full && s.summary ? `<p style="white-space:pre-wrap;margin:8px 0 0;font-size:14px">${esc(s.summary)}</p>` : ''}` : '<div class="empty">아직 설교가 올라오지 않았어요</div>'}
    ${roles.length ? `<div class="roles">${roles.map(([l, v]) => `<div><div class="sub">${l}</div><div>${v}</div></div>`).join('')}</div>${act}` : ''}</div>`;
}
async function openSermon(sun, after = viewHome) {
  const { data: s0 } = await sb.from('sundays').select('*').eq('sunday', sun).maybeSingle();
  const s = s0 || {};
  const pickClass = k => `<select id="sm-${k}"><option value="">미정</option>${S.classes.map(c => `<option value="${c.id}" ${s[k] === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>`;
  const pick = (k) => `<select id="sm-${k}"><option value="">미정</option>${S.teachers.filter(t => t.approved).map(t => `<option value="${t.id}" ${s[k] === t.id ? 'selected' : ''}>${esc(t.name)} T</option>`).join('')}</select>`;
  modal(`${fmtDate(sun)} 주일 계획`, `<div class="stack">
    <h3 style="margin:4px 0 0">설교</h3>
    <input id="sm-title" placeholder="설교 제목" value="${esc(s.title)}">
    <input id="sm-scr" placeholder="본문 (예: 마가복음 10:13-16)" value="${esc(s.scripture)}">
    <input id="sm-verse" placeholder="핵심구절" value="${esc(s.memory_verse)}">
    <textarea id="sm-sum" placeholder="설교 요약, 반별 활동에 참고할 내용">${esc(s.summary)}</textarea>
    <h3 style="margin:8px 0 0">예배 순서 담당</h3>
    ${ROLES.map(([k, l]) => `<label class="row"><span style="width:56px" class="sub">${l}</span>${isClassKey(k) ? pickClass(k) : pick(k)}</label>`).join('')}
    <div class="sub">특송·헌금은 반을 고르면 그 반 담임·보조 선생님께 알림이 가요.</div>
    <label class="row"><span style="width:56px" class="sub">활동</span><input id="sm-activity" placeholder="예: 성탄 카드 만들기" value="${esc(s.activity)}"></label>
    <label class="row"><span style="width:56px" class="sub">활동 담당</span>${pick('activity_by')}</label>
    <button class="btn" style="width:100%" id="sm-save">저장</button></div>`);
  document.getElementById('sm-save').onclick = async () => {
    const row = { sunday: sun, title: val('sm-title'), scripture: val('sm-scr'), memory_verse: val('sm-verse'), summary: val('sm-sum'), activity: val('sm-activity') || null, updated_by: S.me.id, updated_at: new Date().toISOString() };
    ['prayer_by', 'activity_by'].forEach(k => row[k] = val('sm-' + k) || null);
    ['special_class', 'offering_class'].forEach(k => row[k] = +val('sm-' + k) || null);
    row.special_by = null; row.offering_by = null;
    await q(sb.from('sundays').upsert(row), '저장했어요');
    closeModal(true); after();
  };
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
  const v = await askForm(`${childById(childId)?.name} 연락 기록`, [{ id: 'memo', label: '메모 (선택)', placeholder: '예: 감기로 쉬는 중, 다음 주 온대요' }], '연락함으로 표시');
  if (!v) return;
  await q(sb.from('absence_contacts').insert({ child_id: childId, memo: v.memo || null, created_by: S.me.id }), '연락했다고 표시했어요');
  viewHome();
}
async function undoContact(id) {
  if (!await askDelete('연락 표시를 취소할까요?', '', '취소하기')) return;
  await q(sb.from('absence_contacts').delete().eq('id', id), '취소했어요');
  viewHome();
}

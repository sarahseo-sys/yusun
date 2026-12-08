// 월간 보고 (관리 탭, 관리자만): 한 달 출석 요약 + 최근 6개월 추이 + 엑셀 내려받기
// 재적은 '지금 명단' 기준이에요. 출석을 한 번이라도 기록한 주일만 '예배한 주일'로 세요.
let rptMonth = null; // 'YYYY-MM'
const monthShift = (m, n) => { const d = new Date(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1); return ymd(d).slice(0, 7); };
const monthEnd = m => ymd(new Date(+m.slice(0, 4), +m.slice(5, 7), 0));
async function buildReport(m) {
  const from = monthShift(m, -5) + '-01', to = monthEnd(m);
  const att = []; for (let f = 0; ; f += 1000) { const { data } = await sb.from('attendance').select('child_id,sunday,status').gte('sunday', from).lte('sunday', to).range(f, f + 999); att.push(...(data || [])); if (!data || data.length < 1000) break; }
  const kids = S.children, present = att.filter(a => a.status === 'present' || a.status === 'late');
  const sundaysOf = mm => [...new Set(att.filter(a => a.sunday.slice(0, 7) === mm).map(a => a.sunday))].sort();
  const countOn = (day, ids) => present.filter(a => a.sunday === day && (!ids || ids.has(a.child_id))).length;
  const days = sundaysOf(m).map(d => ({ day: d, n: countOn(d) }));
  const classes = S.classes.map(c => { const ids = new Set(kids.filter(k => k.class_id === c.id).map(k => k.id)); const per = days.map(d => countOn(d.day, ids)); return { name: c.name, total: ids.size, avg: days.length ? per.reduce((x, y) => x + y, 0) / days.length : 0 }; });
  const trend = [-5, -4, -3, -2, -1, 0].map(i => { const mm = monthShift(m, i), ds = sundaysOf(mm); return { m: mm, avg: ds.length ? ds.reduce((s, d) => s + countOn(d), 0) / ds.length : null }; });
  const { data: ev } = await sb.from('events').select('title,day,end_day').gte('day', m + '-01').lte('day', to).order('day');
  const perKid = kids.map(k => ({ name: k.name, cls: className(k.class_id), marks: days.map(d => present.some(a => a.child_id === k.id && a.sunday === d.day)) }));
  return { m, total: kids.length, days, classes, trend, events: ev || [], perKid };
}
async function openMonthly(m) {
  rptMonth = m || rptMonth || ymd(new Date()).slice(0, 7);
  const r = await buildReport(rptMonth);
  const avg = r.days.length ? r.days.reduce((s, d) => s + d.n, 0) / r.days.length : 0, top = Math.max(1, ...r.trend.map(t => t.avg || 0));
  const md = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
  modal('월간 보고', `<div class="card row between"><button class="btn ghost sm" id="rp-prev">◀</button><div class="name">${+rptMonth.slice(0, 4)}년 ${+rptMonth.slice(5, 7)}월</div><button class="btn ghost sm" id="rp-next" ${rptMonth >= ymd(new Date()).slice(0, 7) ? 'disabled' : ''}>▶</button></div>
    <div class="card"><h3>출석 요약</h3>${r.days.length ? `<div class="sub" style="margin-bottom:6px">평균 ${avg.toFixed(1)}명 / 재적 ${r.total}명 (지금 명단 기준)</div>${r.days.map(d => `<div class="list-item"><span class="grow">${md(d.day)} 주일</span><b>${d.n}/${r.total}명</b></div>`).join('')}` : '<div class="empty">이 달에 기록된 출석이 없어요</div>'}</div>
    <div class="card"><h3>반별 평균 출석</h3>${r.classes.map(c => `<div class="list-item"><span class="grow">${esc(c.name)}</span><b>${c.avg.toFixed(1)}/${c.total}명</b></div>`).join('')}</div>
    <div class="card"><h3>최근 6개월 평균 출석</h3>${r.trend.map(t => `<div class="row" style="gap:8px;margin:4px 0"><span class="sub" style="width:34px">${+t.m.slice(5, 7)}월</span><div class="grow" style="background:var(--bg-neutral,#eee);border-radius:6px;height:14px"><div style="width:${t.avg ? Math.round(t.avg / top * 100) : 0}%;background:var(--accent);height:14px;border-radius:6px"></div></div><b style="width:42px;text-align:right;font-size:13px">${t.avg == null ? '-' : t.avg.toFixed(1)}</b></div>`).join('')}</div>
    <div class="card"><h3>이달 행사</h3>${r.events.length ? r.events.map(e => `<div class="list-item"><span class="grow">${esc(e.title)}</span><span class="sub">${md(e.day)}${e.end_day && e.end_day !== e.day ? '~' + md(e.end_day) : ''}</span></div>`).join('') : '<div class="empty">등록된 행사가 없어요</div>'}</div>
    <button class="btn" style="width:100%" id="rp-xlsx">엑셀로 받기</button>`);
  document.getElementById('rp-prev').onclick = () => openMonthly(monthShift(rptMonth, -1));
  document.getElementById('rp-next').onclick = () => openMonthly(monthShift(rptMonth, 1));
  document.getElementById('rp-xlsx').onclick = () => reportXlsx(r);
}
async function reportXlsx(r) {
  if (!window.XLSX) { await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
  const wb = XLSX.utils.book_new(), add = (n, rows) => XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.length ? rows : [{ 안내: '내용 없음' }]), n);
  add('주일별 출석', r.days.map(d => ({ 주일: d.day, 출석: d.n, 재적: r.total })));
  add('반별 평균', r.classes.map(c => ({ 반: c.name, 평균출석: +c.avg.toFixed(1), 재적: c.total })));
  add('아이별 출석', r.perKid.map(k => Object.assign({ 이름: k.name, 반: k.cls }, ...r.days.map((d, i) => ({ [d.day]: k.marks[i] ? 'O' : '' })), { 출석횟수: k.marks.filter(Boolean).length })));
  add('행사', r.events.map(e => ({ 행사: e.title, 시작: e.day, 끝: e.end_day || '' })));
  add('6개월 추이', r.trend.map(t => ({ 월: t.m, 평균출석: t.avg == null ? '' : +t.avg.toFixed(1) })));
  XLSX.writeFile(wb, `유치부_월간보고_${r.m}.xlsx`);
}

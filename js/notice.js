// ---------- 팝업 공지 ----------
// 관리자가 올린 공지는 선생님이 접속하면 팝업으로 뜨고, '확인'을 눌러야 닫혀요. 관리자는 안 읽은 선생님을 볼 수 있어요.
let noticeChecking = false;
async function checkNoticePopup() {
  if (noticeChecking || document.getElementById('notice-pop')) return;
  noticeChecking = true;
  try {
    const [n, r] = await Promise.all([
      sb.from('notices').select('*').order('created_at'),
      sb.from('notice_reads').select('notice_id').eq('teacher_id', S.me.id),
    ]);
    const read = new Set((r.data || []).map(x => x.notice_id));
    const next = (n.data || []).find(x => !read.has(x.id) && x.created_by !== S.me.id);
    if (next) showNoticePopup(next); else checkBirthdayPopup();
  } finally { noticeChecking = false; }
}
// 본문 중 `[이미지:경로]` 단독 줄을 안전한 이미지 태그로 변환해요.
function renderNoticeBody(text) {
  return String(text || '').split('\n').map(line => {
    const m = line.trim().match(/^\[이미지:((?:\/?assets\/|https:\/\/)[^\]]+)\]$/);
    if (m) {
      const src = esc(m[1].trim());
      return `<img src="${src}" alt="공지 이미지" loading="lazy" style="width:100%;height:auto;border-radius:12px;display:block;margin:8px 0;cursor:zoom-in" onclick="window.open(this.src,'_blank')">`;
    }
    return esc(line);
  }).join('\n');
}
function showNoticePopup(x) {
  const bg = document.createElement('div'); bg.className = 'confirm-bg'; bg.id = 'notice-pop';
  bg.innerHTML = `<div class="confirm" style="max-width:420px;width:92vw"><div class="sub">📢 공지 · ${esc(teacherName(x.created_by))} · ${fmtTime(x.created_at)}</div>
    <h3 style="color:var(--ink);font-size:18px;margin:6px 0 10px">${esc(x.title)}</h3>
    <div style="white-space:pre-wrap;font-size:15px;max-height:68vh;overflow-y:auto">${renderNoticeBody(x.body || '')}</div>
    <button class="btn" style="width:100%;margin-top:16px" id="np-ok">확인</button></div>`;
  document.body.appendChild(bg);
  bg.querySelector('#np-ok').onclick = async () => {
    await sb.from('notice_reads').insert({ notice_id: x.id, teacher_id: S.me.id });
    bg.remove(); checkNoticePopup();
  };
}
// ---------- 생일 입력 안내 팝업 ----------
// 생일을 아직 안 적은 선생님께 접속할 때 한 번 띄워요. '나중에'를 누르면 7일 동안 안 떠요.
const BD_SNOOZE_MS = 7 * 24 * 3600 * 1000;
function checkBirthdayPopup() {
  if (!S.me || !S.me.approved || document.getElementById('bd-pop') || document.getElementById('notice-pop')) return;
  if (S.me.birth_month) return checkPushPopup();
  try { const t = +localStorage.getItem('kt-bd-snooze-' + S.me.id); if (t && Date.now() - t < BD_SNOOZE_MS) return checkPushPopup(); } catch (e) {}
  const bg = document.createElement('div'); bg.className = 'confirm-bg'; bg.id = 'bd-pop';
  const opt = (n, u) => Array.from({ length: n }, (_, i) => `<option value="${i + 1}">${i + 1}${u}</option>`).join('');
  bg.innerHTML = `<div class="confirm" style="max-width:380px"><div class="sub">🎂 생일을 알려 주세요</div>
    <h3 style="color:var(--ink);font-size:18px;margin:6px 0 8px">${esc(S.me.name)} 선생님 생일이 비어 있어요</h3>
    <div style="font-size:15px;margin-bottom:12px">선생님들 생일을 함께 챙기려고 해요. 월·일만 고르면 돼요. 나중에 마이페이지에서 바꾸거나 지울 수 있어요.</div>
    <div class="row" style="margin-bottom:8px"><select id="bdp-m" class="grow" aria-label="월"><option value="">월</option>${opt(12, '월')}</select><select id="bdp-d" class="grow" aria-label="일"><option value="">일</option>${opt(31, '일')}</select></div>
    <label class="row" style="gap:6px;margin-bottom:6px"><input type="checkbox" id="bdp-lunar" style="width:20px;height:20px">음력 생일 <span class="sub">(양력으로 바꿔 보여줘요)</span></label>
    <div class="sub" id="bdp-preview" style="color:var(--accent);font-weight:600;min-height:18px;margin-bottom:10px"></div>
    <button class="btn" style="width:100%" id="bdp-save">저장</button>
    <button class="btn ghost" style="width:100%;margin-top:8px" id="bdp-later">나중에</button></div>`;
  document.body.appendChild(bg);
  const bdL = bg.querySelector('#bdp-lunar'), bdPrev = bg.querySelector('#bdp-preview');
  const bdPreview = () => {
    const m = +bg.querySelector('#bdp-m').value || 0, d = +bg.querySelector('#bdp-d').value || 0;
    bdPrev.textContent = bdL.checked ? (LunarK.lunarPreview(m, d) || (m && !d ? '일까지 고르면 양력 날짜를 보여줘요' : '')) : '';
  };
  bg.querySelector('#bdp-m').onchange = bdPreview; bg.querySelector('#bdp-d').onchange = bdPreview; bdL.onchange = bdPreview;
  bg.querySelector('#bdp-later').onclick = () => { try { localStorage.setItem('kt-bd-snooze-' + S.me.id, String(Date.now())); } catch (e) {} bg.remove(); };
  bg.querySelector('#bdp-save').onclick = async () => {
    const m = +bg.querySelector('#bdp-m').value, d = +bg.querySelector('#bdp-d').value, lunar = bdL.checked;
    if (!m || !d) return toast('월과 일을 모두 골라 주세요');
    if (lunar && d > 30) return toast('음력은 29일 또는 30일까지예요');
    if (!lunar && d > new Date(2024, m, 0).getDate()) return toast('날짜가 올바르지 않아요');
    const hasCol = 'birth_lunar' in S.me;
    const { error } = await sb.rpc('update_my_birthday', hasCol ? { m, d, lunar } : { m, d });
    if (error) return toast(errKo(error), 4000);
    S.me.birth_month = m; S.me.birth_day = d; if (hasCol) S.me.birth_lunar = lunar;
    const t = S.teachers.find(x => x.id === S.me.id); if (t) Object.assign(t, { birth_month: m, birth_day: d, ...(hasCol ? { birth_lunar: lunar } : {}) });
    bg.remove(); toast(`생일을 ${lunar ? '음력 ' : ''}${m}월 ${d}일로 저장했어요`); render();
  };
}
// ---------- 알림 켜기 안내 팝업 ----------
// 어느 기기에서도 알림을 켜지 않은 선생님께 접속할 때 띄워요. '나중에'를 누르면 7일 동안 안 떠요.
// 공지·생일 팝업이 먼저이고, 한 번 접속에 한 번만 떠요.
let pushAsked = null;
async function checkPushPopup() {
  const busy = () => document.querySelector('#notice-pop, #bd-pop, #push-pop');
  if (!S.me || !S.me.approved || pushAsked === S.me.id || busy()) return;
  const id = S.me.id, key = 'kt-push-snooze-' + id;
  try { const t = +localStorage.getItem(key); if (t && Date.now() - t < BD_SNOOZE_MS) return; } catch (e) {}
  const { data, error } = await sb.from('push_subs').select('endpoint').eq('user_id', id).limit(1);
  if (error || data.length || !S.me || S.me.id !== id || pushAsked === id || busy()) return;
  pushAsked = id;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const can = pushSupported();
  const denied = can && Notification.permission === 'denied';
  const text = !can
    ? (ios ? '아이폰은 사파리 공유 버튼 → "홈 화면에 추가"로 앱을 설치한 뒤, 설치한 앱에서 알림을 켤 수 있어요.' : '이 브라우저에서는 알림을 켤 수 없어요. 크롬이나 설치한 앱에서 열어 주세요.')
    : denied ? '이 기기에서 알림이 차단돼 있어요. 허용하는 방법을 알려드릴게요.'
    : '그 주에 맡은 일(기도·특송·헌금·활동)이 있으면 정한 요일·시간에 알려드려요.';
  const bg = document.createElement('div'); bg.className = 'confirm-bg'; bg.id = 'push-pop';
  bg.innerHTML = `<div class="confirm" style="max-width:380px"><div class="sub">🔔 알림 받기</div>
    <h3 style="color:var(--ink);font-size:18px;margin:6px 0 8px">아직 알림이 꺼져 있어요</h3>
    <div style="font-size:15px;margin-bottom:12px">${text}</div>
    ${can ? `<button class="btn" style="width:100%" id="pp-on">${denied ? '허용 방법 보기' : '알림 켜기'}</button>` : ''}
    <button class="btn ghost" style="width:100%;margin-top:8px" id="pp-later">나중에</button></div>`;
  document.body.appendChild(bg);
  bg.querySelector('#pp-later').onclick = () => { try { localStorage.setItem(key, String(Date.now())); } catch (e) {} bg.remove(); };
  const on = bg.querySelector('#pp-on');
  if (on) on.onclick = () => { bg.remove(); denied ? showNotifGuide() : pushOn(); };
}
async function loadNoticeAdmin() {
  const box = document.getElementById('notice-admin'); if (!box) return;
  const [n, r] = await Promise.all([
    sb.from('notices').select('*').order('created_at', { ascending: false }).limit(30),
    sb.from('notice_reads').select('*'),
  ]);
  S.notices = n.data || []; S.reads = r.data || [];
  const others = S.teachers.filter(t => t.approved);
  box.innerHTML = S.notices.length ? S.notices.map(x => {
    const rd = S.reads.filter(y => y.notice_id === x.id).length + 1; // 쓴 사람은 읽은 것으로
    return `<div class="list-item" onclick="openNoticeStatus('${x.id}')"><div class="grow"><div class="name">${esc(x.title)}</div><div class="sub">${fmtTime(x.created_at)} · 확인 ${Math.min(rd, others.length)}/${others.length}</div></div><span class="sub">›</span></div>`;
  }).join('') : '<div class="empty">올린 공지가 없어요. 공지를 올리면 선생님들이 접속할 때 팝업으로 떠요.</div>';
}
function openNoticeStatus(id) {
  const x = S.notices.find(n => n.id === id);
  const readers = new Set(S.reads.filter(r => r.notice_id === id).map(r => r.teacher_id)); readers.add(x.created_by);
  const all = S.teachers.filter(t => t.approved);
  const yes = all.filter(t => readers.has(t.id)), no = all.filter(t => !readers.has(t.id));
  modal(esc(x.title), `<div class="card"><div style="white-space:pre-wrap">${renderNoticeBody(x.body || '')}</div><div class="sub" style="margin-top:10px">${fmtTime(x.created_at)} 올림</div></div>
    <div class="card"><h3>아직 확인 안 한 선생님 ${no.length}</h3>${no.length ? no.map(t => `<span class="tag warn" style="font-size:13px;padding:4px 10px;margin:2px">${esc(t.name)}</span>`).join('') : '<div class="empty">모두 확인했어요</div>'}</div>
    <div class="card"><h3>확인한 선생님 ${yes.length}</h3>${yes.map(t => `<span class="tag" style="font-size:13px;padding:4px 10px;margin:2px">${esc(t.name)}</span>`).join('')}</div>
    <div class="grid2"><button class="btn ghost" id="nd-edit">공지 수정</button><button class="btn warn" id="nd-del">공지 삭제</button></div>`, viewAdmin);
  document.getElementById('nd-edit').onclick = () => openNotice(id);
  document.getElementById('nd-del').onclick = async () => {
    if (!await askDelete('이 공지를 삭제할까요?', x.title)) return;
    await q(sb.from('notices').delete().eq('id', id), '삭제했어요'); closeModal();
  };
}
function openNotice(id) {
  const x = id ? S.notices.find(n => n.id === id) : null;
  modal(x ? '공지 수정' : '공지 올리기', `<div class="stack"><input id="nt-title" placeholder="제목" value="${esc(x?.title)}"><textarea id="nt-body" placeholder="내용" style="min-height:140px">${esc(x?.body || '')}</textarea>
    <div class="sub">${x ? '고쳐도 팝업이 다시 뜨지 않아요. 이미 확인한 선생님도 공지 내용은 바뀐 대로 보여요.' : "올리면 다른 선생님들이 다음에 접속할 때 팝업으로 떠요. 댓글이 달리면 알림이 와요."}</div>
    <button class="btn" style="width:100%" id="nt-save">${x ? '저장' : '올리기'}</button></div>`);
  document.getElementById('nt-save').onclick = async () => {
    if (!val('nt-title')) return toast('제목을 적어주세요');
    if (x) await q(sb.from('notices').update({ title: val('nt-title'), body: val('nt-body') }).eq('id', x.id), '공지를 고쳤어요');
    else await q(sb.from('notices').insert({ title: val('nt-title'), body: val('nt-body'), created_by: S.me.id }), '공지를 올렸어요');
    closeModal(true); refreshHere();
  };
}

// ---------- 공지 게시판 (모든 선생님이 쓰고 댓글 달기) ----------
// 홈에 공지 카드를 붙이고, 누르면 내용과 댓글을 봐요. 글쓴이(또는 관리자)만 고치고 지울 수 있어요.
const canEditNotice = x => !!x && (x.created_by === S.me.id || isAdmin());
const refreshHere = () => { const f = S.tab === 'admin' ? 'viewAdmin' : S.tab === 'together' ? 'viewTogether' : 'viewHome'; return window[f](); };
let noticeRows = [], noticeReadSet = new Set(), noticeCount = {};
async function fetchNoticeBoard() {
  const [n, r, c] = await Promise.all([
    sb.from('notices').select('*').order('created_at', { ascending: false }).limit(30),
    sb.from('notice_reads').select('notice_id').eq('teacher_id', S.me.id),
    sb.from('notice_comments').select('notice_id'),
  ]);
  noticeRows = n.data || []; S.notices = noticeRows;
  noticeReadSet = new Set((r.data || []).map(x => x.notice_id));
  noticeCount = {}; (c.data || []).forEach(x => { noticeCount[x.notice_id] = (noticeCount[x.notice_id] || 0) + 1; });
}
const noticeRow = x => {
  const unread = x.created_by !== S.me.id && !noticeReadSet.has(x.id);
  const cm = noticeCount[x.id] ? ` · 💬 ${noticeCount[x.id]}` : '';
  return `<div class="list-item" onclick="openNoticeView('${x.id}')"><div class="grow"><div class="name">${unread ? '' : ''}${esc(x.title)}${unread ? ' <span class="tag ok" style="font-size:11px">새 글</span>' : ''}</div><div class="sub">${esc(teacherName(x.created_by))} T · ${fmtTime(x.created_at)}${cm}</div></div><span class="sub">›</span></div>`;
};
const viewHomeNoticeBase = viewHome;
viewHome = async function () {
  await viewHomeNoticeBase();
  if (S.tab !== 'home') return;
  await fetchNoticeBoard();
  if (S.tab !== 'home') return;
  document.getElementById('notice-card')?.remove();
  const anchor = document.getElementById('fold-card');
  if (!anchor || !noticeRows.length) return; // 글이 없으면 카드를 숨겨요
  const el = document.createElement('div'); el.className = 'card'; el.id = 'notice-card';
  const isNew = x => x.created_by !== S.me.id && !noticeReadSet.has(x.id);
  const shown = [...noticeRows.filter(isNew), ...noticeRows.filter(x => !isNew(x))].slice(0, 3);
  el.innerHTML = `<div class="row between"><h3>📢 공지·나눔</h3><button class="btn ghost sm" id="nc-new">+ 쓰기</button></div>
    ${shown.length ? shown.map(noticeRow).join('') : '<div class="empty">아직 공지가 없어요. 예배 준비물이나 진행 상황을 나눠 보세요.</div>'}
    ${noticeRows.length > shown.length ? '<button class="cancel-link" id="nc-more">지난 공지 모두 보기 ›</button>' : ''}`;
  anchor.before(el);
  document.getElementById('nc-new').onclick = () => openNotice();
  const more = document.getElementById('nc-more'); if (more) more.onclick = () => openNoticeList();
};
function openNoticeList() {
  modal('📢 공지·나눔', `<div class="card">${noticeRows.map(noticeRow).join('') || '<div class="empty">공지가 없어요</div>'}</div>`);
}
async function openNoticeView(id) {
  const x = noticeRows.find(n => n.id === id) || S.notices.find(n => n.id === id);
  if (!x) return;
  const mineOrAdmin = canEditNotice(x);
  const [{ data }, rd] = await Promise.all([
    sb.from('notice_comments').select('*').eq('notice_id', id).order('created_at'),
    mineOrAdmin ? sb.from('notice_reads').select('teacher_id').eq('notice_id', id) : Promise.resolve({ data: [] }),
  ]);
  const cs = data || [];
  const readerIds = new Set((rd.data || []).map(r => r.teacher_id)); readerIds.add(x.created_by);
  const everyone = S.teachers.filter(t => t.approved), seen = everyone.filter(t => readerIds.has(t.id));
  noticeCount[id] = cs.length;
  if (x.created_by !== S.me.id && !noticeReadSet.has(id)) { noticeReadSet.add(id); sb.from('notice_reads').insert({ notice_id: id, teacher_id: S.me.id }).then(() => {}); }
  const draw = list => list.length ? list.map(c => `<div class="list-item"><div class="grow"><div class="sub"><b>${esc(teacherName(c.author_id))} T</b> · ${fmtTime(c.created_at)}</div><div style="white-space:pre-wrap">${esc(c.body)}</div></div>${c.author_id === S.me.id || isAdmin() ? moreBtn('', `delNoticeComment('${c.id}')`) : ''}</div>`).join('') : '<div class="empty">아직 댓글이 없어요</div>';
  modal(esc(x.title), `<div class="card"><div class="sub">${esc(teacherName(x.created_by))} T · ${fmtTime(x.created_at)}</div><div style="white-space:pre-wrap;margin-top:8px">${renderNoticeBody(x.body || '')}</div>
      ${mineOrAdmin ? `<button class="link-btn" id="nv-reads" style="margin-top:8px">확인 ${seen.length}/${everyone.length}명 ›</button>` : ''}
      ${canEditNotice(x) ? '<div class="grid2" style="margin-top:12px"><button class="btn ghost sm" id="nv-edit">수정</button><button class="btn warn sm" id="nv-del">삭제</button></div>' : ''}</div>
    <div class="card"><h3>댓글 <span id="nv-n">${cs.length}</span></h3><div id="nv-list">${draw(cs)}</div>
      <div class="row" style="gap:8px;margin-top:10px"><input id="nv-in" placeholder="댓글을 남겨요" maxlength="1000" style="flex:1"><button class="btn sm" id="nv-send" style="flex:none">등록</button></div></div>`, () => refreshHere());
  const reload = async () => {
    const r = await sb.from('notice_comments').select('*').eq('notice_id', id).order('created_at');
    const l = r.data || []; noticeCount[id] = l.length;
    document.getElementById('nv-list').innerHTML = draw(l); document.getElementById('nv-n').textContent = l.length;
  };
  window.delNoticeComment = async cid => {
    if (!await askDelete('댓글을 삭제할까요?', '')) return;
    await q(sb.from('notice_comments').delete().eq('id', cid), '삭제했어요'); reload();
  };
  document.getElementById('nv-send').onclick = async () => {
    const body = val('nv-in'); if (!body) return toast('내용을 적어주세요');
    await q(sb.from('notice_comments').insert({ notice_id: id, author_id: S.me.id, body }));
    document.getElementById('nv-in').value = ''; reload();
  };
  const rb = document.getElementById('nv-reads');
  if (rb) rb.onclick = () => { const no = everyone.filter(t => !readerIds.has(t.id)); const chip = (t, w) => `<span class="tag${w ? ' warn' : ''}" style="font-size:13px;padding:4px 10px;margin:2px">${esc(t.name)}</span>`;
    modal('공지 확인 현황', `<div class="card"><h3>아직 확인 안 한 선생님 ${no.length}</h3>${no.length ? no.map(t => chip(t, true)).join('') : '<div class="empty">모두 확인했어요</div>'}</div><div class="card"><h3>확인한 선생님 ${seen.length}</h3>${seen.map(t => chip(t)).join('')}</div>`); };
  const ed = document.getElementById('nv-edit'); if (ed) ed.onclick = () => openNotice(id);
  const del = document.getElementById('nv-del');
  if (del) del.onclick = async () => {
    if (!await askDelete('이 공지를 삭제할까요?', `${x.title}\n댓글도 함께 지워져요.`)) return;
    await q(sb.from('notices').delete().eq('id', id), '삭제했어요'); closeModal(true); refreshHere();
  };
}

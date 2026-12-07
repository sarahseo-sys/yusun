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
    if (next) showNoticePopup(next);
  } finally { noticeChecking = false; }
}
function showNoticePopup(x) {
  const bg = document.createElement('div'); bg.className = 'confirm-bg'; bg.id = 'notice-pop';
  bg.innerHTML = `<div class="confirm" style="max-width:380px"><div class="sub">📢 공지 · ${esc(teacherName(x.created_by))} · ${fmtTime(x.created_at)}</div>
    <h3 style="color:var(--ink);font-size:18px;margin:6px 0 10px">${esc(x.title)}</h3>
    <div style="white-space:pre-wrap;font-size:15px;max-height:50vh;overflow-y:auto">${esc(x.body || '')}</div>
    <button class="btn" style="width:100%;margin-top:16px" id="np-ok">확인</button></div>`;
  document.body.appendChild(bg);
  bg.querySelector('#np-ok').onclick = async () => {
    await sb.from('notice_reads').insert({ notice_id: x.id, teacher_id: S.me.id });
    bg.remove(); checkNoticePopup();
  };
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
  modal(esc(x.title), `<div class="card"><div style="white-space:pre-wrap">${esc(x.body || '')}</div><div class="sub" style="margin-top:10px">${fmtTime(x.created_at)} 올림</div></div>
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
  modal(x ? '공지 수정' : '팝업 공지 올리기', `<div class="stack"><input id="nt-title" placeholder="제목" value="${esc(x?.title)}"><textarea id="nt-body" placeholder="내용" style="min-height:140px">${esc(x?.body || '')}</textarea>
    <div class="sub">${x ? '고쳐도 팝업이 다시 뜨지 않아요. 이미 확인한 선생님도 공지 내용은 바뀐 대로 보여요.' : "올리면 선생님들이 다음에 접속할 때 팝업으로 떠요. '확인'을 눌러야 닫혀요."}</div>
    <button class="btn" style="width:100%" id="nt-save">${x ? '저장' : '올리기'}</button></div>`);
  document.getElementById('nt-save').onclick = async () => {
    if (!val('nt-title')) return toast('제목을 적어주세요');
    if (x) await q(sb.from('notices').update({ title: val('nt-title'), body: val('nt-body') }).eq('id', x.id), '공지를 고쳤어요');
    else await q(sb.from('notices').insert({ title: val('nt-title'), body: val('nt-body'), created_by: S.me.id }), '공지를 올렸어요');
    closeModal(true); viewAdmin();
  };
}

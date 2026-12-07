// ---------- 반별 기도제목 모아보기 ----------
// 홈 화면에 카드 하나를 붙이고, 누르면 반별·아이별로 모아서 보여줘요. 응답 체크는 아이 카드에서.
let prayerRows = [];
let prayerMode = 'open'; // open = 응답 안 된 것만, all = 최근 4주 전체
const fetchPrayers = async () => (await sb.from('prayer_requests').select('id,child_id,content,answered,created_at').order('created_at', { ascending: false })).data || [];

const viewHomeBase = viewHome;
viewHome = async function () {
  await viewHomeBase();
  if (S.tab !== 'home') return;
  prayerRows = await fetchPrayers();
  const n = prayerRows.filter(p => !p.answered && childById(p.child_id)).length;
  const anchor = [...view().querySelectorAll('.card')].find(c => c.querySelector('h3')?.textContent.includes('🧺'));
  // 응답 기다리는 기도제목이 없으면 카드를 띄우지 않음 (교사 탭 바로가기에서 언제든 볼 수 있음)
  if (!n || !anchor || document.getElementById('pray-card')) return;
  const el = document.createElement('button');
  el.className = 'card pray-card'; el.id = 'pray-card';
  el.innerHTML = `<div class="grow"><div class="name">🙏 반별 기도제목</div><div class="sub">응답 기다리는 기도제목 · 눌러서 모아보기</div></div><b>${n}건 ›</b>`;
  el.onclick = () => openPrayers();
  anchor.before(el);
};

function prayerGroups() {
  const since = new Date(Date.now() - 28 * 864e5).toISOString();
  const rows = prayerRows.filter(p => childById(p.child_id) && (prayerMode === 'open' ? !p.answered : p.created_at >= since));
  return [...S.classes].sort((a, b) => a.sort - b.sort).map(cl => {
    const kids = S.children.filter(c => c.class_id === cl.id).map(c => ({ c, ps: rows.filter(p => p.child_id === c.id) })).filter(x => x.ps.length);
    return { cl, kids, total: kids.reduce((s, x) => s + x.ps.length, 0) };
  }).filter(g => g.total);
}
async function openPrayers(mode) {
  if (mode) prayerMode = mode; else prayerRows = await fetchPrayers();
  const groups = prayerGroups();
  modal('🙏 반별 기도제목', `
    <div class="row between" style="gap:6px;flex-wrap:wrap"><div class="chips" style="margin:0"><button class="chip ${prayerMode === 'open' ? 'on' : ''}" onclick="openPrayers('open')">응답 안 된 것만</button><button class="chip ${prayerMode === 'all' ? 'on' : ''}" onclick="openPrayers('all')">최근 4주 전체</button></div>
      ${groups.length ? '<button class="btn ghost sm" style="flex:none" onclick="copyPrayers()">📋 카톡용 복사</button>' : ''}</div>
    <div style="height:10px"></div>
    ${groups.length ? groups.map(g => `<div class="card"><h3>${esc(g.cl.name)} <span class="sub">${g.total}건</span></h3>
      ${g.kids.map(x => `<div class="name" onclick="openChild('${x.c.id}')" style="margin:8px 0 2px;cursor:pointer">${esc(x.c.name)} <span class="sub">›</span></div>
        ${x.ps.map(p => `<div class="list-item"><div class="grow"><span class="${p.answered ? 'muted-line' : ''}">${esc(p.content)}</span><div class="sub">${fmtTime(p.created_at)}${p.answered ? ' · 응답됨' : ''}</div></div></div>`).join('')}`).join('')}</div>`).join('')
    : `<div class="empty">${prayerMode === 'open' ? '응답을 기다리는 기도제목이 없어요' : '최근 4주 동안 올라온 기도제목이 없어요'}</div>`}
    <div class="sub">아이 이름을 누르면 그 아이 카드로 가서 응답 체크를 할 수 있어요.</div>`);
}
// 교사 단톡방에 붙여넣기 좋게 글로 만들어 복사
async function copyPrayers() {
  const t = new Date();
  const text = [`🙏 유치부 기도제목 (${t.getMonth() + 1}/${t.getDate()})`, ...prayerGroups().map(g =>
    `\n[${g.cl.name}]\n` + g.kids.map(x => x.ps.map(p => `· ${x.c.name}: ${p.content}${p.answered ? ' (응답됨🙌)' : ''}`).join('\n')).join('\n'))].join('\n');
  try { await navigator.clipboard.writeText(text); toast('복사했어요. 카톡에 붙여넣기 하세요'); }
  catch (e) { await askForm('아래 글을 길게 눌러 복사하세요', [{ id: 'txt', type: 'textarea', value: text, rows: 220 }], '닫기'); }
}

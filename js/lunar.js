// 음력↔양력 변환 (한국천문연구원 달력자료 기준 비트마스크 표, 1950~2050년)
// 외부 요청 없이 브라우저·Node 모두에서 동작해요.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LunarK = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const BASE_YEAR = 1950;
  const ANCHOR = Date.UTC(1950, 1, 17); // 음력 1950-01-01 = 양력 1950-02-17
  const DAY = 86400000;
  // 각 해 비트마스크: 월 작은/큰 달(0~11번째 비트), 윤달(12~15), 윤달 큰달(16), 1년 일수(17~24)
  const INFO = [
    0x82c40b4a, 0x82c60b55, 0xc3015555, 0x82c604db, 0x82c4025b, 0x83013857, 0xc2c4052b, 0x83008a9b,
    0x82c40695, 0x82c406aa, 0xc3006aea, 0x82c60ab5, 0x82c404b6, 0x83004aae, 0xc2c60a57, 0x82c40527,
    0x82fe3726, 0x82c60d95, 0xc30076b5, 0x82c4056a, 0x82c609ad, 0x830054dd, 0xc2c404ae, 0x82c40a4e,
    0x83004d4d, 0x82c40d25, 0xc3008d59, 0x82c40b54, 0x82c60d6a, 0x8301695a, 0xc2c6095b, 0x82c4049b,
    0x83004a9b, 0x82c40a4b, 0xc300ab27, 0x82c406a5, 0x82c406d4, 0x83026b75, 0xc2c402b6, 0x82c6095b,
    0x830054b7, 0x82c40497, 0xc2c4064b, 0x82fe374a, 0x82c60ea5, 0x830086d9, 0xc2c605ad, 0x82c402b6,
    0x8300596e, 0x82c4092e, 0xc2c40c96, 0x83004e95, 0x82c40d4a, 0x82c60da5, 0xc3002755, 0x82c4056c,
    0x83027abb, 0x82c4025d, 0xc2c4092d, 0x83005cab, 0x82c40a95, 0x82c40b4a, 0xc3013b4a, 0x82c60b55,
    0x8300955d, 0x82c404ba, 0xc2c60a5b, 0x83005557, 0x82c4052b, 0x82c40a95, 0xc3004b95, 0x82c406aa,
    0x82c60ad5, 0x830026b5, 0xc2c404b6, 0x83006a6e, 0x82c60a57, 0x82c40527, 0xc2fe56a6, 0x82c60d93,
    0x82c405aa, 0x83003b6a, 0xc2c6096d, 0x8300b4af, 0x82c404ae, 0x82c40a4d, 0xc3016d0d, 0x82c40d25,
    0x82c40d52, 0x83005dd4, 0xc2c60b6a, 0x82c6096d, 0x8300255b, 0x82c4049b, 0xc3007a57, 0x82c40a4b,
    0x82c40b25, 0x83015b25, 0xc2c406d4, 0x82c60ada, 0x830138b6
  ];
  const pad2 = n => String(n).padStart(2, '0');
  const info = y => { const v = INFO[y - BASE_YEAR]; if (v === undefined) throw new Error('음력 변환 범위(1950~2050년)를 벗어났어요'); return v; };
  const leapMonth = y => (info(y) >> 12) & 15;
  const yearDays = y => (info(y) >> 17) & 0x1ff;
  const monthDays = (y, m, isLeap) => {
    const v = info(y);
    if (isLeap && leapMonth(y) === m) return ((v >> 16) & 1) ? 30 : 29;
    return ((v >> (12 - m)) & 1) ? 30 : 29;
  };
  function lunarAbs(y, m, d, isLeap) {
    let days = 0;
    for (let yy = BASE_YEAR; yy < y; yy++) days += yearDays(yy);
    const lm = leapMonth(y);
    for (let mm = 1; mm < m; mm++) {
      days += monthDays(y, mm, false);
      if (lm === mm) days += monthDays(y, mm, true);
    }
    if (isLeap && lm === m) days += monthDays(y, m, false);
    return days + d - 1;
  }
  // 음력 날짜 → 양력 날짜 {y, m, d}
  function lunarToSolar(y, m, d, isLeap = false) {
    y = Math.trunc(y); m = Math.trunc(m); d = Math.trunc(d);
    if (!(y >= BASE_YEAR && y <= 2050) || !(m >= 1 && m <= 12)) return null;
    const leap = !!isLeap && leapMonth(y) === m;
    if (!(d >= 1 && d <= monthDays(y, m, leap))) return null;
    const t = new Date(ANCHOR + lunarAbs(y, m, d, leap) * DAY);
    return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
  }
  // 양력 날짜 → 음력 날짜 {y, m, d, leap}
  function solarToLunar(y, m, d) {
    y = Math.trunc(y); m = Math.trunc(m); d = Math.trunc(d);
    const t = Date.UTC(y, m - 1, d);
    if (!isFinite(t) || new Date(t).getUTCMonth() !== m - 1) return null;
    let diff = Math.round((t - ANCHOR) / DAY);
    if (diff < 0) return null;
    let yy = BASE_YEAR;
    while (yy <= 2050 && diff >= yearDays(yy)) { diff -= yearDays(yy); yy++; }
    if (yy > 2050) return null;
    const lm = leapMonth(yy);
    for (let mm = 1; mm <= 12; mm++) {
      const len = monthDays(yy, mm, false);
      if (diff < len) return { y: yy, m: mm, d: diff + 1, leap: false };
      diff -= len;
      if (lm === mm) {
        const lenL = monthDays(yy, mm, true);
        if (diff < lenL) return { y: yy, m: mm, d: diff + 1, leap: true };
        diff -= lenL;
      }
    }
    return null;
  }
  // 음력 생일(월·일)이 '양력 year년'에 오는 양력 날짜 {y, m, d}
  // 그 해에 그 달이 29일까지면 30일 생일은 29일로, 윤달은 일반 달로 계산해요.
  function lunarBirthdaySolar(year, m, d) {
    year = Math.trunc(year); m = Math.trunc(m); d = Math.trunc(d);
    if (!year || !(m >= 1 && m <= 12) || !(d >= 1 && d <= 30)) return null;
    for (const ly of [year - 1, year]) {
      if (ly < BASE_YEAR || ly > 2050) continue;
      const dd = Math.min(d, monthDays(ly, m, false));
      const s = lunarToSolar(ly, m, dd, false);
      if (s && s.y === year) return s;
    }
    return null;
  }
  // 사람(선생님·아이)의 '양력 year년' 생일 {y, m, d}. 양력이면 birth_month/birth_day 그대로.
  function birthSolar(p, year) {
    if (!p || !p.birth_month) return null;
    if (p.birth_lunar) {
      if (!p.birth_day) return null;
      return lunarBirthdaySolar(year, p.birth_month, p.birth_day);
    }
    return { y: year, m: p.birth_month, d: p.birth_day || null };
  }
  // 오늘(fromYmd) 이후 가장 가까운 생일 {y, m, d} — 음력은 해마다 양력 날짜가 달라요
  function nextBirthday(p, fromYmd) {
    if (!p || !p.birth_month) return null;
    const today = fromYmd || (() => { const n = new Date(); return `${n.getFullYear()}-${pad2(n.getMonth() + 1)}-${pad2(n.getDate())}`; })();
    const y0 = +today.slice(0, 4);
    const out = [];
    for (let yr = y0 - 1; yr <= y0 + 2; yr++) {
      if (p.birth_lunar) { const s = birthSolar(p, yr); if (s) out.push(s); }
      else if (p.birth_day) out.push({ y: yr, m: p.birth_month, d: p.birth_day });
      else return null;
    }
    out.sort((a, b) => a.y - b.y || a.m - b.m || a.d - b.d);
    for (const c of out) if (`${c.y}-${pad2(c.m)}-${pad2(c.d)}` >= today) return c;
    return null;
  }
  const WEEK = '일월화수목금토';
  const ymdOf = s => `${s.y}-${pad2(s.m)}-${pad2(s.d)}`;
  // 음력 월·일 입력 미리보기: "음력 1월 12일 → 양력 2027년 2월 18일 (목)"
  function lunarPreview(m, d, fromYmd) {
    if (!m || !d) return '';
    const s = nextBirthday({ birth_month: m, birth_day: d, birth_lunar: true }, fromYmd);
    if (!s) return '';
    const wk = WEEK[new Date(s.y, s.m - 1, s.d).getDay()];
    return `음력 ${m}월 ${d}일 → 양력 ${s.y}년 ${s.m}월 ${s.d}일 (${wk})`;
  }
  // 화면에 짧게 보여 줄 생일: 음력이면 "2/18 (음력 1/12)"
  function birthdayShort(p, year) {
    if (!p || !p.birth_month) return '';
    if (p.birth_lunar) {
      const s = birthSolar(p, year || new Date().getFullYear());
      return s ? `${s.m}/${s.d} (음력 ${p.birth_month}/${p.birth_day})` : `음력 ${p.birth_month}월`;
    }
    return p.birth_day ? `${p.birth_month}/${p.birth_day}` : `${p.birth_month}월`;
  }
  // 지금 이후 가장 가까운 생일 기준 짧은 표기 (음력은 다음 생일의 양력 날짜)
  function birthdayShortNext(p, fromYmd) {
    if (!p || !p.birth_month) return '';
    if (!p.birth_lunar) return birthdayShort(p);
    const nb = nextBirthday(p, fromYmd);
    return nb ? `${nb.m}/${nb.d} (음력 ${p.birth_month}/${p.birth_day})` : birthdayShort(p);
  }
  return { BASE_YEAR, lunarLeapMonth: leapMonth, lunarMonthDays: monthDays, lunarToSolar, solarToLunar, lunarBirthdaySolar, birthSolar, nextBirthday, lunarPreview, birthdayShort, birthdayShortNext, ymdOf };
});

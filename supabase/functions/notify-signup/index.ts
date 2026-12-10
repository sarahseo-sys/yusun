import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

// 알림 보내기 기능.
// 1) 가입 신청이 들어오면 관리자 기기로 알림 (DB 트리거가 호출)
// 2) 주일 안내: 각자 정한 요일·시간(기본 일요일 07:30)에 다가오는 주일의 설교·담당·안전 메모 (10분마다 예약 작업이 비밀값을 붙여 호출)
// 3) 공지에 댓글이 달리면 공지 쓴 선생님께 알림
// 4) 미리 받아보기: 로그인한 교사 본인 기기에만 지금 시점의 안내를 보냄
// 5) 지출 청구가 지급 완료·반려되면 청구한 선생님께 알림 (DB 트리거가 호출)
// 6) 관리자가 teachers 행을 지운 뒤 남은 로그인 계정(auth)을 함께 지움 (delete_user)
// 알림마다 tag(서로 덮어쓰지 않게)와 url(?go=…, 누르면 그 화면으로)을 붙인다.
// 서명 키와 예약 호출 비밀값은 push_config 표에만 있고 코드에는 없다.
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, authorization, apikey, x-cron-secret",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json" } });
const b64u = (buf: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function getKeys() {
  const read = () => db.from("push_config").select("public_key, private_jwk, cron_secret").eq("id", 1).maybeSingle();
  const first = await read();
  if (first.data?.public_key) return first.data;
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const pub = b64u(await crypto.subtle.exportKey("raw", pair.publicKey));
  const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  await db.from("push_config").upsert({ id: 1, public_key: pub, private_jwk: jwk }, { onConflict: "id", ignoreDuplicates: true });
  const again = await read();
  if (!again.data) throw new Error("키를 만들지 못했어요");
  return again.data;
}

type Sub = { id: string; endpoint: string; p256dh: string; auth: string };
async function sendAll(subs: Sub[], payload: string) {
  const k = await getKeys();
  webpush.setVapidDetails("https://kids-teachers.vercel.app", k.public_key, k.private_jwk.d);
  let sent = 0, removed = 0, failed = 0;
  await Promise.allSettled(subs.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 21600, urgency: "high" });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) { await db.from("push_subs").delete().eq("id", s.id); removed++; }
      else { failed++; console.error("push failed", code, (e as Error).message); }
    }
  }));
  return { sent, removed, failed };
}

// 한국 시간 기준 지금
const kstNow = () => new Date(Date.now() + 9 * 3600e3);
const ymd = (d: Date) => d.toISOString().slice(0, 10);
// 안내할 주일: 오늘이 주일이면 오늘, 아니면 다가오는 주일
function targetSunday(now = kstNow()) {
  const d = new Date(now); d.setUTCDate(d.getUTCDate() + ((7 - d.getUTCDay()) % 7));
  return ymd(d);
}

// 주일 안내 문구 (앱의 미리보기와 같은 모양)
async function digestFor(userIds: string[]) {
  const now = kstNow(), sun = targetSunday(now), today = ymd(now);
  const [{ data: s }, { data: sn }, { data: kids }, { data: tcs }] = await Promise.all([
    db.from("sundays").select("*").eq("sunday", sun).maybeSingle(),
    db.from("safety_notes").select("child_id"),
    db.from("children").select("id").eq("active", true),
    db.from("teacher_classes").select("teacher_id,class_id"),
  ]);
  const active = new Set((kids || []).map((k) => k.id));
  const safe = new Set((sn || []).map((x) => x.child_id).filter((id) => active.has(id))).size;
  const days = Math.round((Date.parse(sun) - Date.parse(today)) / 864e5);
  const when = days === 0 ? "오늘" : days === 1 ? "내일" : "이번";
  const md = `${+sun.slice(5, 7)}/${+sun.slice(8, 10)}`;
  const title = `${when} 주일(${md}) 안내 🙏`;
  // 기도·활동은 선생님 본인, 특송·헌금은 반 지정 → 그 반 담임·보조 모두
  const myClasses = (uid: string) => new Set((tcs || []).filter((x) => x.teacher_id === uid).map((x) => x.class_id));
  return Object.fromEntries(userIds.map((uid) => {
    const mc = myClasses(uid);
    const mine: string[] = [];
    if (s) {
      if (s.prayer_by === uid) mine.push("기도");
      if (s.special_class && mc.has(s.special_class)) mine.push("특송");
      if (s.offering_class && mc.has(s.offering_class)) mine.push("헌금");
      if (s.activity_by === uid) mine.push("활동");
    }
    // 그 주에 맡은 일이 있는 사람에게만: 주제 + 내 담당 업무
    const lines = [
      s?.title ? `📖 ${s.title}` : "📖 설교 제목은 아직 정해지지 않았어요",
      mine.length ? `🙋 내 담당: ${mine.join(", ")}` : "이번 주는 맡은 일이 없어요",
      mine.includes("활동") && s?.activity ? `활동 내용: ${s.activity}` : "",
      mine.length && safe ? `⚠ 안전 메모 있는 아이 ${safe}명` : "",
    ].filter(Boolean);
    return [uid, { title: mine.length ? `${when} 주일(${md}) 내 담당 🙏` : title, body: lines.join("\n"), sunday: sun, hasDuty: mine.length > 0 }];
  }));
}

// 10분마다 호출됨: 각자 정한 요일·시간이 된 사람 중, 그 주에 맡은 일이 있는 사람에게만 한 번씩 보냄 (설정 없으면 일요일 07:30)
async function digestRun() {
  const now = kstNow(), dow = now.getUTCDay(), mins = now.getUTCHours() * 60 + now.getUTCMinutes();
  const [{ data: subs }, { data: prefs }, { data: ts }] = await Promise.all([
    db.from("push_subs").select("*"),
    db.from("notify_prefs").select("*"),
    db.from("teachers").select("id").eq("approved", true),
  ]);
  const ok = new Set((ts || []).map((t) => t.id));
  const users = [...new Set((subs || []).map((x) => x.user_id))].filter((u) => ok.has(u));
  const due = users.filter((u) => {
    const p = (prefs || []).find((x) => x.user_id === u) || { dow: 0, dows: [0], at_time: "07:30" };
    const [h, m] = String(p.at_time).split(":").map(Number);
    const t = h * 60 + m;
    const days: number[] = Array.isArray(p.dows) && p.dows.length ? p.dows : [p.dow];
    return days.includes(dow) && t <= mins && mins - t < 40;
  });
  if (!due.length) return { due: 0 };
  const msgs = await digestFor(due);
  let sent = 0;
  for (const u of due.filter((x) => msgs[x].hasDuty)) {
    const dup = await db.from("push_digest_sent").insert({ user_id: u, sunday: msgs[u].sunday, sent_on: ymd(now) });
    if (dup.error) continue;
    const r = await sendAll((subs || []).filter((x) => x.user_id === u), JSON.stringify({ title: msgs[u].title, body: msgs[u].body, url: "/?go=home", tag: "kt-digest" }));
    sent += r.sent;
  }
  return { due: due.length, duty: due.filter((x) => msgs[x].hasDuty).length, sent };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    if (req.method === "GET") {
      const k = await getKeys();
      return json({ publicKey: k.public_key });
    }
    const body = await req.json().catch(() => ({}));

    if (body.action === "digest") {
      const k = await getKeys();
      const given = req.headers.get("x-cron-secret") || "";
      if (!k.cron_secret || given !== k.cron_secret) return json({ error: "forbidden" }, 403);
      return json(await digestRun());
    }

    if (body.action === "test") {
      const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
      const { data: u } = await db.auth.getUser(token);
      if (!u?.user) return json({ error: "login required" }, 401);
      const { data: me } = await db.from("teachers").select("approved").eq("id", u.user.id).maybeSingle();
      if (!me?.approved) return json({ error: "approved only" }, 403);
      const { data: subs } = await db.from("push_subs").select("*").eq("user_id", u.user.id);
      if (!subs?.length) return json({ sent: 0, note: "no subscriptions" });
      // 미리 받아보기: 지금 시점의 실제 주일 안내를 내 기기로
      const m = (await digestFor([u.user.id]))[u.user.id];
      return json(await sendAll(subs, JSON.stringify({ title: "[미리보기] " + m.title, body: m.body, url: "/?go=home", tag: "kt-preview" })));
    }

    // 관리자가 거절·삭제해서 teachers 행이 사라진 사람의 로그인 계정을 함께 지움 (그래야 같은 이메일로 다시 가입할 수 있음)
    // 호출한 사람은 관리자여야 하고, 대상은 teachers 행이 이미 없는 계정만 지운다.
    if (body.action === "delete_user") {
      const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
      const { data: u } = await db.auth.getUser(token);
      if (!u?.user) return json({ error: "login required" }, 401);
      const { data: me } = await db.from("teachers").select("role,approved").eq("id", u.user.id).maybeSingle();
      if (!me?.approved || me.role !== "admin") return json({ error: "admin only" }, 403);
      const target = String(body.user_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(target) || target === u.user.id) return json({ error: "bad request" }, 400);
      const { data: still } = await db.from("teachers").select("id").eq("id", target).maybeSingle();
      if (still) return json({ error: "teacher still exists" }, 409);
      const del = await db.auth.admin.deleteUser(target);
      if (del.error) return json({ error: "delete failed", detail: del.error.message }, 500);
      return json({ deleted: true });
    }

    // 지출 청구가 지급 완료·반려되면 청구한 선생님께 알림 (처리할 때마다 한 번만)
    if (typeof body.claim_id === "string") {
      const claim = await db.from("expense_claims").update({ pushed: true }).eq("id", body.claim_id).eq("pushed", false).in("status", ["paid", "rejected"]).select("id,claimer_id,title,amount,status,reject_reason").maybeSingle();
      const c = claim.data;
      if (!c) return json({ skipped: "already sent or not handled" });
      const { data: owner } = await db.from("teachers").select("approved").eq("id", c.claimer_id).maybeSingle();
      if (!owner?.approved) return json({ skipped: "owner not approved" });
      const { data: subs } = await db.from("push_subs").select("*").eq("user_id", c.claimer_id);
      if (!subs?.length) return json({ sent: 0, note: "no subscriptions" });
      const won = Number(c.amount).toLocaleString("ko-KR") + "원";
      const what = `${String(c.title || "").slice(0, 30)} · ${won}`;
      return json(await sendAll(subs, JSON.stringify({
        title: c.status === "paid" ? "💳 지출 청구가 지급 완료됐어요" : "💳 지출 청구가 반려됐어요",
        body: c.status === "paid" ? what : what + (c.reject_reason ? "\n이유: " + String(c.reject_reason).slice(0, 80) : ""),
        url: "/?go=claims", tag: `kt-claim-${c.id}`,
      })));
    }

    // 공지에 댓글이 달리면 공지 글쓴이에게 알림 (댓글 하나당 한 번만, 본인 댓글은 제외)
    if (typeof body.comment_id === "string") {
      const claim = await db.from("notice_comments").update({ pushed: true }).eq("id", body.comment_id).eq("pushed", false).select("id,notice_id,author_id,body").maybeSingle();
      const c = claim.data;
      if (!c) return json({ skipped: "already sent or missing" });
      const { data: n } = await db.from("notices").select("title,created_by").eq("id", c.notice_id).maybeSingle();
      if (!n || n.created_by === c.author_id) return json({ skipped: "self or missing" });
      const { data: au } = await db.from("teachers").select("name").eq("id", c.author_id).maybeSingle();
      const { data: owner } = await db.from("teachers").select("approved").eq("id", n.created_by).maybeSingle();
      if (!owner?.approved) return json({ skipped: "owner not approved" });
      const { data: subs } = await db.from("push_subs").select("*").eq("user_id", n.created_by);
      if (!subs?.length) return json({ sent: 0, note: "no subscriptions" });
      return json(await sendAll(subs, JSON.stringify({
        title: `💬 ${String(n.title || "").slice(0, 30)}`,
        body: `${String(au?.name || "").slice(0, 20)} 선생님: ${String(c.body || "").slice(0, 80)}`,
        url: "/?go=notice", tag: `kt-comment-${c.id}`,
      })));
    }

    const teacher_id = body.teacher_id;
    if (typeof teacher_id !== "string") return json({ error: "bad request" }, 400);
    const { data: t } = await db.from("teachers").select("id,name,approved").eq("id", teacher_id).maybeSingle();
    if (!t || t.approved) return json({ skipped: "not pending" });
    const dup = await db.from("push_sent").insert({ teacher_id });
    if (dup.error) return json({ skipped: "already sent" });

    const { data: admins } = await db.from("teachers").select("id").eq("role", "admin").eq("approved", true);
    const ids = (admins || []).map((a) => a.id);
    if (!ids.length) return json({ sent: 0 });
    const { data: subs } = await db.from("push_subs").select("*").in("user_id", ids);
    if (!subs?.length) return json({ sent: 0, note: "no subscriptions" });
    return json(await sendAll(subs, JSON.stringify({
      title: "새 가입 신청",
      body: `${String(t.name || "").slice(0, 20)} 선생님이 가입을 신청했어요`,
      url: "/?go=admin", tag: `kt-signup-${teacher_id}`,
    })));
  } catch (e) {
    console.error(e);
    return json({ error: "server error" }, 500);
  }
});

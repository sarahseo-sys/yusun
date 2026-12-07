import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

// 알림 보내기 기능.
// 1) 가입 신청이 들어오면 관리자 기기로 알림 (DB 트리거가 호출)
// 2) 주일 아침 안내: 오늘 설교·담당·안전 메모 아이 수를 알림 받는 모든 교사에게 (예약 작업이 비밀값을 붙여 호출)
// 3) 테스트 알림: 로그인한 교사 본인 기기에만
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

const kstToday = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);

async function sundayMorning() {
  const today = kstToday();
  if (new Date(today + "T00:00:00Z").getUTCDay() !== 0) return { skipped: "not sunday" };
  const dup = await db.from("push_sunday_sent").insert({ sunday: today });
  if (dup.error) return { skipped: "already sent" };
  const [{ data: s }, { data: ts }, { data: sn }, { data: kids }] = await Promise.all([
    db.from("sundays").select("*").eq("sunday", today).maybeSingle(),
    db.from("teachers").select("id,name").eq("approved", true),
    db.from("safety_notes").select("child_id"),
    db.from("children").select("id").eq("active", true),
  ]);
  const nm = (id: string | null) => (id ? (ts || []).find((t) => t.id === id)?.name : null);
  const roles = s ? [["기도", s.prayer_by], ["특송", s.special_by], ["헌금", s.offering_by]]
    .filter(([, id]) => id).map(([l, id]) => `${l} ${nm(id as string) ?? ""} T`) : [];
  const active = new Set((kids || []).map((k) => k.id));
  const safe = new Set((sn || []).map((x) => x.child_id).filter((id) => active.has(id))).size;
  const lines = [
    s?.title ? `설교: ${s.title}` : "설교가 아직 올라오지 않았어요",
    roles.length ? roles.join(" · ") : "",
    safe ? `안전 메모 있는 아이 ${safe}명 · 출석 화면에서 ⚠ 표시를 확인하세요` : "",
  ].filter(Boolean);
  const { data: subs } = await db.from("push_subs").select("*").in("user_id", (ts || []).map((t) => t.id));
  if (!subs?.length) return { sent: 0, note: "no subscriptions" };
  return await sendAll(subs, JSON.stringify({ title: "오늘은 주일이에요 🙏", body: lines.join("\n"), url: "/" }));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    if (req.method === "GET") {
      const k = await getKeys();
      return json({ publicKey: k.public_key });
    }
    const body = await req.json().catch(() => ({}));

    if (body.action === "sunday") {
      const k = await getKeys();
      const given = req.headers.get("x-cron-secret") || "";
      if (!k.cron_secret || given !== k.cron_secret) return json({ error: "forbidden" }, 403);
      return json(await sundayMorning());
    }

    if (body.action === "test") {
      const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
      const { data: u } = await db.auth.getUser(token);
      if (!u?.user) return json({ error: "login required" }, 401);
      const { data: me } = await db.from("teachers").select("approved").eq("id", u.user.id).maybeSingle();
      if (!me?.approved) return json({ error: "approved only" }, 403);
      const { data: subs } = await db.from("push_subs").select("*").eq("user_id", u.user.id);
      if (!subs?.length) return json({ sent: 0, note: "no subscriptions" });
      return json(await sendAll(subs, JSON.stringify({ title: "알림 테스트", body: "이 기기에서 알림을 받을 수 있어요", url: "/" })));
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
      url: "/",
    })));
  } catch (e) {
    console.error(e);
    return json({ error: "server error" }, 500);
  }
});

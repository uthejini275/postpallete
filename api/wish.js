// /api/wish
//   POST  → saves a new birthday surprise, returns its link and order code
//   GET ?id=…  → returns a saved surprise (watermarked on the page until it's paid)
import crypto from "node:crypto";
import { readBody, clientIp, sendJson } from "../lib/core.js";
import { storeReady, getJSON, setJSON, pushToList, countToday } from "../lib/store.js";

const KEEP_SECONDS = 60 * 60 * 24 * 400; // pages stay online for about 13 months
const THEMES = new Set(["lilac", "pink", "mint", "night"]);
const MAX_PHOTOS = 6;
const MAX_PHOTO_CHARS = 450_000;
const PER_PERSON_PER_DAY = Number(process.env.FREE_SURPRISES_PER_DAY) || 10;

const clip = (v, n) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, n) : "");

function randomId(len, alphabet) {
  const bytes = crypto.randomBytes(len);
  let s = "";
  for (let i = 0; i < len; i++) s += alphabet[bytes[i] % alphabet.length];
  return s;
}
const newId = () => randomId(10, "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789");
const newCode = () => "PP-" + randomId(5, "ABCDEFGHJKLMNPQRSTUVWXYZ23456789");

function clean(b) {
  const to = clip(b.to, 30);
  if (!to) throw new Error("need_name");
  const ageNum = parseInt(b.age, 10);
  const photos = (Array.isArray(b.photos) ? b.photos : []).slice(0, MAX_PHOTOS).map((p) => {
    const src = p && typeof p.src === "string" ? p.src : "";
    if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(src) || src.length > MAX_PHOTO_CHARS) throw new Error("bad_photo");
    return { src, caption: clip(p.caption, 60) };
  });
  const isDate = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
  const dob = isDate(b.dob) && Date.parse(b.dob) < Date.now() && Number(b.dob.slice(0, 4)) > 1900 ? b.dob : null;
  const unlockDate = isDate(b.unlockDate) && Date.parse(b.unlockDate) < Date.now() + 400 * 864e5 ? b.unlockDate : null;
  const hasQuiz = typeof b.answerHash === "string" && /^[a-f0-9]{64}$/.test(b.answerHash) && clip(b.question, 80);
  return {
    to,
    from: clip(b.from, 30),
    age: Number.isFinite(ageNum) && ageNum > 0 && ageNum < 120 ? ageNum : null,
    dob,
    message: clip(b.message, 700),
    theme: THEMES.has(b.theme) ? b.theme : "lilac",
    music: b.music !== false,
    photos,
    scratchLast: b.scratchLast === true && photos.length > 0,
    unlockDate,
    // The answer itself is never sent: only a fingerprint (hash) to check against, and its first letter for a hint.
    question: hasQuiz ? clip(b.question, 80) : "",
    answerHash: hasQuiz ? b.answerHash : "",
    answerHint: hasQuiz ? clip(b.answerHint, 2) : ""
  };
}

// Men's Day pages at /recharge, in two styles:
//   "battery"  → a name, 3–6 reasons and a note (no photos)
//   "film"     → "A documentary about you" at /film: 2–6 moments, an interview and photos, saved as an MP4 by the visitor
//   "recap"    → "Our 2026 Recap" at /recap: numbers and memories from the year, up to 3 photos, and a letter
//   "magazine" → "Man of the Year" cover: optional photo, headline, up to 3 stats and 3 quotes, and a note
function cleanRecharge(b) {
  const to = clip(b.to, 30);
  if (!to) throw new Error("need_name");
  const from = clip(b.from, 40);
  if (b.style === "film") {
    const photos = (Array.isArray(b.photos) ? b.photos : []).slice(0, 6);
    if (photos.some((p) => typeof p !== "string" || p.length > 140_000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p))) throw new Error("bad_photo");
    const moments = (Array.isArray(b.moments) ? b.moments : []).filter((m) => Array.isArray(m) && clip(m[0], 12) && clip(m[1], 70)).slice(0, 6).map((m) => [clip(m[0], 12), clip(m[1], 70)]);
    if (moments.length < 2) throw new Error("need_moments");
    return { kind: "recharge", style: "film", to, from, moments, who: clip(b.who, 24), quote: clip(b.quote, 90), end: clip(b.end, 60) || "…but somehow, they made it.", photos };
  }
  if (b.style === "recap") {
    const photos = (Array.isArray(b.photos) ? b.photos : []).slice(0, 3);
    if (photos.some((p) => typeof p !== "string" || p.length > 240_000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p))) throw new Error("bad_photo");
    const note = clip(b.note, 500);
    if (!note) throw new Error("need_note");
    const num = (v, max) => Math.max(0, Math.min(max, Math.floor(Number(v)) || 0));
    return { kind: "recharge", style: "recap", to, from, messages: num(b.messages, 9_999_999), fights: num(b.fights, 9999), word: clip(b.word, 24), month: clip(b.month, 12), why: clip(b.why, 90), memory: clip(b.memory, 120), title: clip(b.title, 40), note, photos };
  }
  if (b.style === "magazine") {
    const note = clip(b.note, 500);
    if (!note) throw new Error("need_note");
    const photo = typeof b.photo === "string" ? b.photo : "";
    if (photo && (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo) || photo.length > MAX_PHOTO_CHARS)) throw new Error("bad_photo");
    const stats = (Array.isArray(b.stats) ? b.stats : [])
      .filter((s) => Array.isArray(s) && clip(s[0], 12) && clip(s[1], 60))
      .slice(0, 3)
      .map((s) => [clip(s[0], 12), clip(s[1], 60)]);
    const quotes = (Array.isArray(b.quotes) ? b.quotes : []).map((q) => clip(q, 90)).filter(Boolean).slice(0, 3);
    return { kind: "recharge", style: "magazine", to, from, photo, headline: clip(b.headline, 80), stats, quotes, note, photos: [] };
  }
  const reasons = (Array.isArray(b.reasons) ? b.reasons : [])
    .filter((r) => Array.isArray(r) && clip(r[1], 120))
    .slice(0, 6)
    .map((r) => [clip(r[0], 8) || "💙", clip(r[1], 120)]);
  if (reasons.length < 3) throw new Error("need_reasons");
  const note = clip(b.note, 400);
  if (!note) throw new Error("need_note");
  return { kind: "recharge", style: "battery", to, from, reasons, note, photos: [] };
}

export default async function handler(req, res) {
  if (!storeReady()) return sendJson(res, 503, { error: "server_setup" });

  if (req.method === "GET") {
    const id = new URL(req.url, "http://x").searchParams.get("id") || "";
    if (!/^[A-Za-z0-9]{6,20}$/.test(id)) return sendJson(res, 404, { error: "not_found" });
    const page = await getJSON("wish:" + id);
    if (!page) return sendJson(res, 404, { error: "not_found" });
    // Nothing is shown until the surprise is paid for.
    if (!page.paid) return sendJson(res, 200, { pending: true, theme: page.theme });
    const { code, orderId, paymentId, utr, utrAt, paidVia, paidAt, ...pub } = page;
    return sendJson(res, 200, pub);
  }

  if (req.method !== "POST") return sendJson(res, 405, { error: "Use GET or POST" });

  let data;
  try {
    const body = await readBody(req, 4_000_000);
    data = body && body.kind === "recharge" ? cleanRecharge(body) : clean(body);
  } catch (e) {
    return sendJson(res, 400, { error: e.message === "too_big" ? "too_big" : e.message || "bad_input" });
  }

  try {
    const n = await countToday("pp:wishmade:" + clientIp(req));
    if (n > PER_PERSON_PER_DAY) return sendJson(res, 429, { error: "daily_limit" });

    const id = newId();
    const code = newCode();
    const createdAt = new Date().toISOString();
    await setJSON("wish:" + id, { id, code, createdAt, paid: false, ...data }, KEEP_SECONDS);
    await setJSON("wishcode:" + code, id, KEEP_SECONDS);
    const kind = data.kind === "recharge" ? "recharge" : "birthday";
    await setJSON("wishmeta:" + id, { id, code, kind, style: data.style, to: data.to, from: data.from, photos: data.photos.length, createdAt, paid: false, status: "awaiting_payment" }, KEEP_SECONDS);
    await pushToList("wishlist", id);
    const prefix = kind !== "recharge" ? "/b/" : data.style === "magazine" ? "/c/" : data.style === "film" ? "/f/" : data.style === "recap" ? "/y/" : "/r/";
    return sendJson(res, 200, { id, code, path: prefix + id });
  } catch (e) {
    console.error("save surprise failed", e.message);
    return sendJson(res, 500, { error: "busy" });
  }
}

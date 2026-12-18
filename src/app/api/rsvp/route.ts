import { NextResponse } from "next/server";
import en from "@/content/en";
import my from "@/content/my";
import { isLate } from "@/content/wedding";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { parse, validate, type Lang, type RsvpInput } from "@/lib/rsvp-schema";
import { createRsvp, getRsvp, hashToken, newEditToken, toRow, updateRsvp, type Receipt } from "@/lib/rsvp-store";
import { isSameOrigin } from "@/lib/same-origin";
import { isUnlocked } from "@/lib/session";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };
const fail = (error: string, status: number, extra: Record<string, unknown> = {}) =>
  NextResponse.json({ ok: false, error, ...extra }, { status, headers: noStore });

const MIN_FORM_MS = 3000;
const MAX_BODY_BYTES = 8 * 1024;
const ID = /^[0-9a-f-]{36}$/;
const TOKEN = /^[A-Za-z0-9_-]{20,40}$/;

function siteOrigin(request: Request) {
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto") || (host?.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** The email copy: what the guest answered, in their language, plus a private edit link. */
function buildReceipt(v: RsvpInput, lang: Lang, editUrl: string): Receipt {
  const own = v.sendReceipt && v.email ? v.email : "";
  const guestTo = v.attending === "yes" && v.plusOne === "yes" ? v.plusOneEmail : "";
  if (!own && !guestTo) return null;
  const t = (lang === "my" ? my : en).rsvp;
  const yes = v.attending === "yes";
  const diet = [...v.dietary.map((d) => t.dietaryOptions[d]), v.dietaryOther].filter(Boolean).join(", ");
  const summary = [
    { label: t.summaryName, value: v.name },
    { label: t.summaryAttending, value: yes ? t.summaryYes : t.summaryNo },
    ...(yes ? [{ label: t.summaryGuest, value: v.plusOne === "yes" ? v.plusOneName : t.summaryNone }] : []),
    ...(yes ? [{ label: t.summaryDietary, value: diet || t.summaryNone }] : []),
    ...(v.message ? [{ label: t.message, value: v.message }] : []),
  ];
  return { to: own, lang, editUrl, summary, ...(guestTo ? { guest: { to: guestTo, name: v.plusOneName, host: v.name } } : {}) };
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return fail("forbidden", 403);
  if (!(await isUnlocked())) return fail("locked", 401);

  // Only a flood guard: many real guests can share one public IP (office Wi-Fi, carrier NAT).
  if (!(await rateLimit(`rsvp:${clientIp(request.headers)}`, 120, 600))) return fail("rate_limited", 429);

  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return fail("invalid", 413);

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw);
  } catch {
    return fail("invalid", 400);
  }

  // Bots: a filled honeypot or an instant submit is accepted and silently dropped.
  // elapsedMs is measured on the guest's own device, and the form itself waits
  // out the minimum, so real guests never land here.
  const elapsedMs = typeof body.elapsedMs === "number" && Number.isFinite(body.elapsedMs) ? body.elapsedMs : 0;
  const honeypot = typeof body.website === "string" && body.website.length > 0;
  if (honeypot || elapsedMs < MIN_FORM_MS) {
    return NextResponse.json({ ok: true }, { headers: noStore });
  }

  const input = parse(body);
  if (!input) return fail("invalid", 400);
  const errors = validate(input);
  if (Object.keys(errors).length > 0) return fail("invalid", 422, { errors });

  const lang: Lang = body.lang === "my" ? "my" : "en";
  const meta = { lang, late: isLate(), userAgent: request.headers.get("user-agent") ?? "" };
  const editId = typeof body.editId === "string" ? body.editId : "";
  const editToken = typeof body.editToken === "string" ? body.editToken : "";
  const origin = siteOrigin(request);

  // Changing an earlier reply: same row, same private link.
  if (editId || editToken) {
    if (!ID.test(editId) || !TOKEN.test(editToken)) return fail("not_found", 404);
    const editUrl = `${origin}/?rsvp=${editId}.${editToken}#rsvp`;
    const row = toRow(input, { ...meta, id: editId, editHash: hashToken(editToken) });
    const res = await updateRsvp(row, editToken, buildReceipt(input, lang, editUrl));
    if (res.ok) return NextResponse.json({ ok: true, id: editId, token: editToken }, { headers: noStore });
    if (res.reason === "not_found") return fail("not_found", 404);
    return fail(res.reason === "not_configured" ? "not_configured" : "network", res.reason === "not_configured" ? 503 : 502);
  }

  const token = newEditToken();
  const row = toRow(input, { ...meta, editHash: hashToken(token) });
  const editUrl = `${origin}/?rsvp=${row.submission_id}.${token}#rsvp`;
  const res = await createRsvp(row, buildReceipt(input, lang, editUrl));
  if (!res.ok) {
    return fail(res.reason === "not_configured" ? "not_configured" : "network", res.reason === "not_configured" ? 503 : 502);
  }
  return NextResponse.json({ ok: true, id: row.submission_id, token }, { headers: noStore });
}

/** Loads a reply for editing, from the private link in the guest's email copy. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const id = url.searchParams.get("id") ?? "";
  const token = url.searchParams.get("token") ?? "";
  if (!ID.test(id) || !TOKEN.test(token)) return fail("not_found", 404);
  if (!(await rateLimit(`rsvp-get:${clientIp(request.headers)}`, 60, 600))) return fail("rate_limited", 429);

  const res = await getRsvp(id, token);
  if (!res.ok) return fail(res.reason === "not_found" ? "not_found" : "network", res.reason === "not_found" ? 404 : 502);
  return NextResponse.json({ ok: true, values: res.input }, { headers: noStore });
}

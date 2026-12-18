import "server-only";
import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { EMPTY_RSVP, sheetSafe, type DietaryOption, type Lang, type RsvpInput } from "./rsvp-schema";

/**
 * One spreadsheet row. Column order is defined in scripts/google-apps-script.gs.
 * A reply is one row for life: editing it overwrites the same row (matched by
 * submission_id and a hash of the guest's private edit token).
 */
export type RsvpRow = {
  submitted_at: string;
  updated_at: string;
  language: Lang;
  name: string;
  attending: "yes" | "no";
  plus_one: "yes" | "no" | "";
  plus_one_name: string;
  email: string;
  dietary: string;
  dietary_other: string;
  message: string;
  late: "TRUE" | "FALSE" | "";
  submission_id: string;
  edit_hash: string;
  device: "mobile" | "desktop";
  /** Last column, added Dec 2026; an older Apps Script simply ignores it. */
  plus_one_email: string;
};

export type Receipt = {
  /** The guest's own copy; empty when they didn't ask for one. */
  to: string;
  lang: Lang;
  editUrl: string;
  summary: { label: string; value: string }[];
  /** The plus-one's confirmation (no edit link), when they gave an email. */
  guest?: { to: string; name: string; host: string };
} | null;

export const newEditToken = () => randomBytes(18).toString("base64url");
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

function sameHash(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

const unsheet = (v: unknown) => String(v ?? "").replace(/^'/, "");

export function toRow(
  v: RsvpInput,
  meta: { lang: Lang; late: boolean | null; userAgent: string; id?: string; editHash: string },
): RsvpRow {
  const s = (x: string) => sheetSafe(x);
  const now = new Date().toISOString();
  return {
    submitted_at: now,
    updated_at: now,
    language: meta.lang,
    name: s(v.name),
    attending: v.attending as "yes" | "no",
    plus_one: v.plusOne,
    plus_one_name: s(v.plusOneName),
    email: s(v.email),
    dietary: v.dietary.join(", "),
    dietary_other: s(v.dietaryOther),
    message: s(v.message),
    late: meta.late === null ? "" : meta.late ? "TRUE" : "FALSE",
    submission_id: meta.id ?? randomUUID(),
    edit_hash: meta.editHash,
    device: /Mobi|Android|iPhone|iPad/i.test(meta.userAgent) ? "mobile" : "desktop",
    plus_one_email: s(v.plusOneEmail),
  };
}

/** A stored row back into the form's shape, for "Change my response". */
export function fromRow(r: Record<string, unknown>): RsvpInput {
  const pick = <T extends string>(x: unknown, opts: readonly T[], d: T | "") =>
    (opts as readonly string[]).includes(unsheet(x)) ? (unsheet(x) as T) : d;
  return {
    ...EMPTY_RSVP,
    name: unsheet(r.name),
    attending: pick(r.attending, ["yes", "no"] as const, ""),
    plusOne: pick(r.plus_one, ["yes", "no"] as const, ""),
    plusOneName: unsheet(r.plus_one_name),
    plusOneEmail: unsheet(r.plus_one_email),
    email: unsheet(r.email),
    dietary: unsheet(r.dietary)
      .split(",")
      .map((d) => d.trim())
      .filter(Boolean) as DietaryOption[],
    dietaryOther: unsheet(r.dietary_other),
    message: unsheet(r.message),
  };
}

export type StoreError = "not_configured" | "upstream" | "not_found";
export type StoreResult<T = object> = ({ ok: true } & T) | { ok: false; reason: StoreError };

type Op =
  | { action: "create"; row: RsvpRow; receipt: Receipt }
  | { action: "update"; row: RsvpRow; editHash: string; receipt: Receipt }
  | { action: "get"; id: string; editHash: string };

// ---------------------------------------------------------------- Google Sheet (Apps Script)

function envValue(name: string): string {
  return (process.env[name] ?? "").trim().replace(/^["'`]+|["'`]+$/g, "").trim();
}

async function webhook(op: Op): Promise<StoreResult<{ row?: Record<string, unknown> }>> {
  // Values pasted into the Vercel dashboard can pick up spaces, line breaks or quotes.
  const url = envValue("RSVP_WEBHOOK_URL");
  const secret = envValue("RSVP_WEBHOOK_SECRET");
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret, ...op }),
      redirect: "follow",
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
    const text = await res.text();
    let data: { ok?: boolean; error?: string; row?: Record<string, unknown> } = {};
    try {
      data = JSON.parse(text);
    } catch {
      // Apps Script returns HTML when the deployment is wrong (e.g. not "Anyone").
    }
    if (res.ok && data.ok === true) return { ok: true, row: data.row };
    if (data.error === "not_found") return { ok: false, reason: "not_found" };
    console.error("rsvp webhook rejected", res.status, data.error ?? (text.trimStart().startsWith("<") ? "html-page" : text.slice(0, 120)));
    return { ok: false, reason: "upstream" };
  } catch (err) {
    console.error("rsvp webhook failed", (err as Error).name);
    return { ok: false, reason: "upstream" };
  }
}

// ---------------------------------------------------------------- local development stand-in

const devFile = () => path.join(process.cwd(), ".data", "rsvp-dev.json");

async function devRows(): Promise<RsvpRow[]> {
  try {
    return JSON.parse(await readFile(devFile(), "utf8"));
  } catch {
    return [];
  }
}

async function devSave(rows: RsvpRow[]) {
  await mkdir(path.dirname(devFile()), { recursive: true });
  await writeFile(devFile(), JSON.stringify(rows, null, 2), "utf8");
}

async function devReceipt(receipt: Receipt) {
  if (!receipt) return;
  await appendFile(
    path.join(process.cwd(), ".data", "receipts.log"),
    `${new Date().toISOString()} to=${receipt.to} lang=${receipt.lang} edit=${receipt.editUrl}\n`,
    "utf8",
  );
}

async function devOp(op: Op): Promise<StoreResult<{ row?: Record<string, unknown> }>> {
  const rows = await devRows();
  if (op.action === "create") {
    rows.push(op.row);
    await devSave(rows);
    await devReceipt(op.receipt);
    return { ok: true };
  }
  const i = rows.findIndex((r) => r.submission_id === (op.action === "get" ? op.id : op.row.submission_id));
  if (i < 0 || !sameHash(rows[i].edit_hash, op.editHash)) return { ok: false, reason: "not_found" };
  if (op.action === "get") return { ok: true, row: rows[i] };
  rows[i] = { ...op.row, submitted_at: rows[i].submitted_at };
  await devSave(rows);
  await devReceipt(op.receipt);
  return { ok: true };
}

// ---------------------------------------------------------------- public API

function run(op: Op) {
  if (envValue("RSVP_WEBHOOK_URL") && envValue("RSVP_WEBHOOK_SECRET")) return webhook(op);
  if (process.env.NODE_ENV !== "production") return devOp(op);
  return Promise.resolve({ ok: false, reason: "not_configured" } as const);
}

export const createRsvp = (row: RsvpRow, receipt: Receipt) => run({ action: "create", row, receipt });

export const updateRsvp = (row: RsvpRow, token: string, receipt: Receipt) =>
  run({ action: "update", row, editHash: hashToken(token), receipt });

export async function getRsvp(id: string, token: string): Promise<StoreResult<{ input?: RsvpInput }>> {
  const res = await run({ action: "get", id, editHash: hashToken(token) });
  if (!res.ok) return res;
  return { ok: true, input: res.row ? fromRow(res.row) : undefined };
}

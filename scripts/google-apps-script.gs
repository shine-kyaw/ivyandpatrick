/**
 * Patrick & Ivy — RSVP receiver for Google Sheets.
 *
 * Full step-by-step setup is in docs/SETUP.md, section 1. In short:
 *  1. In the Google Sheet: Extensions → Apps Script, paste this whole file.
 *  2. Replace PASTE_A_LONG_RANDOM_SECRET below with the secret Aster gave you.
 *  3. Deploy → New deployment → Web app. Execute as: Me. Who has access: Anyone.
 *  4. Copy the /exec URL into Vercel as RSVP_WEBHOOK_URL, the secret as
 *     RSVP_WEBHOOK_SECRET, then redeploy the site.
 *
 * "Anyone" only means the website can reach this script; without the secret it
 * refuses everything. Guests can change their reply: the website sends the row
 * again with its submission_id, and it overwrites that same row only when the
 * hash of the guest's private edit token matches. Email copies are sent from
 * the Google account that owns this script.
 */

const SECRET = "PASTE_A_LONG_RANDOM_SECRET";
const FROM_NAME = "Patrick & Ivy";

const HEADERS = [
  "submitted_at",
  "updated_at",
  "language",
  "name",
  "attending",
  "plus_one",
  "plus_one_name",
  "email",
  "dietary",
  "dietary_other",
  "message",
  "late",
  "submission_id",
  "edit_hash",
  "device",
  "plus_one_email",
];

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    if (!SECRET || SECRET === "PASTE_A_LONG_RANDOM_SECRET" || body.secret !== SECRET) {
      return json({ ok: false, error: "forbidden" });
    }
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = responsesSheet(ss);
    const action = body.action || "create";

    if (action === "get") {
      const found = findRow(sheet, body.id, body.editHash);
      return found ? json({ ok: true, row: found.record }) : json({ ok: false, error: "not_found" });
    }

    const row = body.row || {};
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      if (action === "update") {
        const found = findRow(sheet, row.submission_id, body.editHash);
        if (!found) return json({ ok: false, error: "not_found" });
        row.submitted_at = found.record.submitted_at; // keep the first reply's time
        sheet.getRange(found.index, 1, 1, HEADERS.length).setValues([HEADERS.map((h) => safe(row[h]))]);
      } else {
        sheet.appendRow(HEADERS.map((h) => safe(row[h])));
      }
      try {
        updateSummary(ss);
      } catch (summaryErr) {
        console.error("summary failed: " + summaryErr);
      }
    } finally {
      lock.releaseLock();
    }

    if (body.receipt) {
      try {
        sendReceipt(body.receipt, action === "update");
      } catch (mailErr) {
        // The reply is saved; a mail hiccup must not report it as failed.
        console.error("receipt failed: " + mailErr);
      }
    }
    return json({ ok: true });
  } catch (err) {
    return json({ ok: false, error: String(err) });
  }
}

/** The row for a submission_id, only if the edit-token hash matches. */
function findRow(sheet, id, editHash) {
  if (!id || !editHash || sheet.getLastRow() < 2) return null;
  const values = sheet.getRange(2, 1, sheet.getLastRow() - 1, HEADERS.length).getValues();
  const idCol = HEADERS.indexOf("submission_id");
  const hashCol = HEADERS.indexOf("edit_hash");
  for (let i = 0; i < values.length; i++) {
    if (String(values[i][idCol]) === String(id)) {
      if (String(values[i][hashCol]) !== String(editHash)) return null;
      const record = {};
      HEADERS.forEach((h, c) => (record[h] = values[i][c] instanceof Date ? values[i][c].toISOString() : values[i][c]));
      return { index: i + 2, record };
    }
  }
  return null;
}

/** The guest's copy: what they answered and a private link to change it. */
function sendReceipt(r, isUpdate) {
  if (!r) return;
  if (r.guest && r.guest.to) {
    try {
      sendGuestNote(r);
    } catch (err) {
      console.error("guest note failed: " + err);
    }
  }
  if (!r.to) return;
  const my = r.lang === "my";
  const subject = my
    ? "ပိုင်သာထူး နှင့် စုမြတ်လင်း — သင့်ပြန်ကြားစာ"
    : isUpdate
      ? "Your updated reply — Patrick & Ivy, 2 March 2027"
      : "Your reply — Patrick & Ivy, 2 March 2027";
  const intro = my
    ? "ပြန်ကြားပေးသည့်အတွက် ကျေးဇူးတင်ပါသည်။ သင့်ပြန်ကြားစာမှာ —"
    : "Thank you for replying. Here is what you sent us:";
  const changeText = my ? "အဖြေ ပြောင်းလဲရန်" : "Change my response";
  const note = my
    ? "ဤလင့်ခ်သည် သင့်အတွက်သာ ဖြစ်ပါသည်။ အခြားသူများနှင့် မမျှဝေပါနှင့်။"
    : "This link is just for you, so please don't share it.";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  const rows = (r.summary || [])
    .map((x) => `<tr><td style="padding:6px 14px 6px 0;color:#7d6134;font-size:13px;vertical-align:top">${esc(x.label)}</td><td style="padding:6px 0;color:#4a4033">${esc(x.value)}</td></tr>`)
    .join("");
  const html =
    `<div style="font-family:Georgia,serif;max-width:520px;margin:0 auto;padding:28px;background:#fbfaf5;border:1px solid #e3d2ae">` +
    `<p style="text-align:center;font-size:26px;font-style:italic;color:#4a4033;margin:0">Patrick &amp; Ivy</p>` +
    `<p style="text-align:center;font-size:12px;letter-spacing:3px;color:#7d6134;margin:6px 0 22px">${my ? "၀၂ မတ် ၂၀၂၇" : "02 Mar 2027"} · LOTTE HOTEL YANGON</p>` +
    `<p style="color:#4a4033">${esc(intro)}</p><table style="border-collapse:collapse;margin:8px 0 22px">${rows}</table>` +
    `<p style="text-align:center"><a href="${esc(r.editUrl)}" style="display:inline-block;padding:12px 24px;background:#7d6134;color:#fbfaf5;text-decoration:none;border-radius:2px">${esc(changeText)}</a></p>` +
    `<p style="font-size:12px;color:#6b604f;text-align:center">${esc(note)}</p></div>`;
  const plain = `${intro}\n\n${(r.summary || []).map((x) => `${x.label}: ${x.value}`).join("\n")}\n\n${changeText}: ${r.editUrl}\n${note}`;

  MailApp.sendEmail({ to: r.to, subject, body: plain, htmlBody: html, name: FROM_NAME });
}

/** The plus-one's own confirmation. No edit link: only the guest who replied can change it. */
function sendGuestNote(r) {
  const my = r.lang === "my";
  const g = r.guest;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const subject = my ? "ပိုင်သာထူး နှင့် စုမြတ်လင်း — မင်္ဂလာပွဲ ဖိတ်ကြားချက် အတည်ပြုစာ" : "You're coming — Patrick & Ivy, 2 March 2027";
  const lines = my
    ? [g.name + " ရှင့်/ခင်ဗျာ၊", g.host + " က သင့်ကို ၎င်း၏ ဧည့်သည်အဖြစ် စာရင်းသွင်းထားပါသည်။", "၂၀၂၇ ခုနှစ် မတ်လ ၂ ရက်၊ နံနက် ၁၁:၀၀ မှ ၁၃:၃၀ အထိ၊ LOTTE HOTEL YANGON ၏ Crystal Ballroom တွင် တွေ့ဆုံကြပါစို့။", "အချက်အလက် ပြောင်းလဲရန် " + g.host + " ကို ဆက်သွယ်ပါ။"]
    : ["Dear " + g.name + ",", g.host + " has replied for you as their guest.", "We look forward to seeing you on Tuesday 2 March 2027, 11:00 to 13:30, in the Crystal Ballroom at LOTTE HOTEL YANGON.", "If anything changes, please ask " + g.host + " to update their reply."];
  const html =
    `<div style="font-family:Georgia,serif;max-width:520px;margin:0 auto;padding:28px;background:#fbfaf5;border:1px solid #e3d2ae">` +
    `<p style="text-align:center;font-size:26px;font-style:italic;color:#4a4033;margin:0">Patrick &amp; Ivy</p>` +
    `<p style="text-align:center;font-size:12px;letter-spacing:3px;color:#7d6134;margin:6px 0 22px">${my ? "၀၂ မတ် ၂၀၂၇" : "02 Mar 2027"} · LOTTE HOTEL YANGON</p>` +
    lines.map((l) => `<p style="color:#4a4033">${esc(l)}</p>`).join("") +
    `</div>`;
  MailApp.sendEmail({ to: g.to, subject, body: lines.join("\n\n"), htmlBody: html, name: FROM_NAME });
}

/** Adds "RSVP → Refresh summary" to the sheet menu, for after manual edits. */
function onOpen() {
  SpreadsheetApp.getUi().createMenu("RSVP").addItem("Refresh summary", "refreshSummary").addToUi();
}

function refreshSummary() {
  updateSummary(SpreadsheetApp.getActiveSpreadsheet());
}

function doGet() {
  return json({ ok: true, service: "rsvp" });
}

function responsesSheet(ss) {
  let sheet = ss.getSheetByName("Responses");
  if (!sheet) sheet = ss.insertSheet("Responses", 0);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight("bold");
    // The edit hash is only for matching; keep it out of the way.
    sheet.hideColumns(HEADERS.indexOf("edit_hash") + 1);
  } else if (sheet.getLastColumn() < HEADERS.length) {
    // A sheet made by an older version of this script: add the new column titles.
    const have = sheet.getLastColumn();
    sheet.getRange(1, have + 1, 1, HEADERS.length - have).setValues([HEADERS.slice(have)]).setFontWeight("bold");
  }
  return sheet;
}

/**
 * The Summary tab, rebuilt after every reply. Each reply is one row (edits
 * overwrite it), so totals count rows directly; the "same name" line flags
 * possible duplicates for the couple to check.
 */
function updateSummary(ss) {
  const responses = ss.getSheetByName("Responses");
  const rows = responses.getLastRow() > 1 ? responses.getRange(2, 1, responses.getLastRow() - 1, HEADERS.length).getValues() : [];
  const col = (name) => HEADERS.indexOf(name);
  const norm = (v) => String(v || "").replace(/^'/, "").toLowerCase().replace(/\s+/g, " ").trim();

  // A guest who replied twice from two phones shows up as two rows with one name.
  const replies = new Map();
  rows.forEach((r) => {
    const name = norm(r[col("name")]);
    if (name) replies.set(name, (replies.get(name) || 0) + 1);
  });
  const sameName = Array.from(replies.values()).filter((n) => n > 1).length;

  const count = (fn) => rows.filter(fn).length;
  const yes = (r) => r[col("attending")] === "yes";
  const guest = (r) => yes(r) && r[col("plus_one")] === "yes";
  const diet = (opt) => count((r) => yes(r) && String(r[col("dietary")]).split(", ").indexOf(opt) !== -1);

  const table = [
    ["Replies", rows.length],
    ["Accepting", count(yes)],
    ["…bringing a guest", count(guest)],
    ["Total people attending", count(yes) + count(guest)],
    ["Declining", count((r) => r[col("attending")] === "no")],
    ["", ""],
    ["Dietary (people accepting)", ""],
    ["Vegetarian", diet("vegetarian")],
    ["Vegan", diet("vegan")],
    ["No beef", diet("no-beef")],
    ["No pork", diet("no-pork")],
    ["Halal", diet("halal")],
    ["Other notes", count((r) => yes(r) && String(r[col("dietary_other")]).trim() !== "")],
    ["", ""],
    ["Names that replied more than once (check)", sameName],
  ];

  let sheet = ss.getSheetByName("Summary");
  if (!sheet) sheet = ss.insertSheet("Summary");
  sheet.getRange(1, 1, Math.max(sheet.getLastRow(), table.length), 2).clearContent();
  sheet.getRange(1, 1, table.length, 2).setValues(table);
  sheet.getRange("A1:A").setFontWeight("bold");
  sheet.setColumnWidth(1, 300);

  updateWishes(ss, rows);
}

/**
 * The Wishes tab: every guest's message to the couple, newest first, in one
 * readable place. Private — nothing here is shown on the website.
 */
function updateWishes(ss, rows) {
  const col = (name) => HEADERS.indexOf(name);
  const wishes = rows
    .filter((r) => String(r[col("message")]).trim() !== "")
    .map((r) => [r[col("updated_at")] || r[col("submitted_at")], r[col("name")], r[col("attending")] === "yes" ? "Coming" : "Can't come", r[col("message")]])
    .sort((a, b) => String(b[0]).localeCompare(String(a[0])));

  let sheet = ss.getSheetByName("Wishes");
  if (!sheet) sheet = ss.insertSheet("Wishes");
  sheet.clearContents();
  const table = [["When", "From", "Reply", "Wish"]].concat(wishes);
  sheet.getRange(1, 1, table.length, 4).setValues(table);
  sheet.getRange(1, 1, 1, 4).setFontWeight("bold");
  sheet.setFrozenRows(1);
  sheet.setColumnWidth(2, 200);
  sheet.setColumnWidth(4, 520);
  sheet.getRange("D:D").setWrap(true);
}

/** Never let a guest's text run as a formula. */
function safe(v) {
  const s = v === undefined || v === null ? "" : String(v);
  return /^[=+\-@]/.test(s) && s.charAt(0) !== "'" ? "'" + s : s;
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

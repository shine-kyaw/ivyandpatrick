import assert from "node:assert/strict";
import { test } from "node:test";
import { EMPTY_RSVP, parse, prune, sheetSafe, validate, type RsvpInput } from "../src/lib/rsvp-schema.ts";

const base: RsvpInput = { ...EMPTY_RSVP, name: "Aung Aung", attending: "no" };

test("a declining guest needs only a name and an answer", () => {
  assert.deepEqual(validate(base), {});
});

test("an attending guest must answer the +1 question, and name the guest", () => {
  const v = { ...base, attending: "yes" as const };
  assert.equal(validate(v).plusOne, "choose");
  assert.equal(validate({ ...v, plusOne: "yes" }).plusOneName, "required");
  assert.deepEqual(validate({ ...v, plusOne: "yes", plusOneName: "Su Su" }), {});
});

test("hidden answers are dropped, not sent", () => {
  const v = prune({ ...base, plusOne: "yes", plusOneName: "Ghost", dietary: ["vegan"], dietaryOther: "x" });
  assert.equal(v.plusOne, "");
  assert.equal(v.plusOneName, "");
  assert.deepEqual(v.dietary, []);
  assert.equal(v.dietaryOther, "");
});

test("a phone number from a page cached before phone was retired is accepted and dropped", () => {
  const v = parse({ ...base, phone: "+95 9 123 456 789" })!;
  assert.ok(v);
  assert.equal("phone" in v, false);
});

test("asking for an email copy makes the email required", () => {
  assert.equal(validate({ ...base, sendReceipt: true }).email, "required");
  assert.equal(validate({ ...base, sendReceipt: true, email: "a@b.co" }).email, undefined);
});

test("names in any script are accepted; one character is not a name", () => {
  assert.equal(validate({ ...base, name: "ပိုင်သာထူး" }).name, undefined);
  assert.equal(validate({ ...base, name: "A" }).name, "tooShort");
  assert.equal(validate({ ...base, name: "x".repeat(81) }).name, "tooLong");
});

test("email is optional but must look like one", () => {
  assert.equal(validate({ ...base, email: "" }).email, undefined);
  assert.equal(validate({ ...base, email: "nope" }).email, "email");
  assert.equal(validate({ ...base, email: "a@b.co" }).email, undefined);
});

test("parse rejects unknown fields and wrong shapes", () => {
  assert.equal(parse({ ...base, admin: true }), null);
  assert.equal(parse([]), null);
  assert.equal(parse({ ...base, dietary: "vegan" }), null);
});

test("parse cleans control characters and keeps only known dietary options", () => {
  const v = parse({ ...base, attending: "yes", name: " Aung\u0000 Aung ", dietary: ["vegan", "bacon", "vegan"] })!;
  assert.equal(v.name, "Aung Aung");
  assert.deepEqual(v.dietary, ["vegan"]);
});

test("spreadsheet formulas are neutralised", () => {
  assert.equal(sheetSafe("=HYPERLINK(1)"), "'=HYPERLINK(1)");
  assert.equal(sheetSafe("@me"), "'@me");
  assert.equal(sheetSafe("Aung"), "Aung");
});

test("the API accepts elapsedMs and rejects the old startedAt field", () => {
  assert.ok(parse({ ...base, elapsedMs: 5000 }));
  assert.equal(parse({ ...base, startedAt: 1 }), null);
});

test("the plus-one's email is optional, checked when given, and dropped without a plus-one", () => {
  const v = { ...base, attending: "yes" as const, plusOne: "yes" as const, plusOneName: "Su Su" };
  assert.deepEqual(validate(v), {});
  assert.equal(validate({ ...v, plusOneEmail: "not-an-email" }).plusOneEmail, "email");
  assert.deepEqual(validate({ ...v, plusOneEmail: "susu@example.com" }), {});
  assert.equal(prune({ ...v, plusOne: "no", plusOneEmail: "susu@example.com" }).plusOneEmail, "");
});

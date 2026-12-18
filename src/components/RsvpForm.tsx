"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { fill } from "@/lib/format";
import {
  DIETARY_OPTIONS,
  EMPTY_RSVP,
  FIELD_ORDER,
  LIMITS,
  isVisible,
  prune,
  validate,
  validateField,
  type DietaryOption,
  type ErrorCode,
  type Errors,
  type Field,
  type RsvpInput,
} from "@/lib/rsvp-schema";
import { AcheikBand, KanoteRule, Sprig } from "./Ornament";
import type { Lang, SiteContent } from "./types";

const DRAFT_KEY = "pi:rsvp-draft";
const MIN_FORM_MS = 3000; // must match the API's bot threshold
const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const SAVED_KEY = "pi:rsvp-saved";
type FailureCode = "network" | "not_configured" | "rate_limited" | "locked" | "invalid" | "not_found";
type Status = { kind: "idle" } | { kind: "sending" } | { kind: "failed"; code: FailureCode };

/** The guest's own reply, kept on their device so they can come back and change it. */
type Saved = { id: string; token: string; values: RsvpInput };

/**
 * The form comes in a few short steps of related questions. A guest who
 * declines skips the middle one (guest and dietary only matter if coming).
 */
type StepKey = "you" | "party" | "last";
const STEP_FIELDS: Record<StepKey, Field[]> = {
  you: ["name", "attending"],
  party: ["plusOne", "plusOneName", "plusOneEmail", "dietary", "dietaryOther"],
  last: ["message", "email", "sendReceipt"],
};
const stepsFor = (v: RsvpInput): StepKey[] => (v.attending === "no" ? ["you", "last"] : ["you", "party", "last"]);
const stepOfField = (f: Field): StepKey => (Object.keys(STEP_FIELDS) as StepKey[]).find((k) => STEP_FIELDS[k].includes(f)) ?? "you";

const MY_DIGITS = "၀၁၂၃၄၅၆၇၈၉";
const digits = (n: number, lang: Lang) => (lang === "my" ? String(n).replace(/\d/g, (d) => MY_DIGITS[Number(d)]) : String(n));

/** Only the fields the API knows, so old keys in a stored draft never get sent. */
function known(v: RsvpInput): RsvpInput {
  const out = { ...EMPTY_RSVP };
  for (const f of FIELD_ORDER) (out as Record<Field, unknown>)[f] = v[f] ?? EMPTY_RSVP[f];
  return out;
}

const MAX: Partial<Record<Field, number>> = {
  name: LIMITS.name.max,
  plusOneName: LIMITS.name.max,
  plusOneEmail: LIMITS.email,
  email: LIMITS.email,
  dietaryOther: LIMITS.dietaryOther,
  message: LIMITS.message,
};

function readDraft(): RsvpInput | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as Partial<RsvpInput>;
    return known({ ...EMPTY_RSVP, ...d, dietary: Array.isArray(d.dietary) ? d.dietary : [] });
  } catch {
    return null;
  }
}

function readSaved(): Saved | null {
  try {
    const raw = localStorage.getItem(SAVED_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Saved;
    if (!s?.id || !s?.token || !s?.values) return null;
    return { ...s, values: known({ ...EMPTY_RSVP, ...s.values }) };
  } catch {
    return null;
  }
}

function writeSaved(s: Saved | null) {
  try {
    if (s) localStorage.setItem(SAVED_KEY, JSON.stringify(s));
    else localStorage.removeItem(SAVED_KEY);
  } catch {
    // storage unavailable: the reply is still sent, it just isn't remembered here
  }
}

function writeDraft(v: RsvpInput | null) {
  try {
    if (v) sessionStorage.setItem(DRAFT_KEY, JSON.stringify(v));
    else sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // storage unavailable: the form still works, it just won't survive a reload
  }
}

export default function RsvpForm({ lang, content }: { lang: Lang; content: SiteContent }) {
  const t = content.dicts[lang].rsvp;
  const uid = useId();
  const [values, setValues] = useState<RsvpInput>(EMPTY_RSVP);
  const [shown, setShown] = useState<Set<Field>>(new Set());
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  // Errors as they stood at the last submit: the summary only changes on submit,
  // so screen readers don't re-read the whole alert while a guest types a fix.
  const [summary, setSummary] = useState<{ field: Field; code: ErrorCode }[]>([]);
  const [serverErrors, setServerErrors] = useState<Errors>({});
  // False until the form has hydrated and restored any draft. Until then the
  // submit button stays disabled, so an early tap can't fall back to a native
  // submission.
  const [ready, setReady] = useState(false);
  // "saved" shows the guest's reply with "Change my response"; "form" is the form.
  const [mode, setMode] = useState<"loading" | "form" | "saved">("loading");
  const [saved, setSaved] = useState<Saved | null>(null);
  // Set while changing an earlier reply, so the same row is updated.
  const [editing, setEditing] = useState<{ id: string; token: string } | null>(null);
  const [linkInvalid, setLinkInvalid] = useState(false);
  const [copySentTo, setCopySentTo] = useState("");
  const [step, setStep] = useState<StepKey>("you");
  // "Something else" is ticked, or the guest has already written their own requirement.
  const [otherTicked, setOtherTicked] = useState(false);
  const otherOpen = otherTicked || values.dietaryOther !== "";
  const stepHeading = useRef<HTMLHeadingElement>(null);
  // Time on the form, measured on this device only (performance.now), so a
  // phone with a wrong clock can never be mistaken for a bot.
  const mountedAt = useRef(0);
  const honeypot = useRef<HTMLInputElement>(null);
  const doneHeading = useRef<HTMLHeadingElement>(null);
  const failRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    mountedAt.current = performance.now();
    let cancelled = false;

    async function init() {
      // A private edit link from the email copy: /?rsvp=<id>.<token>
      const params = new URLSearchParams(window.location.search);
      const link = params.get("rsvp");
      if (link) {
        const [id, token] = link.split(".");
        let data: { ok?: boolean; values?: RsvpInput } = {};
        let ok = false;
        try {
          const res = await fetch(`/api/rsvp?id=${encodeURIComponent(id ?? "")}&token=${encodeURIComponent(token ?? "")}`, { cache: "no-store" });
          data = (await res.json().catch(() => ({}))) as typeof data;
          ok = res.ok;
        } catch {
          // fall through to whatever is saved on this device
        }
        // Only the run that wasn't cancelled (React may mount twice) tidies the address bar.
        if (cancelled) return;
        params.delete("rsvp");
        const q = params.toString();
        window.history.replaceState(null, "", `${window.location.pathname}${q ? `?${q}` : ""}${window.location.hash}`);
        if (ok && data.ok && data.values) {
          const s: Saved = { id, token, values: known({ ...EMPTY_RSVP, ...data.values }) };
          writeSaved(s);
          setSaved(s);
          setMode("saved");
          setReady(true);
          return;
        }
        setLinkInvalid(true);
      }
      if (cancelled) return;
      const s = readSaved();
      if (s) {
        setSaved(s);
        setMode("saved");
      } else {
        const draft = readDraft();
        if (draft) setValues(draft);
        setMode("form");
      }
      setReady(true);
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    // Skips the first commit, which still holds the empty form, so a saved
    // draft is never overwritten before it has been restored.
    if (ready && mode === "form" && !editing) writeDraft(values);
  }, [ready, values, mode, editing]);

  useEffect(() => {
    if (status.kind === "failed") failRef.current?.focus();
  }, [status.kind]);

  const id = (f: string) => `${uid}-${f}`;
  const errorFor = (f: Field): ErrorCode | undefined => {
    if (!isVisible(f, values)) return undefined;
    if (serverErrors[f]) return serverErrors[f];
    return shown.has(f) ? validateField(f, values) : undefined;
  };
  const message = (f: Field, code: ErrorCode) => fill(t.errors[code], { max: MAX[f] ?? "" });

  function update<K extends Field>(field: K, value: RsvpInput[K]) {
    setValues((v) => ({ ...v, [field]: value }));
    if (serverErrors[field]) setServerErrors((e) => ({ ...e, [field]: undefined }));
    if (status.kind === "failed") setStatus({ kind: "idle" });
  }
  const reveal = (f: Field) => setShown((s) => (s.has(f) ? s : new Set(s).add(f)));

  function toggleDiet(opt: DietaryOption, on: boolean) {
    update("dietary", on ? [...values.dietary, opt] : values.dietary.filter((d) => d !== opt));
  }

  async function submit(e?: FormEvent) {
    e?.preventDefault();
    if (status.kind === "sending") return;
    const clean = prune(
      known({
        ...values,
        name: values.name.trim(),
        plusOneName: values.plusOneName.trim(),
        plusOneEmail: values.plusOneEmail.trim(),
        email: values.email.trim(),
      }),
    );
    const errors = validate(clean);
    const invalid = FIELD_ORDER.filter((f) => errors[f]);
    if (invalid.length) {
      setShown(new Set(FIELD_ORDER));
      setSummary(invalid.map((f) => ({ field: f, code: errors[f]! })));
      focusField(invalid[0]);
      return;
    }
    setSummary([]);
    setStatus({ kind: "sending" });
    try {
      // Someone replying within 3 s of the page loading (e.g. a restored draft)
      // just waits a moment under "Sending…" instead of tripping the bot check.
      const elapsed = performance.now() - mountedAt.current;
      if (elapsed < MIN_FORM_MS) await wait(MIN_FORM_MS - elapsed + 50);
      const res = await fetch("/api/rsvp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...clean,
          website: honeypot.current?.value ?? "",
          elapsedMs: Math.round(performance.now() - mountedAt.current),
          lang,
          ...(editing ? { editId: editing.id, editToken: editing.token } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        errors?: Errors;
        id?: string;
        token?: string;
      };
      if (res.ok && data.ok) {
        writeDraft(null);
        const s: Saved | null = data.id && data.token ? { id: data.id, token: data.token, values: clean } : null;
        if (s) {
          writeSaved(s);
          setSaved(s);
        }
        setCopySentTo(clean.sendReceipt ? clean.email : "");
        setEditing(null);
        setLinkInvalid(false);
        setStatus({ kind: "idle" });
        setMode("saved");
        requestAnimationFrame(() => {
          document.getElementById("rsvp")?.scrollIntoView({ block: "start", behavior: prefersReducedMotion() ? "auto" : "smooth" });
          doneHeading.current?.focus({ preventScroll: true });
        });
        return;
      }
      if (res.status === 404 && data.error === "not_found") {
        // The earlier reply can't be found any more: the next send creates a new one.
        setEditing(null);
        writeSaved(null);
        setSaved(null);
        setStatus({ kind: "failed", code: "not_found" });
        return;
      }
      if (res.status === 422 && data.errors) {
        const server = data.errors;
        setServerErrors(server);
        setShown(new Set(FIELD_ORDER));
        setSummary(FIELD_ORDER.filter((f) => server[f]).map((f) => ({ field: f, code: server[f]! })));
        setStatus({ kind: "idle" });
        const first = FIELD_ORDER.find((f) => data.errors?.[f]);
        if (first) focusField(first);
        return;
      }
      const known: FailureCode[] = ["not_configured", "rate_limited", "locked", "invalid", "not_found"];
      setStatus({ kind: "failed", code: known.includes(data.error as FailureCode) ? (data.error as FailureCode) : "network" });
    } catch {
      setStatus({ kind: "failed", code: "network" });
    }
  }

  const steps = stepsFor(values);
  const stepIndex = Math.max(0, steps.indexOf(step));
  const current = steps[stepIndex];
  const isLast = stepIndex === steps.length - 1;

  function goTo(next: StepKey) {
    setStep(next);
    setSummary([]);
    if (status.kind === "failed") setStatus({ kind: "idle" });
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        document.getElementById("rsvp-form")?.scrollIntoView({ block: "start", behavior: prefersReducedMotion() ? "auto" : "smooth" });
        stepHeading.current?.focus({ preventScroll: true });
      }),
    );
  }

  /** Checks only this step's questions, then moves on. */
  function next() {
    const v = prune(values);
    const invalid = STEP_FIELDS[current].filter((f) => validateField(f, v));
    if (invalid.length) {
      setShown((s) => new Set([...s, ...STEP_FIELDS[current]]));
      focusField(invalid[0]);
      return;
    }
    goTo(steps[stepIndex + 1]);
  }

  function onFormSubmit(e: FormEvent) {
    e.preventDefault();
    if (isLast) void submit();
    else next();
  }

  function focusField(f: Field) {
    // A problem on an earlier step brings the guest back to it first.
    setStep(stepOfField(f));
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const el =
        document.getElementById(id(f)) ??
        (document.querySelector(`[data-field="${f}"] input`) as HTMLElement | null);
      el?.focus({ preventScroll: true });
      el?.scrollIntoView({ block: "center", behavior: prefersReducedMotion() ? "auto" : "smooth" });
    }));
  }

  function openForm(next: RsvpInput, edit: { id: string; token: string } | null) {
    setValues(next);
    setEditing(edit);
    setShown(new Set());
    setServerErrors({});
    setSummary([]);
    setCopySentTo("");
    mountedAt.current = performance.now();
    setStatus({ kind: "idle" });
    setStep("you");
    setOtherTicked(false);
    setMode("form");
    requestAnimationFrame(() => document.getElementById(id("name"))?.focus());
  }

  const changeResponse = () => saved && openForm({ ...saved.values, sendReceipt: false }, { id: saved.id, token: saved.token });
  const replyForOther = () => openForm(EMPTY_RSVP, null);

  const contact = content.wedding.contact;

  return (
    <section id="rsvp" className="rsvp" aria-labelledby="rsvp-title">
      <AcheikBand className="section-band" />
      <Sprig name="b" className="rsvp__sprig rsvp__sprig--l" />
      <Sprig name="c" className="rsvp__sprig rsvp__sprig--r" />

      <div className="rsvp__panel" data-rise>
        <header className="rsvp__head">
          <h2 id="rsvp-title" className="section-title">
            {t.heading}
          </h2>
          <KanoteRule />
          {mode === "form" && (
            <>
              <p className="rsvp__intro">{t.intro}</p>
              {content.deadline && <p className="rsvp__deadline">{fill(t.deadline, { date: content.deadline[lang] })}</p>}
              {content.late && <p className="rsvp__late">{t.late}</p>}
              {linkInvalid && <p className="rsvp__late">{t.linkInvalid}</p>}
            </>
          )}
        </header>

        {mode === "loading" ? (
          <p className="rsvp__loading" role="status">
            {t.loadingSaved}
          </p>
        ) : mode === "saved" && saved ? (
          <SavedReply
            t={t}
            saved={saved.values}
            copySentTo={copySentTo}
            headingRef={doneHeading}
            onChange={changeResponse}
            onOther={replyForOther}
          />
        ) : (
          <form id="rsvp-form" className="form" method="post" onSubmit={onFormSubmit} noValidate aria-describedby={id("req")}>
            <div className="form__steps">
              <ol className="steps" aria-hidden="true">
                {steps.map((k, i) => (
                  <li key={k} className="steps__dot" data-state={i < stepIndex ? "done" : i === stepIndex ? "current" : undefined} />
                ))}
              </ol>
              <p className="form__step-count">{fill(t.stepOf, { n: digits(stepIndex + 1, lang), total: digits(steps.length, lang) })}</p>
              <h3 className="form__step-title" tabIndex={-1} ref={stepHeading}>
                {t.steps[current]}
              </h3>
            </div>

            {current === "you" && (
              <p id={id("req")} className="form__note">
                {t.requiredNote}
              </p>
            )}

            {summary.some((x) => STEP_FIELDS[current].includes(x.field) && errorFor(x.field)) && (
              <div className="form__summary" role="alert">
                <p className="form__summary-title">{t.summaryTitle}</p>
                <ul>
                  {summary
                    .filter((x) => STEP_FIELDS[current].includes(x.field) && errorFor(x.field))
                    .map((x) => (
                      <li key={x.field}>
                        <a
                          href={`#${id(x.field)}`}
                          onClick={(e) => {
                            e.preventDefault();
                            focusField(x.field);
                          }}
                        >
                          {labelFor(x.field, t)}
                          {errorFor(x.field) === x.code && <> — {message(x.field, x.code)}</>}
                        </a>
                      </li>
                    ))}
                </ul>
              </div>
            )}

            {current === "you" && (
              <div className="form__step">
                <TextField
                  id={id("name")}
                  label={t.name}
                  value={values.name}
                  error={errorFor("name") && message("name", errorFor("name")!)}
                  onChange={(v) => update("name", v)}
                  onBlur={() => reveal("name")}
                  autoComplete="name"
                  maxLength={LIMITS.name.max + 20}
                  required
                />

                <ChoiceGroup
                  field="attending"
                  legend={t.attending}
                  name={id("attending")}
                  value={values.attending}
                  options={[
                    { value: "yes", label: t.yes, mark: "yes" },
                    { value: "no", label: t.no, mark: "no" },
                  ]}
                  error={errorFor("attending") && message("attending", errorFor("attending")!)}
                  onChange={(v) => {
                    update("attending", v as RsvpInput["attending"]);
                    reveal("attending");
                  }}
                  large
                />
              </div>
            )}

            {current === "party" && (
              <div className="form__step">
                <ChoiceGroup
                  field="plusOne"
                  legend={t.plusOne}
                  name={id("plusOne")}
                  value={values.plusOne}
                  options={[
                    { value: "yes", label: t.plusOneYes },
                    { value: "no", label: t.plusOneNo },
                  ]}
                  error={errorFor("plusOne") && message("plusOne", errorFor("plusOne")!)}
                  onChange={(v) => {
                    update("plusOne", v as RsvpInput["plusOne"]);
                    reveal("plusOne");
                  }}
                />
                {values.plusOne === "yes" && (
                  <div className="form__reveal">
                    <TextField
                      id={id("plusOneName")}
                      label={t.plusOneName}
                      value={values.plusOneName}
                      error={errorFor("plusOneName") && message("plusOneName", errorFor("plusOneName")!)}
                      onChange={(v) => update("plusOneName", v)}
                      onBlur={() => reveal("plusOneName")}
                      autoComplete="off"
                      maxLength={LIMITS.name.max + 20}
                      required
                    />
                    <TextField
                      id={id("plusOneEmail")}
                      label={t.plusOneEmail}
                      optional={t.optional}
                      hint={t.plusOneEmailHint}
                      value={values.plusOneEmail}
                      error={errorFor("plusOneEmail") && message("plusOneEmail", errorFor("plusOneEmail")!)}
                      onChange={(v) => update("plusOneEmail", v)}
                      onBlur={() => reveal("plusOneEmail")}
                      type="email"
                      inputMode="email"
                      autoComplete="off"
                      autoCapitalize="none"
                      maxLength={LIMITS.email}
                    />
                  </div>
                )}
                <fieldset className="field field--group" data-field="dietary" aria-describedby={id("dietary-hint")}>
                  <legend className="field__label">
                    {t.dietary} <span className="field__optional">({t.optional})</span>
                  </legend>
                  <p className="field__hint" id={id("dietary-hint")}>
                    {t.dietaryHint}
                  </p>
                  <div className="choices choices--checks">
                    {DIETARY_OPTIONS.map((opt) => (
                      <label key={opt} className="choice choice--check" data-checked={values.dietary.includes(opt) || undefined}>
                        <input
                          className="choice__input"
                          type="checkbox"
                          name="dietary"
                          value={opt}
                          checked={values.dietary.includes(opt)}
                          onChange={(e) => toggleDiet(opt, e.target.checked)}
                        />
                        <span className="choice__mark" aria-hidden="true" />
                        <span className="choice__text">{t.dietaryOptions[opt]}</span>
                      </label>
                    ))}
                    <label className="choice choice--check" data-checked={otherOpen || undefined}>
                      <input
                        className="choice__input"
                        type="checkbox"
                        name="dietaryOtherOn"
                        checked={otherOpen}
                        aria-controls={id("dietaryOther")}
                        aria-expanded={otherOpen}
                        onChange={(e) => {
                          setOtherTicked(e.target.checked);
                          if (e.target.checked) requestAnimationFrame(() => document.getElementById(id("dietaryOther"))?.focus());
                          else update("dietaryOther", "");
                        }}
                      />
                      <span className="choice__mark" aria-hidden="true" />
                      <span className="choice__text">{t.dietaryOtherOption}</span>
                    </label>
                  </div>
                </fieldset>
                {otherOpen && (
                <div className="form__reveal">
                <TextField
                  id={id("dietaryOther")}
                  label={t.dietaryOther}
                  hint={t.dietaryOtherHint}
                  value={values.dietaryOther}
                  error={errorFor("dietaryOther") && message("dietaryOther", errorFor("dietaryOther")!)}
                  onChange={(v) => update("dietaryOther", v)}
                  onBlur={() => reveal("dietaryOther")}
                  autoComplete="off"
                  maxLength={LIMITS.dietaryOther * 5}
                  counter={fill(t.counter, { n: [...values.dietaryOther].length, max: LIMITS.dietaryOther })}
                  counterOver={[...values.dietaryOther].length > LIMITS.dietaryOther}
                />
                </div>
                )}
              </div>
            )}

            {current === "last" && (
              <div className="form__step">
                <TextField
                  id={id("message")}
                  label={t.message}
                  hint={t.messageHint}
                  optional={t.optional}
                  value={values.message}
                  error={errorFor("message") && message("message", errorFor("message")!)}
                  onChange={(v) => update("message", v)}
                  onBlur={() => reveal("message")}
                  multiline
                  maxLength={LIMITS.message * 5}
                  counter={fill(t.counter, { n: [...values.message].length, max: LIMITS.message })}
                  counterOver={[...values.message].length > LIMITS.message}
                />

                <TextField
                  id={id("email")}
                  label={t.email}
                  optional={t.optional}
                  value={values.email}
                  error={errorFor("email") && message("email", errorFor("email")!)}
                  onChange={(v) => update("email", v)}
                  onBlur={() => reveal("email")}
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  maxLength={LIMITS.email}
                />

                <div className="field" data-field="sendReceipt">
                  <label className="choice choice--check choice--receipt" data-checked={values.sendReceipt || undefined}>
                    <input
                      id={id("sendReceipt")}
                      className="choice__input"
                      type="checkbox"
                      name="sendReceipt"
                      checked={values.sendReceipt}
                      aria-describedby={id("sendReceipt-hint")}
                      onChange={(e) => {
                        update("sendReceipt", e.target.checked);
                        if (e.target.checked && !values.email) reveal("email");
                      }}
                    />
                    <span className="choice__mark" aria-hidden="true" />
                    <span className="choice__text">
                      {t.receipt}
                      <span className="choice__hint" id={id("sendReceipt-hint")}>
                        {t.receiptHint}
                      </span>
                    </span>
                  </label>
                </div>
              </div>
            )}

            {/* Honeypot: invisible to people, irresistible to bots. */}
            <div className="hp" aria-hidden="true">
              <label>
                Website
                <input ref={honeypot} type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
              </label>
            </div>

            {isLast && status.kind === "failed" && (
              <div className="form__failure" tabIndex={-1} ref={failRef}>
                <p>{t.failure[status.code]}</p>
                {contact && status.code !== "locked" && (
                  <p className="form__failure-contact">{fill(t.contactFallback, { email: contact.email })}</p>
                )}
                {status.code === "locked" ? null : (
                  <button type="button" className="btn btn--ghost" onClick={() => submit()}>
                    {t.retry}
                  </button>
                )}
              </div>
            )}

            <div className="form__submit">
              <div className="form__nav">
                {stepIndex > 0 && (
                  <button type="button" className="btn btn--ghost form__back" onClick={() => goTo(steps[stepIndex - 1])} disabled={status.kind === "sending"}>
                    {t.back}
                  </button>
                )}
                <button
                  type="submit"
                  className="btn btn--primary btn--wide"
                  disabled={!ready || status.kind === "sending"}
                  aria-busy={status.kind === "sending"}
                >
                  {!isLast ? t.next : status.kind === "sending" ? t.sending : editing ? t.updateSubmit : t.submit}
                </button>
              </div>
              {isLast && <p className="form__privacy">{t.privacy}</p>}
            </div>
          </form>
        )}
      </div>
    </section>
  );
}

type T = SiteContent["dicts"]["en"]["rsvp"];

function labelFor(f: Field, t: T): string {
  const map: Record<Field, string> = {
    name: t.name,
    attending: t.attending,
    plusOne: t.plusOne,
    plusOneName: t.plusOneName,
    plusOneEmail: t.plusOneEmail,
    email: t.email,
    sendReceipt: t.receipt,
    dietary: t.dietary,
    dietaryOther: t.dietaryOther,
    message: t.message,
  };
  return map[f];
}

function SavedReply({
  t,
  saved,
  copySentTo,
  headingRef,
  onChange,
  onOther,
}: {
  t: T;
  saved: RsvpInput;
  copySentTo: string;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  onChange: () => void;
  onOther: () => void;
}) {
  const yes = saved.attending === "yes";
  const diet = [...saved.dietary.map((d) => t.dietaryOptions[d]), saved.dietaryOther].filter(Boolean).join(", ");
  const line = !yes ? t.savedNo : saved.plusOne === "yes" && saved.plusOneName ? fill(t.savedYesGuest, { guest: saved.plusOneName }) : t.savedYes;
  return (
    <div className="saved" role="status">
      <span className="saved__mark" aria-hidden="true">
        <svg viewBox="0 0 24 24" focusable="false">
          <path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <p className="saved__eyebrow">{t.savedEyebrow}</p>
      <h3 className="saved__title" tabIndex={-1} ref={headingRef}>
        {fill(t.savedTitle, { name: saved.name })}
      </h3>
      <p className="saved__line">{line}</p>
      {copySentTo && <p className="saved__copy">{fill(t.savedCopy, { email: copySentTo })}</p>}
      {yes && saved.plusOne === "yes" && saved.plusOneEmail && (
        <p className="saved__copy">{fill(t.savedGuestCopy, { guest: saved.plusOneName, email: saved.plusOneEmail })}</p>
      )}
      {(copySentTo || (yes && saved.plusOneEmail)) && <p className="saved__copy">{t.savedSpam}</p>}
      <dl className="done__summary">
        <div>
          <dt>{t.summaryName}</dt>
          <dd>{saved.name}</dd>
        </div>
        <div>
          <dt>{t.summaryAttending}</dt>
          <dd>{yes ? t.summaryYes : t.summaryNo}</dd>
        </div>
        {yes && (
          <div>
            <dt>{t.summaryGuest}</dt>
            <dd>{saved.plusOne === "yes" ? saved.plusOneName : t.summaryNone}</dd>
          </div>
        )}
        {yes && (
          <div>
            <dt>{t.summaryDietary}</dt>
            <dd>{diet || t.summaryNone}</dd>
          </div>
        )}
      </dl>
      <p className="saved__note">{t.savedNote}</p>
      <div className="saved__actions">
        <button type="button" className="btn btn--primary" onClick={onChange}>
          {t.change}
        </button>
        <button type="button" className="btn btn--link" onClick={onOther}>
          {t.replyForOther}
        </button>
      </div>
    </div>
  );
}

type TextFieldProps = {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  onBlur: () => void;
  error?: string | false;
  hint?: string;
  optional?: string;
  required?: boolean;
  multiline?: boolean;
  counter?: string;
  counterOver?: boolean;
  type?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  autoComplete?: string;
  autoCapitalize?: string;
  maxLength?: number;
};

/** Enter on a single-line field moves on, as its "next" key promises, instead of submitting. */
function focusNextField(from: HTMLElement) {
  const form = (from as HTMLInputElement).form;
  if (!form) return;
  const fields = Array.from(form.elements).filter((el): el is HTMLElement => {
    if (!(el instanceof HTMLElement) || el.tabIndex < 0 || el.getClientRects().length === 0) return false;
    if (el instanceof HTMLInputElement) {
      if (el.disabled || el.type === "hidden") return false;
      // In a radio group, only the checked radio (or the first, if none) is a tab stop.
      if (el.type === "radio") {
        const group = Array.from(form.querySelectorAll<HTMLInputElement>(`input[type=radio][name="${CSS.escape(el.name)}"]`));
        const stop = group.find((r) => r.checked) ?? group[0];
        return el === stop;
      }
    }
    return !(el as HTMLButtonElement).disabled;
  });
  fields[fields.indexOf(from) + 1]?.focus();
}

function TextField(p: TextFieldProps) {
  const describedBy = [p.hint && `${p.id}-hint`, p.counter && `${p.id}-count`, p.error && `${p.id}-err`]
    .filter(Boolean)
    .join(" ");
  const common = {
    id: p.id,
    name: p.id,
    className: "field__input",
    value: p.value,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => p.onChange(e.target.value),
    onBlur: p.onBlur,
    "aria-invalid": p.error ? true : undefined,
    "aria-required": p.required || undefined,
    "aria-describedby": describedBy || undefined,
    maxLength: p.maxLength,
    autoComplete: p.autoComplete,
  };
  return (
    <div className={`field${p.error ? " field--error" : ""}`} data-field={p.id}>
      <label className="field__label" htmlFor={p.id}>
        {p.label}
        {p.optional && <span className="field__optional"> ({p.optional})</span>}
      </label>
      {p.hint && (
        <p className="field__hint" id={`${p.id}-hint`}>
          {p.hint}
        </p>
      )}
      {p.multiline ? (
        <textarea {...common} rows={4} />
      ) : (
        <input
          {...common}
          type={p.type ?? "text"}
          inputMode={p.inputMode}
          autoCapitalize={p.autoCapitalize}
          spellCheck={p.type === "email" || p.type === "tel" ? false : undefined}
          enterKeyHint="next"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              focusNextField(e.currentTarget);
            }
          }}
        />
      )}
      {p.counter && (
        <p className={`field__count${p.counterOver ? " field__count--over" : ""}`} id={`${p.id}-count`}>
          {p.counter}
        </p>
      )}
      <FieldError id={`${p.id}-err`}>{p.error}</FieldError>
    </div>
  );
}

function FieldError({ id, children }: { id: string; children: ReactNode }) {
  if (!children) return null;
  return (
    <p className="field__error" id={id}>
      <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
        <circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" strokeWidth="1.4" />
        <path d="M8 4.2v4.6M8 10.9v.9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      <span>{children}</span>
    </p>
  );
}

type ChoiceGroupProps = {
  field: Field;
  legend: string;
  name: string;
  value: string;
  options: { value: string; label: string; mark?: "yes" | "no" }[];
  error?: string | false;
  onChange: (v: string) => void;
  large?: boolean;
};

function ChoiceGroup({ field, legend, name, value, options, error, onChange, large }: ChoiceGroupProps) {
  const errId = `${name}-err`;
  return (
    <fieldset
      className={`field field--group${error ? " field--error" : ""}`}
      data-field={field}
      role="radiogroup"
      aria-labelledby={`${name}-legend`}
      aria-describedby={error ? errId : undefined}
      aria-required="true"
      aria-invalid={error ? true : undefined}
    >
      <legend className="field__label" id={`${name}-legend`}>
        {legend}
      </legend>
      <div className={`choices${large ? " choices--large" : ""}`}>
        {options.map((o, i) => (
          <label key={o.value} className="choice" data-checked={value === o.value || undefined}>
            <input
              className="choice__input"
              type="radio"
              name={name}
              id={i === 0 ? name : undefined}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
            />
            <span className={`choice__mark${o.mark ? ` choice__mark--${o.mark}` : ""}`} aria-hidden="true" />
            <span className="choice__text">{o.label}</span>
          </label>
        ))}
      </div>
      <FieldError id={errId}>{error}</FieldError>
    </fieldset>
  );
}

"use client";

import { useEffect, useState } from "react";
import { Pyatthat } from "./Ornament";
import type { Lang, SiteContent } from "./types";

type Props = { lang: Lang; content: SiteContent };

const pad = (n: number) => String(n).padStart(2, "0");
const MY_DIGITS = "၀၁၂၃၄၅၆၇၈၉";
const localise = (s: string, lang: Lang) => (lang === "my" ? s.replace(/\d/g, (d) => MY_DIGITS[Number(d)]) : s);

/** Days / hours / minutes / seconds to the ceremony. Rendered after mount so server and phone never disagree. */
function Countdown({ lang, content }: Props) {
  const t = content.dicts[lang].landing;
  const { wedding } = content;
  const target = new Date(`${wedding.date}T${wedding.ceremony.start}:00${wedding.utcOffset ?? "+00:00"}`).getTime();
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const left = now === null ? null : Math.max(0, target - now);
  if (left === 0) return <p className="countdown__today">{t.today}</p>;

  const parts = [
    { label: t.days, value: left === null ? "—" : String(Math.floor(left / 86_400_000)) },
    { label: t.hours, value: left === null ? "—" : pad(Math.floor(left / 3_600_000) % 24) },
    { label: t.mins, value: left === null ? "—" : pad(Math.floor(left / 60_000) % 60) },
    { label: t.secs, value: left === null ? "—" : pad(Math.floor(left / 1000) % 60) },
  ];

  return (
    <div className="countdown">
      <p className="countdown__label">{t.countdown}</p>
      <ol className="countdown__grid" aria-hidden="true">
        {parts.map((p) => (
          <li key={p.label} className="countdown__cell">
            <span className="countdown__num">{localise(p.value, lang)}</span>
            <span className="countdown__unit">{p.label}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export default function Landing({ lang, content }: Props) {
  const t = content.dicts[lang];
  const L = t.landing;
  const { wedding, couple } = content;
  const [copied, setCopied] = useState(false);
  const address = [wedding.venue.name, wedding.venue.hotel, wedding.venue.address?.en].filter(Boolean).join(", ");

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      // clipboard blocked (some in-app browsers): the address is on screen to copy by hand
    }
  }

  return (
    <section id="home" className="hero landing" aria-labelledby="hero-title">
      <div className="invite">
        <img className="invite__top" src="/art/frame-top.webp" width={881} height={510} alt="" fetchPriority="high" decoding="async" />
        <div className="invite__body">
          <Pyatthat className="landing__crown" />
          <p className="landing__eyebrow" data-rise-hero>
            {L.weddingOf}
          </p>
          <h1 id="hero-title" className="landing__names" tabIndex={-1} data-rise-hero>
            {lang === "my" ? (
              <>
                <span lang="my" className="landing__name-my">{couple.groom.nameMy}</span>
                <span className="landing__alias" lang="en">@ {couple.groom.name}</span>
                <span className="landing__amp">{t.hero.and}</span>
                <span lang="my" className="landing__name-my">{couple.bride.nameMy}</span>
                <span className="landing__alias" lang="en">@ {couple.bride.name}</span>
              </>
            ) : (
              <>
                <span className="landing__name">{couple.groom.fullName}</span>
                <span className="landing__alias">@ {couple.groom.name}</span>
                <span className="landing__amp">&amp;</span>
                <span className="landing__name">{couple.bride.fullName}</span>
                <span className="landing__alias">@ {couple.bride.name}</span>
              </>
            )}
          </h1>

          <div className="landing__date" data-rise-hero>
            <span className="landing__date-side">{L.weekday}</span>
            <span className="landing__date-day">{L.day}</span>
            <span className="landing__date-side">{L.month}</span>
          </div>
          <p className="landing__year" data-rise-hero>
            {L.year}
          </p>

          <dl className="landing__facts" data-rise-hero>
            <div>
              <dt>{t.hero.timeLabel}</dt>
              <dd>
                {t.date.time}
                {wedding.timezoneLabel && <span className="landing__tz">{wedding.timezoneLabel[lang]}</span>}
              </dd>
            </div>
            <div>
              <dt>{t.hero.venueLabel}</dt>
              <dd lang="en">
                {wedding.venue.name}
                {wedding.venue.hotel && <span className="invite__hotel">{wedding.venue.hotel}</span>}
                {wedding.venue.address && (
                  <span className="landing__address" lang={lang}>
                    {wedding.venue.address[lang]}
                  </span>
                )}
              </dd>
            </div>
            <div>
              <dt>{t.hero.dressLabel}</dt>
              <dd>{t.details.wear}</dd>
            </div>
          </dl>

          <div className="landing__actions" data-rise-hero>
            <a id="hero-cta" className="btn btn--primary" href="#rsvp">
              {L.rsvp}
            </a>
            <div className="landing__links">
              {wedding.venue.mapUrl && (
                <a className="pill" href={wedding.venue.mapUrl} target="_blank" rel="noopener noreferrer">
                  {L.directions}
                </a>
              )}
              <a className="pill" href="/calendar.ics" download>
                {t.details.calendar}
              </a>
              <button type="button" className="pill" onClick={copyAddress} aria-live="polite">
                {copied ? L.copied : L.copyAddress}
              </button>
            </div>
          </div>
        </div>
        <img className="invite__bottom" src="/art/frame-bottom.webp" width={881} height={482} alt="" decoding="async" />
      </div>
      <div className="landing__countdown" data-rise>
        <Countdown lang={lang} content={content} />
      </div>
    </section>
  );
}

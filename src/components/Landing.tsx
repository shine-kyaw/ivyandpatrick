"use client";

import { Fragment, useEffect, useState } from "react";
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

/** Text that may wrap only between phrases. */
function Phrases({ of }: { of: readonly string[] }) {
  return of.map((p) => (
    <Fragment key={p}>
      <span className="phrase">{p.trimEnd()}</span>
      {p.endsWith(" ") ? " " : <wbr />}
    </Fragment>
  ));
}

/** The Burmese front page: the printed card's own wording and order, line for line (some lines are English on the card too). */
function CardBurmese({ content }: { content: SiteContent }) {
  const { couple, wedding, cardText } = content;
  const h = content.dicts.my.hero;
  const facts = [
    { label: h.dateLabel, lines: [cardText.dateMyanmar, cardText.date] },
    { label: h.timeLabel, lines: [cardText.time] },
    { label: h.venueLabel, lines: [cardText.venue, cardText.city] },
  ];
  return (
    <div className="mycard" lang="my">
      <p className="mycard__title" data-rise-hero>{content.cardTitle}</p>
      <h1 id="hero-title" className="mycard__names" tabIndex={-1} data-rise-hero>
        <span className="mycard__line">{h.sonOf.replace("{parents}", couple.groom.parentsMy)}</span>
        <span className="mycard__name">{couple.groom.cardNameMy}</span>
        <span className="mycard__job" lang="en">
          {cardText.groomTitle.map((l) => (
            <span key={l}>{l}</span>
          ))}
        </span>
        <span className="mycard__and">{h.and}</span>
        <span className="mycard__line">{h.daughterOf.replace("{parents}", couple.bride.parentsMy)}</span>
        <span className="mycard__name">{couple.bride.cardNameMy}</span>
        <span className="mycard__job" lang="en">
          {cardText.brideTitle.map((l) => (
            <span key={l}>{l}</span>
          ))}
        </span>
      </h1>
      <p className="mycard__text" data-rise-hero><Phrases of={cardText.bodyPhrases} /></p>
      <dl className="mycard__facts" data-rise-hero>
        {facts.map((f) => (
          <div key={f.label}>
            <dt>{f.label}</dt>
            <dd>
              {f.lines.map((l) => (
                <span key={l} lang={/^[A-Z]/.test(l) ? "en" : undefined}>{l}</span>
              ))}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mycard__dress" lang="en" data-rise-hero>{cardText.dress}</p>
      {!wedding.gifts && <p className="mycard__text mycard__text--gifts" data-rise-hero><Phrases of={cardText.giftPhrases} /></p>}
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
        <img className="invite__top" src="/art/frame-top-2.webp" width={1000} height={717} alt="" fetchPriority="high" decoding="async" />
        <div className="invite__body">
          <img className="invite__rail" src="/art/frame-rail.webp" width={1000} height={40} alt="" />
          <img className="landing__monogram" src="/art/monogram.svg" width={80} height={85} alt="" decoding="async" />
          {lang === "my" ? <CardBurmese content={content} /> : (
          <>
          <p className="landing__eyebrow" data-rise-hero>
            {L.weddingOf}
          </p>
          <h1 id="hero-title" className="landing__names" tabIndex={-1} data-rise-hero>
            <span className="landing__name">{couple.groom.fullName}</span>
            <span className="landing__alias">@ {couple.groom.name}</span>
            <span className="landing__amp">&amp;</span>
            <span className="landing__name">{couple.bride.fullName}</span>
            <span className="landing__alias">@ {couple.bride.name}</span>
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
          </>
          )}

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
        <img className="invite__bottom" src="/art/frame-bottom-2.webp" width={1000} height={824} alt="" decoding="async" />
      </div>
      <div className="landing__countdown" data-rise>
        <Countdown lang={lang} content={content} />
      </div>
    </section>
  );
}

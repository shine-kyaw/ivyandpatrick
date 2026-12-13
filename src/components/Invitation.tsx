"use client";

import { useEffect } from "react";
import Couple, { PhotoBand } from "./Couple";
import Landing from "./Landing";
import LangToggle, { useLang } from "./LangToggle";
import Reveal from "./Reveal";
import RsvpForm from "./RsvpForm";
import { Contact, Faq, Footer } from "./Sections";
import TabBar from "./TabBar";
import type { Lang, SiteContent } from "./types";

/** Sections drift up gently as they arrive. Content is never hidden without JS. */
function useRise() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const els = Array.from(document.querySelectorAll<HTMLElement>("[data-rise]"));
    const below = els.filter((el) => el.getBoundingClientRect().top > window.innerHeight * 0.92);
    below.forEach((el) => el.classList.add("rise-pending"));
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.classList.add("rise-in");
          e.target.classList.remove("rise-pending");
          io.unobserve(e.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    below.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
}

/**
 * Laid out after the reference invitation: the day's details first, the RSVP
 * straight after, then the couple, a photograph, questions and a bottom tab bar.
 */
export default function Invitation({ initialLang, content }: { initialLang: Lang; content: SiteContent }) {
  const [lang, setLang] = useLang(initialLang);
  const t = content.dicts[lang];
  useRise();

  return (
    <>
      <Reveal skipLabel={t.reveal.skip} />
      <LangToggle lang={lang} onChange={setLang} labels={{ en: content.dicts.en.meta, my: content.dicts.my.meta }} />
      <main className="page" lang={lang}>
        <Landing lang={lang} content={content} />
        <RsvpForm lang={lang} content={content} />
        <Couple lang={lang} content={content} />
        <PhotoBand lang={lang} content={content} />
        <Faq lang={lang} content={content} />
        <Contact lang={lang} content={content} />
      </main>
      <Footer lang={lang} content={content} />
      <TabBar labels={t.tabs} />
    </>
  );
}

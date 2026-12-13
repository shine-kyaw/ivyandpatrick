"use client";

import { useEffect, useState } from "react";
import type { Dict } from "@/content/en";

const TABS = [
  { id: "home", icon: "M4 11l8-6.5L20 11v8.5a.5.5 0 0 1-.5.5H15v-5.5H9V20H4.5a.5.5 0 0 1-.5-.5z" },
  { id: "rsvp", icon: "M3.5 6.5h17v11h-17zM3.5 7l8.5 6.5L20.5 7" },
  { id: "couple", icon: "M12 19.5s-7-4.3-7-9.6A3.9 3.9 0 0 1 12 7.6a3.9 3.9 0 0 1 7 2.3c0 5.3-7 9.6-7 9.6z" },
  { id: "faq", icon: "M4.5 5.5h15v10h-9l-4 3.5v-3.5h-2z" },
] as const;

type Props = { labels: Dict["tabs"] };

/** The bottom bar from the reference: always one tap from Home, RSVP, the couple and the questions. */
export default function TabBar({ labels }: Props) {
  const [active, setActive] = useState<string>("home");
  const [typing, setTyping] = useState(false);

  useEffect(() => {
    const sections = TABS.map((t) => document.getElementById(t.id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: "-35% 0px -45% 0px", threshold: [0, 0.25, 0.5] },
    );
    sections.forEach((s) => io.observe(s));

    // Step aside while the on-screen keyboard is up.
    const onFocus = (e: FocusEvent) =>
      setTyping((e.target as HTMLElement).matches?.("input:not([type=radio]):not([type=checkbox]), textarea") ?? false);
    const onBlur = () => setTyping(false);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("focusout", onBlur);
    return () => {
      io.disconnect();
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("focusout", onBlur);
    };
  }, []);

  return (
    <nav className="tabbar" aria-label={labels.label} data-hidden={typing || undefined}>
      {TABS.map((tab) => (
        <a
          key={tab.id}
          href={`#${tab.id}`}
          className="tabbar__tab"
          aria-current={active === tab.id ? "location" : undefined}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d={tab.icon} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round" />
          </svg>
          <span>{labels[tab.id]}</span>
        </a>
      ))}
    </nav>
  );
}

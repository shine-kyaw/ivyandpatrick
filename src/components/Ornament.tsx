/** The small gold divider from the printed card: a rule, a lens and two seeds. */
export function Divider({ className = "" }: { className?: string }) {
  return (
    <svg className={`divider ${className}`} viewBox="0 0 240 14" aria-hidden="true" focusable="false">
      <path d="M0 7h92M148 7h92" stroke="currentColor" strokeWidth="1" />
      <path d="M104 7c5-4.6 11-6 16-6s11 1.4 16 6c-5 4.6-11 6-16 6s-11-1.4-16-6z" fill="currentColor" />
      <ellipse cx="97" cy="7" rx="4" ry="2.2" fill="currentColor" />
      <ellipse cx="143" cy="7" rx="4" ry="2.2" fill="currentColor" />
    </svg>
  );
}

type SprigProps = { name: "a" | "b" | "c" | "d"; className?: string };
const SIZES = { a: [347, 377], b: [300, 432], c: [313, 302], d: [256, 224] } as const;

/** A vine lifted from the couple's chinoiserie card. Purely decorative. */
export function Sprig({ name, className = "" }: SprigProps) {
  const [w, h] = SIZES[name];
  return (
    <img
      className={`sprig sprig--${name} ${className}`}
      src={`/art/sprig-${name}.webp`}
      width={w}
      height={h}
      alt=""
      loading="lazy"
      decoding="async"
      aria-hidden="true"
    />
  );
}

/* ------------------------------------------------------------------ Burmese ornaments */

/**
 * One tier of a pyatthat (tiered palace roof): a concave sweep down from the
 * ridge to eaves whose tips curl upward.
 */
function roofTier(cx: number, y: number, w: number, h: number): string {
  const l = cx - w;
  const r = cx + w;
  const b = y + h;
  const f = (n: number) => n.toFixed(1);
  return [
    `M${f(l - 7)} ${f(b - 6)}`,
    `Q${f(l - 3)} ${f(b)} ${f(l + 3)} ${f(b)}`,
    `L${f(r - 3)} ${f(b)}`,
    `Q${f(r + 3)} ${f(b)} ${f(r + 7)} ${f(b - 6)}`,
    `C${f(r - w * 0.45)} ${f(b - h * 0.3)} ${f(cx + w * 0.12)} ${f(y + h * 0.25)} ${cx} ${y}`,
    `C${f(cx - w * 0.12)} ${f(y + h * 0.25)} ${f(l + w * 0.45)} ${f(b - h * 0.3)} ${f(l - 7)} ${f(b - 6)}Z`,
  ].join("");
}

// Five tiers, widest at the bottom, each lifted on a short stage.
const TIERS = [
  { y: 31, w: 11, h: 8 },
  { y: 44, w: 19, h: 10 },
  { y: 59, w: 28, h: 12 },
  { y: 76, w: 38, h: 14 },
  { y: 95, w: 50, h: 16 },
];

/** The pyatthat crown: the tiered roof over a Myanmar palace hall, topped by its hti umbrella. */
export function Pyatthat({ className = "" }: { className?: string }) {
  return (
    <svg className={`pyatthat ${className}`} viewBox="0 0 140 126" aria-hidden="true" focusable="false">
      {/* hti: finial, vane, umbrella rings */}
      <path d="M70 1v15" stroke="currentColor" strokeWidth="1.1" />
      <path d="M70 3.5l6.5 2.4-6.5 2.3z" fill="currentColor" opacity="0.7" />
      <ellipse cx="70" cy="18" rx="4.4" ry="1.5" fill="currentColor" />
      <ellipse cx="70" cy="22" rx="6.2" ry="1.8" fill="currentColor" />
      <ellipse cx="70" cy="26.2" rx="8" ry="2" fill="currentColor" />
      {TIERS.map((t, i) => {
        const next = TIERS[i + 1];
        const stageTop = t.y + t.h + 0.6;
        return (
          <g key={t.y}>
            <path d={roofTier(70, t.y, t.w, t.h)} fill="currentColor" />
            {next && (
              <>
                <rect x={70 - t.w * 0.62} y={stageTop} width={t.w * 1.24} height={next.y - stageTop - 0.6} fill="currentColor" opacity="0.5" />
                <path d={`M${70 - t.w * 0.62} ${stageTop + 0.5}h${t.w * 1.24}`} stroke="currentColor" strokeWidth="0.8" />
              </>
            )}
          </g>
        );
      })}
      {/* the hall beneath: a plinth in two steps */}
      <rect x="36" y="113" width="68" height="4" fill="currentColor" opacity="0.55" />
      <path d="M14 120.5h112" stroke="currentColor" strokeWidth="1" />
      <path d="M30 124.5h80" stroke="currentColor" strokeWidth="0.7" opacity="0.6" />
    </svg>
  );
}

/**
 * A band of acheik, the interlocking wave pattern woven into lun-taya silk.
 * Stretches to any width; drawn as a repeating SVG pattern.
 */
export function AcheikBand({ className = "" }: { className?: string }) {
  const id = "acheik-wave";
  const waves = [
    { y: 4, c: "var(--acheik-1)" },
    { y: 8.5, c: "var(--acheik-2)" },
    { y: 13, c: "var(--acheik-3)" },
    { y: 17.5, c: "var(--acheik-2)" },
    { y: 22, c: "var(--acheik-1)" },
  ];
  return (
    <svg className={`acheik ${className}`} width="100%" height="26" aria-hidden="true" focusable="false" preserveAspectRatio="none">
      <defs>
        <pattern id={id} width="52" height="26" patternUnits="userSpaceOnUse">
          <rect width="52" height="26" fill="var(--acheik-bg)" />
          {waves.map((w) => (
            <path
              key={w.y}
              d={`M-13 ${w.y + 3.5} Q0 ${w.y - 4.5} 13 ${w.y + 3.5} T39 ${w.y + 3.5} T65 ${w.y + 3.5}`}
              stroke={w.c}
              strokeWidth="2.3"
              fill="none"
              strokeLinecap="round"
            />
          ))}
        </pattern>
      </defs>
      <rect width="100%" height="26" fill={`url(#${id})`} />
      <path d="M0 0.5H10000M0 25.5H10000" stroke="var(--acheik-edge)" strokeWidth="1" />
    </svg>
  );
}

/** A fine kanote scroll: the classic Burmese floral line, as a centred rule. */
export function KanoteRule({ className = "" }: { className?: string }) {
  const half = "M118 9c-8 0-12-6-18-6s-9 5-5 8 7-1 4-3M95 8c-10 1-18 1-30 1H8";
  return (
    <svg className={`kanote ${className}`} viewBox="0 0 240 18" aria-hidden="true" focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round">
        <path d={half} />
        <path d={half} transform="matrix(-1 0 0 1 240 0)" />
        <path d="M120 3.5c2.6 2.8 2.6 8.2 0 11-2.6-2.8-2.6-8.2 0-11z" fill="currentColor" stroke="none" />
      </g>
      <circle cx="6" cy="9" r="1.6" fill="currentColor" />
      <circle cx="234" cy="9" r="1.6" fill="currentColor" />
    </svg>
  );
}

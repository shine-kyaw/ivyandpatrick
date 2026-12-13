import { Divider, Sprig } from "./Ornament";
import type { Lang, SiteContent } from "./types";

type Props = { lang: Lang; content: SiteContent };
type Person = SiteContent["couple"]["groom"] | SiteContent["couple"]["bride"];

function PersonBlock({ person, lang, role, relation }: { person: Person; lang: Lang; role: string; relation: string }) {
  const [before, after] = relation.split("{parents}");
  const lineage = (
    <p className={`person__lineage${lang === "en" ? " person__lineage--stacked" : ""}`}>
      {before}
      <span lang="my" className="person__parents-names">
        {person.parentsMy}
      </span>
      {after}
    </p>
  );

  return (
    <div className="person" data-rise>
      <p className="person__role">{role}</p>
      {lang === "my" && lineage}
      {lang === "my" ? (
        <p className="person__name">
          <span lang="my" className="person__name-my">
            {person.nameMy}
          </span>{" "}
          <span className="person__name-en person__name-en--aside">({person.name})</span>
        </p>
      ) : (
        <>
          <p className="person__name">
            <span className="person__name-en">{person.name}</span>
          </p>
          <p lang="my" className="person__name-sub">
            {person.nameMy}
          </p>
        </>
      )}
      {lang === "en" && lineage}
      <ul className="person__credentials" lang="en">
        {person.credentials.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
    </div>
  );
}

/** Bride & groom, their families, and the invitation in the card's own words. */
export default function Couple({ lang, content }: Props) {
  const t = content.dicts[lang];
  const { couple } = content;

  return (
    <section id="couple" className="couple" aria-labelledby="couple-title">
      <Sprig name="a" className="couple__sprig" />
      <header className="section-head" data-rise>
        <p className="section-eyebrow">{t.couple.eyebrow}</p>
        <h2 id="couple-title" className="section-title">
          {t.couple.heading}
        </h2>
        <Divider />
      </header>

      <figure className="couple__photo" data-rise>
        <img src="/photos/couple.webp" width={900} height={1200} alt={t.couple.photoAlt} loading="lazy" decoding="async" />
        <figcaption className="couple__placeholder">{t.couple.placeholder}</figcaption>
      </figure>

      <p className="couple__card-title" lang="my" data-rise>
        {content.cardTitle}
      </p>

      <PersonBlock person={couple.groom} lang={lang} role={t.couple.groom} relation={t.hero.sonOf} />
      <p className="invite__and couple__and" data-rise>
        {t.hero.and}
      </p>
      <PersonBlock person={couple.bride} lang={lang} role={t.couple.bride} relation={t.hero.daughterOf} />

      <p className="couple__text" data-rise>
        {t.hero.body}
      </p>
    </section>
  );
}

/** A full-width photograph between sections (placeholder until the wedding photos arrive). */
export function PhotoBand({ lang, content }: Props) {
  const t = content.dicts[lang];
  return (
    <section className="band" aria-label={t.couple.photoAlt}>
      <img className="band__img" src="/photos/band.webp" width={1438} height={960} alt="" loading="lazy" decoding="async" />
      <div className="band__veil" />
      <div className="band__text">
        <p className="band__names">
          Patrick <span>&amp;</span> Ivy
        </p>
        <p className="band__date">{t.footer.date}</p>
      </div>
    </section>
  );
}

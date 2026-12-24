import { fill } from "@/lib/format";
import { AcheikBand, KanoteRule, Sprig } from "./Ornament";
import type { Lang, SiteContent } from "./types";

type Props = { lang: Lang; content: SiteContent };

function telHref(phone: string) {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

export function Faq({ lang, content }: Props) {
  const f = content.dicts[lang].faq;
  const { travel } = content.wedding;
  return (
    <section id="faq" className="faq" aria-labelledby="faq-title">
      <header className="section-head" data-rise>
        <h2 id="faq-title" className="section-title">
          {f.heading}
        </h2>
        <KanoteRule />
      </header>
      <div className="faq__list">
        {f.items.map((item) => (
          <details className="faq__item" key={item.q} data-rise>
            <summary className="faq__q">
              <span>{item.q}</span>
              <span className="faq__icon" aria-hidden="true" />
            </summary>
            <p className="faq__a">{item.a}</p>
          </details>
        ))}
        <details className="faq__item" data-rise>
          <summary className="faq__q">
            <span>{f.travel.q}</span>
            <span className="faq__icon" aria-hidden="true" />
          </summary>
          <div className="faq__a">
            <p>{f.travel.a}</p>
            <div className="travel">
              <p className="travel__company" lang="en">{travel.company}</p>
              <p lang="en">{travel.person}</p>
              <dl>
                <div>
                  <dt>{f.travel.phone}</dt>
                  <dd><a href={telHref(travel.phone)}>{travel.phone}</a></dd>
                </div>
                <div>
                  <dt>{f.travel.whatsapp}</dt>
                  <dd><a href={`https://wa.me/${travel.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer">{travel.whatsapp}</a></dd>
                </div>
                <div>
                  <dt>{f.travel.email}</dt>
                  <dd><a href={`mailto:${travel.email}`}>{travel.email}</a></dd>
                </div>
              </dl>
            </div>
            <p className="travel__note">{f.travel.note}</p>
          </div>
        </details>
      </div>
    </section>
  );
}

export function Contact({ lang, content }: Props) {
  const c = content.wedding.contact;
  if (!c) return null;
  const t = content.dicts[lang].contact;
  const digits = c.phone?.replace(/\D/g, "") ?? "";
  return (
    <section className="contact" aria-labelledby="contact-title" data-rise>
      <h2 id="contact-title" className="contact__title">
        {t.heading}
      </h2>
      <p className="contact__body">{c.name ? fill(t.bodyNamed, { name: c.name }) : t.body}</p>
      <p className="contact__email" lang="en">
        <a href={`mailto:${c.email}`}>{c.email}</a>
      </p>
      {c.phone && <p className="contact__phone">{c.phone}</p>}
      <div className="contact__actions">
        <a className="btn btn--ghost" href={`mailto:${c.email}`}>
          {t.email}
        </a>
        {c.phone && (
          <a className="btn btn--ghost" href={telHref(c.phone)}>
            {t.call}
          </a>
        )}
        {c.phone && c.viber && (
          <a className="btn btn--ghost" href={`viber://chat?number=%2B${digits}`}>
            {t.viber}
          </a>
        )}
        {c.phone && c.whatsapp && (
          <a className="btn btn--ghost" href={`https://wa.me/${digits}`} target="_blank" rel="noopener noreferrer">
            {t.whatsapp}
          </a>
        )}
      </div>
    </section>
  );
}

export function Footer({ lang, content }: Props) {
  const { couple } = content;
  return (
    <footer className="footer">
      <AcheikBand className="section-band" />
      <Sprig name="d" className="footer__sprig" />
      <p className="footer__names">
        Patrick <span className="footer__amp">&amp;</span> Ivy
      </p>
      <p className="footer__names-my" lang="my">
        {couple.groom.nameMy} · {couple.bride.nameMy}
      </p>
      <p className="footer__date">{content.dicts[lang].footer.date}</p>
      <p className="footer__credit">{content.dicts[lang].footer.credit}</p>
    </footer>
  );
}

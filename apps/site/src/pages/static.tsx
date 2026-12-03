/** The fixed pages (home, products, plans, contacts, privacy, terms, 404), written at build time. */
import { LIMITS as PLAN_LIMITS, type LimitValue } from "@trama/plans";
import { boardView, type BoardView } from "../board";
import { it } from "../it";
import { renderDocument, type Assets } from "../html";
import { showcaseBoard } from "../showcase";
import { BoardFrame } from "./BoardFrame";
import {
  absolute,
  APP_URL,
  hasVideo,
  PRODUCT_KEYS,
  SITE_URL,
  VIDEO_SIZE,
  videoFiles,
  type ProductKey,
  type StaticPage,
  type VideoProduct,
} from "../site";

/** The product's icon (copied from @trama/tokens by the build). */
const iconOf = (k: ProductKey) => `/brand/${k}-icon.svg`;

/** A short video of the app: nothing loads before it is on screen (`preload="none"`, src/client/video.ts). */
function AppVideo({ product }: { product: VideoProduct }) {
  const files = videoFiles(product);
  return (
    <figure className="app-video">
      <video
        data-autoplay
        loop
        muted
        playsInline
        preload="none"
        poster={files.poster}
        width={VIDEO_SIZE.width}
        height={VIDEO_SIZE.height}
      >
        <source src={files.webm} type="video/webm" />
        <source src={files.mp4} type="video/mp4" />
      </video>
      <figcaption>{it.videos[product]}</figcaption>
    </figure>
  );
}

function Points({ points }: { points: readonly string[] }) {
  return (
    <ul className="row-points">
      {points.map((point) => (
        <li key={point}>{point}</li>
      ))}
    </ul>
  );
}

function Home({ hero }: { hero: BoardView }) {
  const h = it.home;
  return (
    <>
      <section className="hero">
        <div className="hero-text">
          <p className="eyebrow">{h.eyebrow}</p>
          <h1>
            {h.heading.map((line, i) => (
              <span key={line} className={i === h.accentLine ? "accent" : undefined}>
                {line}
              </span>
            ))}
          </h1>
          <p className="lead">{h.lead}</p>
          <p className="actions">
            <a className="button primary" href={APP_URL}>
              {it.cta.start}
            </a>
            <span className="muted">{it.cta.noCard}</span>
          </p>
          <p className="beta-note">
            <strong>{h.beta.label}</strong> {h.beta.text}
          </p>
        </div>
        <div className="hero-board">
          <BoardFrame view={hero} id="hero-doc" loop label={h.where} />
        </div>
      </section>

      <section className="rows" aria-label={h.rowsLabel}>
        {PRODUCT_KEYS.map((k) => {
          const p = it.products[k];
          return (
            <article key={k} className={`row product-${k}`}>
              <div className="row-text">
                <p className="pill">
                  <img src={iconOf(k)} alt="" width={28} height={28} />
                  {p.pill}
                </p>
                <h2>{p.payoff}</h2>
                <p>{p.description}</p>
                <p>
                  <a href={p.path}>
                    {it.cta.discover} {p.name}
                  </a>
                </p>
                {hasVideo(k) && <Points points={p.points} />}
              </div>
              {hasVideo(k) ? <AppVideo product={k} /> : <Points points={p.points} />}
            </article>
          );
        })}
      </section>

      <section className="steps" aria-labelledby="passi">
        <h2 id="passi">
          {h.stepsHeading[0]} <span className="accent">{h.stepsHeading[1]}</span>
        </h2>
        <ol>
          {h.steps.map((step) => (
            <li key={step.title}>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="faq" aria-labelledby="domande">
        <h2 id="domande">{h.faqHeading}</h2>
        {h.faq.map((item) => (
          <details key={item.q}>
            <summary>{item.q}</summary>
            <p>{item.a}</p>
          </details>
        ))}
      </section>

      <section className="closing" aria-labelledby="piani">
        <div>
          <h2 id="piani">{h.plansHeading}</h2>
          <p>{h.plansText}</p>
          <p>
            <a href="/piani">{h.plansLink}</a>
          </p>
        </div>
        <div>
          <h2>{h.libraryHeading}</h2>
          <p>{h.libraryText}</p>
          <p>
            <a href="/libreria">{h.libraryLink}</a>
          </p>
        </div>
      </section>
      <section className="final">
        <p>{h.closing}</p>
        <a className="button primary" href={APP_URL}>
          {it.cta.start}
        </a>
      </section>
    </>
  );
}

function Product({ product }: { product: ProductKey }) {
  const p = it.products[product];
  return (
    <section className={`product product-${product}`}>
      <p className="pill">
        <img src={iconOf(product)} alt="" width={28} height={28} />
        {p.name}
      </p>
      <h1>{p.payoff}</h1>
      <p className="lead">{p.description}</p>
      {hasVideo(product) && <AppVideo product={product} />}
      <Points points={p.points} />
      <p className="actions">
        <a className="button primary" href={APP_URL}>
          {it.cta.start}
        </a>
        <span className="muted">{it.cta.noCard}</span>
      </p>
    </section>
  );
}

/** A cell of the comparison: the value of a limit of Trama Board, in words. */
export function limitText(key: keyof typeof it.plans.limits, value: LimitValue): string {
  const t = it.plans;
  if (typeof value === "boolean") return (t.inverted as readonly string[]).includes(key) !== value ? t.yes : t.no;
  if (value === -1) return t.unlimited;
  return key === "export_max_height" ? t.height(value) : String(value);
}

function Plans() {
  const t = it.plans;
  const board = PLAN_LIMITS.board;
  const keys = Object.keys(t.limits) as (keyof typeof t.limits)[];
  const tierOf = (col: string) => (col === "free" ? board.free : board.pro) ?? {};
  return (
    <section className="plans">
      <h1>{t.heading}</h1>
      <p className="lead">{t.lead}</p>
      <table aria-label={t.tableLabel}>
        <thead>
          <tr>
            <th scope="col">{t.feature}</th>
            {t.columns.map((c) => (
              <th key={c.key} scope="col" className={c.key === "monthly" ? "chosen" : undefined}>
                <span className="plan-name">{c.name}</span>
                <span className="plan-note">{c.note}</span>
                <span className={c.key === "free" ? "plan-price" : "plan-price soon"}>
                  {c.key === "free" ? t.free : t.price}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {keys.map((k) => (
            <tr key={k}>
              <th scope="row">{t.limits[k]}</th>
              {t.columns.map((c) => {
                const v = tierOf(c.key)[k];
                return <td key={c.key}>{v === undefined ? "" : limitText(k, v)}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="actions">
        <a className="button primary" href={APP_URL}>
          {t.start}
        </a>
        <span className="muted">{it.cta.noCard}</span>
      </p>
      <h2>{t.othersHeading}</h2>
      <ul className="cards">
        {t.others.map((o) => (
          <li key={o.name}>
            <h3>{o.name}</h3>
            <p>{o.text}</p>
            <p className="muted">{t.soon}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Text({ heading, paragraphs }: { heading: string; paragraphs: readonly string[] }) {
  return (
    <section className="text">
      <h1>{heading}</h1>
      {paragraphs.map((p) => (
        <p key={p}>{p}</p>
      ))}
    </section>
  );
}

type LegalText = {
  heading: string;
  updated: string;
  intro: string;
  sections: readonly { heading: string; paragraphs: readonly string[] }[];
};

/** Privacy and the beta's terms: a heading, the version line, then numbered-free sections. */
function Legal({ doc }: { doc: LegalText }) {
  return (
    <section className="text legal">
      <h1>{doc.heading}</h1>
      <p className="muted">{doc.updated}</p>
      <p>{doc.intro}</p>
      {doc.sections.map((s) => (
        <section key={s.heading}>
          <h2>{s.heading}</h2>
          {s.paragraphs.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </section>
      ))}
    </section>
  );
}

const organization = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: it.brand,
  url: SITE_URL,
  logo: absolute("/favicon.svg"),
};

const application = (name: string, description: string, path: string) => ({
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name,
  description,
  url: absolute(path),
  applicationCategory: "SportsApplication",
  operatingSystem: "Web",
  inLanguage: "it",
  offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
});

/** One fixed page as HTML. */
export function renderStaticPage(page: StaticPage, assets: Assets, year?: number): string {
  const opts = year === undefined ? {} : { year };
  switch (page.kind) {
    case "home":
      return renderDocument(
        {
          title: it.home.title,
          description: it.home.description,
          path: page.path,
          jsonLd: [organization, application(it.brand, it.home.description, page.path)],
        },
        <Home hero={boardView(showcaseBoard(), it.home.heroLabel)!} />,
        assets,
        { ...opts, scripts: [assets.player, assets.video] },
      );
    case "product": {
      const p = it.products[page.product];
      return renderDocument(
        {
          title: p.title,
          description: p.description,
          path: page.path,
          jsonLd: [application(p.name, p.description, page.path)],
        },
        <Product product={page.product} />,
        assets,
        hasVideo(page.product) ? { ...opts, scripts: [assets.video] } : opts,
      );
    }
    case "plans":
      return renderDocument(
        { title: it.plans.title, description: it.plans.description, path: page.path },
        <Plans />,
        assets,
        opts,
      );
    case "contacts":
      return renderDocument(
        { title: it.contacts.title, description: it.contacts.description, path: page.path },
        <section className="text">
          <h1>{it.contacts.heading}</h1>
          <p>{it.contacts.text}</p>
          <p>
            <a href={`mailto:${it.contacts.email}`}>{it.contacts.email}</a>
          </p>
        </section>,
        assets,
        opts,
      );
    case "privacy":
      return renderDocument(
        { title: it.privacy.title, description: it.privacy.description, path: page.path },
        <Legal doc={it.privacy} />,
        assets,
        opts,
      );
    case "terms":
      return renderDocument(
        { title: it.terms.title, description: it.terms.description, path: page.path },
        <Text heading={it.terms.heading} paragraphs={it.terms.paragraphs} />,
        assets,
        opts,
      );
    case "betaTerms":
      return renderDocument(
        { title: it.betaTerms.title, description: it.betaTerms.description, path: page.path },
        <Legal doc={it.betaTerms} />,
        assets,
        opts,
      );
  }
}

export function renderNotFound(assets: Assets, year?: number): string {
  return renderDocument(
    { title: it.notFound.title, description: it.notFound.description, noindex: true },
    <section className="text">
      <h1>{it.notFound.heading}</h1>
      <p>{it.notFound.text}</p>
      <p>
        <a href="/">{it.notFound.home}</a> · <a href="/libreria">{it.nav.library}</a>
      </p>
    </section>,
    assets,
    year === undefined ? {} : { year },
  );
}

/** The database did not answer: try again in a moment (never cached). */
export function renderUnavailable(assets: Assets): string {
  return renderDocument(
    { title: it.unavailable.title, description: it.unavailable.text, noindex: true },
    <section className="text">
      <h1>{it.unavailable.heading}</h1>
      <p role="alert">{it.unavailable.text}</p>
    </section>,
    assets,
  );
}

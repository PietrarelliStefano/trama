/** The fixed pages (home, products, plans, contacts, privacy, terms, 404), written at build time. */
import { it } from "../it";
import { renderDocument, type Assets } from "../html";
import { absolute, APP_URL, PRODUCT_KEYS, SITE_URL, type ProductKey, type StaticPage } from "../site";

function Home() {
  return (
    <>
      <section className="hero">
        <p className="eyebrow">{it.home.eyebrow}</p>
        <h1>{it.home.heading}</h1>
        <p className="lead">{it.home.lead}</p>
        <p>
          <a className="button primary" href={APP_URL}>
            {it.cta.start}
          </a>
        </p>
        <p className="muted">{it.cta.noCard}</p>
      </section>
      <section aria-labelledby="prodotti">
        <h2 id="prodotti">{it.home.productsHeading}</h2>
        <ul className="cards">
          {PRODUCT_KEYS.map((k) => (
            <li key={k}>
              <h3>
                <a href={it.products[k].path}>{it.products[k].name}</a>
              </h3>
              <p>{it.products[k].payoff}</p>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="libreria">
        <h2 id="libreria">{it.home.libraryHeading}</h2>
        <p>{it.home.libraryText}</p>
        <p>
          <a href="/libreria">{it.home.libraryLink}</a>
        </p>
      </section>
    </>
  );
}

function Product({ product }: { product: ProductKey }) {
  const p = it.products[product];
  return (
    <section className="product">
      <p className="eyebrow">{p.name}</p>
      <h1>{p.payoff}</h1>
      <p className="lead">{p.description}</p>
      <ul>
        {p.points.map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ul>
      <p>
        <a className="button primary" href={APP_URL}>
          {it.cta.start}
        </a>
      </p>
    </section>
  );
}

function Plans() {
  return (
    <section>
      <h1>{it.plans.heading}</h1>
      <p className="lead">{it.plans.lead}</p>
      <ul className="cards">
        {it.plans.tiers.map((t) => (
          <li key={t.name}>
            <h2>{t.name}</h2>
            <p>{t.text}</p>
          </li>
        ))}
      </ul>
      <p className="muted">{it.plans.soon}</p>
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
        <Home />,
        assets,
        opts,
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
        opts,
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
        <Text heading={it.privacy.heading} paragraphs={it.privacy.paragraphs} />,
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

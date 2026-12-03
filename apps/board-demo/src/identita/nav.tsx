/** Choice d of the identity board: the frame around the pages (desk) and the bar at the bottom (phone). */
import { CalendarDays, CircleDot, MessagesSquare, PenLine, Search, Users } from "lucide-react";
import { it } from "./it";

const n = it.nav;

const PRODUCTS = [
  { id: "today", label: n.today, icon: CircleDot },
  { id: "train", label: n.train, icon: CalendarDays },
  { id: "squad", label: n.squad, icon: Users },
  { id: "board", label: n.board, icon: PenLine },
] as const;

/** A strip of page under the frame, so the space the frame leaves is visible. */
function PageStub() {
  return (
    <div className="id-navpage">
      <p className="id-crumb">{it.demo.crumbTrain}</p>
      <p className="id-h1">{it.demo.weekTitle}</p>
      <p className="id-meta">{it.demo.week}</p>
    </div>
  );
}

/** d1 — a thin column, text only; the app's colour as a rule beside the active item. */
export function ThinColumn() {
  return (
    <div className="id-navframe id-navframe--col">
      <nav className="id-col" aria-label={n.suite}>
        <p className="id-col-mark">{n.suite}</p>
        <p className="id-col-team">{n.team}</p>
        <button type="button" className="id-col-tool">
          <Search aria-hidden="true" className="id-icon" />
          {n.search}
          <kbd>⌘K</kbd>
        </button>
        <ul className="id-col-list">
          {PRODUCTS.map((p) => (
            <li key={p.id} className={p.id === "train" ? "is-active" : undefined} data-product={p.id}>
              <a href="#d1" aria-current={p.id === "train" ? "page" : undefined}>
                {p.label}
              </a>
              {p.id === "train" && (
                <ul>
                  {n.trainItems.map((item, i) => (
                    <li key={item}>
                      <a href="#d1" className={i === 0 ? "is-current" : undefined}>
                        {item}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
        <button type="button" className="id-col-tool id-col-bottom">
          <MessagesSquare aria-hidden="true" className="id-icon" />
          {n.assistant}
        </button>
      </nav>
      <PageStub />
    </div>
  );
}

/** d2 — a bar on top: products as tabs, the product's pages under it. */
export function TopBar() {
  return (
    <div className="id-navframe id-navframe--top">
      <nav className="id-top" aria-label={n.suite}>
        <div className="id-top-row">
          <span className="id-col-mark">{n.suite}</span>
          <ul className="id-top-tabs">
            {PRODUCTS.map((p) => (
              <li key={p.id} data-product={p.id} className={p.id === "train" ? "is-active" : undefined}>
                <a href="#d2">{p.label}</a>
              </li>
            ))}
          </ul>
          <span className="id-top-tools">
            <button type="button" className="id-col-tool">
              <Search aria-hidden="true" className="id-icon" />
              {n.search}
              <kbd>⌘K</kbd>
            </button>
            <span className="id-col-team">{n.team}</span>
          </span>
        </div>
        <ul className="id-top-sub" data-product="train">
          {n.trainItems.map((item, i) => (
            <li key={item}>
              <a href="#d2" className={i === 0 ? "is-current" : undefined}>
                {item}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <PageStub />
    </div>
  );
}

/** Phone: the bar at the bottom, icons without boxes, the active product marked by a rule in its colour. */
export function PhoneBar() {
  return (
    <nav className="id-phonebar" aria-label={n.suite}>
      {[...PRODUCTS, { id: "team", label: n.team, icon: Users }].map((p) => (
        <a key={p.id} href="#d" data-product={p.id} className={p.id === "train" ? "is-active" : undefined}>
          <p.icon aria-hidden="true" className="id-icon" />
          <span>{p.label}</span>
        </a>
      ))}
    </nav>
  );
}

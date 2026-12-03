/**
 * The page of the plans (`#/piani`, docs/PIANO_VENDITA.md V5): the organisation's plan, Free and Trama Board Pro side by
 * side with Paddle's prices for the buyer's country, the purchase (owners only) and Paddle's customer portal. After the
 * checkout the rights are read again every 2 s for 60 s (TRAINMIND_SCORPORO §12.6). Shown only while selling is on.
 */
import { PRODUCTS, type Product } from "@trama/plans";
import { Button, Card, CardGrid, Notice, PageHeader, Section, Segmented, Stack } from "@trama/ui";
import { useEffect, useRef, useState } from "react";
import { it } from "../it";
import { useEntitlement, useRights } from "../rights";
import { useSession } from "../session";
import { SuiteNav } from "../SuiteNav";
import { useTeam } from "../team/team";
import { waitForActivation } from "./activation";
import { isOwner, latestSubscription, portalUrl, type SubscriptionInfo } from "./api";
import { billingEnv, checkoutPrice, openCheckout, priceLabels, type PriceLabel } from "./paddle";

const t = it.billing;
type Interval = Product["interval"];
type Activation = "idle" | "waiting" | "done" | "late";

const dmy = (iso: string) => new Date(iso).toLocaleDateString("it-IT");

/** The products of Trama Board Pro alone, one per billing period. */
const boardPro = (interval: Interval) =>
  PRODUCTS.find(
    (p) =>
      p.interval === interval &&
      p.grants.length === 1 &&
      p.grants[0]!.module === "board" &&
      p.grants[0]!.tier === "pro",
  ) ?? null;

export default function PlansPage() {
  const env = billingEnv();
  const { orgId } = useTeam();
  const { user } = useSession();
  const { refresh } = useRights();
  const board = useEntitlement("board");
  const [interval, setBilling] = useState<Interval>("year");
  const [prices, setPrices] = useState<PriceLabel[]>([]);
  const [owner, setOwner] = useState(false);
  const [sub, setSub] = useState<SubscriptionInfo | null>(null);
  const [activation, setActivation] = useState<Activation>("idle");
  const [error, setError] = useState("");
  const alive = useRef(true);
  useEffect(() => () => void (alive.current = false), []);

  const userId = user?.id ?? null;
  useEffect(() => {
    if (!orgId) return;
    void isOwner(orgId, userId).then(setOwner, () => setOwner(false));
    void latestSubscription(orgId).then(setSub);
  }, [orgId, userId]);

  useEffect(() => {
    if (!env) return;
    const ids = (["month", "year"] as const).flatMap((i) => checkoutPrice(boardPro(i)) ?? []);
    void priceLabels(ids).then((p) => alive.current && setPrices(p));
  }, [env]);

  const product = boardPro(interval);
  const priceId = checkoutPrice(product);
  const price = prices.find((p) => p.priceId === priceId)?.total;
  const isPro = board.active && board.tier !== "free" && board.tier !== null;

  const buy = async () => {
    if (!orgId || !priceId) return;
    setError("");
    try {
      await openCheckout(
        { priceId, orgId, userId: userId ?? "local-user", ...(user?.email ? { email: user.email } : {}) },
        (e) => {
          if (e.name !== "checkout.completed") return;
          setActivation("waiting");
          void waitForActivation(
            refresh,
            (list) => list.some((x) => x.module === "board" && x.active && x.tier !== "free"),
            undefined,
            () => alive.current,
          ).then((ok) => {
            if (!alive.current) return;
            setActivation(ok ? "done" : "late");
            if (ok) void latestSubscription(orgId).then(setSub);
          });
        },
      );
    } catch {
      setError(t.checkoutError);
    }
  };

  const manage = async () => {
    if (!orgId) return;
    setError("");
    try {
      window.open(await portalUrl(orgId), "_blank", "noopener");
    } catch {
      setError(t.manageError);
    }
  };

  const status = board.status ? t.status[board.status] : "";
  return (
    <div className="home">
      <SuiteNav current="team" />
      <PageHeader eyebrow={t.eyebrow} title={t.title} />
      <Stack>
        <Section title={t.current}>
          <p>
            <b>{isPro ? t.boardPro.name : t.free.name}</b>
            {status && ` · ${status}`}
            {isPro && board.validUntil && !sub?.cancelAt && ` · ${t.until(dmy(board.validUntil))}`}
          </p>
          {sub?.cancelAt && <Notice tone="warn">{t.cancelAt(dmy(sub.cancelAt))}</Notice>}
          {activation === "waiting" && (
            <p role="status" aria-live="polite">
              {t.activating}
            </p>
          )}
          {activation === "done" && (
            <Notice>
              <span role="status">{t.activated(t.boardPro.name)}</span>
            </Notice>
          )}
          {activation === "late" && <Notice tone="warn">{t.activationLate}</Notice>}
          {error && <Notice tone="error">{error}</Notice>}
          {isPro && owner && sub && (
            <div className="tu-actions">
              <Button onClick={() => void manage()}>{t.manage}</Button>
            </div>
          )}
        </Section>
        <Section title={t.title} intro={t.vatNote}>
          <Segmented
            label={t.interval}
            value={interval}
            onChange={setBilling}
            options={[
              { value: "month", label: t.monthly },
              { value: "year", label: t.yearly },
            ]}
          />
          <CardGrid>
            <Card title={t.free.name} label={t.free.name} {...(!isPro ? { tone: "selected" as const } : {})}>
              <ul>
                {t.free.lines.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
              {!isPro && <p className="muted">{t.yours}</p>}
            </Card>
            <Card title={t.boardPro.name} label={t.boardPro.name} tone={isPro ? "selected" : "accent"}>
              <p>
                <b>{price ?? t.priceUnknown}</b> {price && (interval === "month" ? t.perMonth : t.perYear)}
              </p>
              <ul>
                {t.boardPro.lines.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
              {isPro ? (
                <p className="muted">{t.yours}</p>
              ) : owner ? (
                <Button variant="primary" disabled={!priceId || activation === "waiting"} onClick={() => void buy()}>
                  {t.buy(t.boardPro.name)}
                </Button>
              ) : (
                <p className="muted">{t.askOwner}</p>
              )}
            </Card>
          </CardGrid>
        </Section>
      </Stack>
    </div>
  );
}

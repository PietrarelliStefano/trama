/** The catalog, its migration and the database agree (TRAINMIND_SCORPORO §12.9, criterion 7). */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FREE_GRANTS, LIMITS, MODULES, PRODUCTS, TIERS } from "./catalog";
import { catalogProblems } from "./check";
import { priceOf, productOfPrice } from "./products";
import { isUnlimited, tierRank, withinLimit } from "./rights";
import { bodyOf, catalogHash, catalogMigration, catalogSql, MIGRATION_SUFFIX, migrationStamp } from "./sql";

const migrations = join(import.meta.dirname, "../../../supabase/migrations");

describe("catalog", () => {
  it("is consistent", () => {
    expect(catalogProblems()).toEqual([]);
  });

  it("has modules board, train, squad, match and tiers free, pro, club (club is never a module)", () => {
    expect(MODULES).toEqual(["board", "train", "squad", "match"]);
    expect(TIERS).toEqual(["free", "pro", "club"]);
  });

  it("gives every organisation board and train free (24/11: no enabling by hand)", () => {
    expect(FREE_GRANTS).toEqual([
      { module: "board", tier: "free" },
      { module: "train", tier: "free" },
    ]);
  });

  it("sells Trama Board Pro monthly and yearly (PIANO_VENDITA V4), board pro as in §12.2", () => {
    expect(PRODUCTS.map((p) => [p.id, p.interval, p.grants])).toEqual([
      ["trama-board-pro-monthly", "month", [{ module: "board", tier: "pro" }]],
      ["trama-board-pro-yearly", "year", [{ module: "board", tier: "pro" }]],
    ]);
    expect(LIMITS.board.pro).toMatchObject({
      export_max_height: 2160,
      video_watermark: false,
      pdf_watermark: false,
      svg: true,
      presentation: true,
      ai_monthly: -1,
    });
  });

  it("writes the Paddle prices of the catalog into plan_prices", () => {
    const sql = catalogSql({
      freeGrants: FREE_GRANTS,
      limits: LIMITS,
      products: [{ ...PRODUCTS[0]!, paddle: { sandbox: ["pri_01b"], production: ["pri_01a"] } }],
    });
    expect(sql).toContain(
      "insert into public.plan_prices (price_id, product_id, env) values\n  ('pri_01a', 'trama-board-pro-monthly', 'production'),\n  ('pri_01b', 'trama-board-pro-monthly', 'sandbox');",
    );
  });

  it("board free as decided on 19/11 (BOARDMIND §9.3): unlimited boards, 1080p with a mark, 3 AI boards a month", () => {
    expect(LIMITS.board.free).toMatchObject({
      boards_max: -1,
      phases_max: 40,
      export_max_height: 1080,
      video_watermark: true,
      svg: false,
      ai_monthly: 3,
    });
  });

  it("finds the mistakes a catalog can have", () => {
    const problems = catalogProblems({
      freeGrants: [
        { module: "board", tier: "free" },
        { module: "board", tier: "pro" },
      ],
      products: [
        {
          id: "p",
          interval: "month",
          paddle: { sandbox: ["pri_01a", "bad"] },
          grants: [{ module: "train", tier: "pro" }],
        },
        { id: "q", interval: "year", paddle: { production: ["pri_01a"] }, grants: [{ module: "board", tier: "free" }] },
      ],
      limits: { board: { free: { a: 1 }, pro: { b: 1.5 } }, train: {}, squad: {}, match: {} },
    });
    expect(problems).toEqual(
      expect.arrayContaining([
        "diritti gratuiti: «board» due volte",
        "limiti mancanti per train/pro, che un piano concede",
        "board/pro: «b» deve essere un intero ≥ -1",
        "board: i livelli non hanno le stesse chiavi",
        "prodotto «p»: prezzo sandbox non valido «bad»",
        "prezzo «pri_01a» in due prodotti («p», «q»)",
      ]),
    );
  });
});

describe("generated migration (plans:sync)", () => {
  it("is the same text for the same catalog, sorted, with values as jsonb", () => {
    const sql = catalogSql();
    expect(catalogSql()).toBe(sql);
    expect(sql).toContain("('board', 'free', 'ai_monthly', '3'::jsonb)");
    expect(sql).toContain("('board', 'free', 'video_watermark', 'true'::jsonb)");
    expect(sql).toContain(
      "insert into public.plan_free_grants (module, tier) values\n  ('board', 'free'),\n  ('train', 'free');",
    );
    expect(sql).toContain("select private.refresh_entitlements(id) from public.orgs;");
    expect(bodyOf(catalogMigration(sql))).toBe(sql);
    expect(catalogMigration(sql)).toContain(`catalog-hash: ${catalogHash(sql)}`);
  });

  it("refuses an inconsistent catalog", () => {
    expect(() =>
      catalogSql({
        freeGrants: [{ module: "train", tier: "pro" }],
        products: [],
        limits: { board: {}, train: {}, squad: {}, match: {} },
      }),
    ).toThrow("limiti mancanti per train/pro");
  });

  it("the latest generated migration matches catalog.ts: run pnpm plans:sync after changing it", () => {
    const files = readdirSync(migrations)
      .filter((f) => f.endsWith(MIGRATION_SUFFIX))
      .sort();
    expect(files.length).toBeGreaterThan(0);
    expect(bodyOf(readFileSync(join(migrations, files.at(-1)!), "utf8"))).toBe(catalogSql());
  });

  it("the database accepts exactly the catalog's modules and tiers", () => {
    const billing = readFileSync(join(migrations, "20261120130500_billing.sql"), "utf8");
    expect(billing).toContain(`module in (${MODULES.map((m) => `'${m}'`).join(", ")})`);
    expect(billing).toContain(`tier in (${TIERS.map((t) => `'${t}'`).join(", ")})`);
  });

  it("names new migrations by UTC time", () => {
    expect(migrationStamp(new Date("2026-11-20T13:51:53Z"))).toBe("20261120135153");
  });
});

describe("rights helpers", () => {
  it("orders tiers and reads limits", () => {
    expect(TIERS.map(tierRank)).toEqual([1, 2, 3]);
    expect(isUnlimited(-1)).toBe(true);
    expect(withinLimit(3, 2)).toBe(true);
    expect(withinLimit(3, 3)).toBe(false);
    expect(withinLimit(-1, 1000)).toBe(true);
    expect(withinLimit(true, 5)).toBe(true);
  });
});

describe("products and Paddle prices", () => {
  const products = [
    {
      id: "trama-board-pro-monthly",
      interval: "month" as const,
      paddle: { sandbox: ["pri_01sand"], production: ["pri_01live", "pri_01old"] },
      grants: [{ module: "board" as const, tier: "pro" as const }],
    },
  ];

  it("maps a price of either environment back to its product", () => {
    expect(productOfPrice("pri_01sand", products)?.id).toBe("trama-board-pro-monthly");
    expect(productOfPrice("pri_01old", products)?.id).toBe("trama-board-pro-monthly");
    expect(productOfPrice("pri_01other", products)).toBeNull();
  });

  it("opens the first price of the environment at checkout", () => {
    expect(priceOf("trama-board-pro-monthly", "production", products)).toBe("pri_01live");
    expect(priceOf("trama-board-pro-monthly", "sandbox", products)).toBe("pri_01sand");
    expect(priceOf("missing", "sandbox", products)).toBeNull();
  });
});

/** The request for an invitation from the site (docs/BETA_INVITO.md §10): the form, the POST, the routes. */
import { describe, expect, it as test, vi } from "vitest";
import { DataError, emptyData, memoryData, supabaseData, type InviteRequest, type SiteData } from "./data";
import { HONEYPOT, parseInvite } from "./invite";
import { it } from "./it";
import { renderStaticPage } from "./pages/static";
import { clientHash, clientIp, inviteReply } from "./server/invite";
import { outputConfig } from "./server/output";
import { STATIC_PAGES } from "./site";

const assets = { css: "/assets/site.css", player: "/assets/player.js", video: "/assets/video.js" };
const HASH = "a".repeat(64);
const body = (fields: Record<string, string>) => new URLSearchParams(fields).toString();
const good = {
  email: " Mister@Esempio.test ",
  role: "coach",
  category: "youth",
  expectation: "La settimana",
  da: "ig-bio",
  privacy: "on",
};

describe("the form", () => {
  test("/invito: indexed page with a plain POST form, the hidden origin and the honeypot", () => {
    const html = renderStaticPage(
      STATIC_PAGES.find((p) => p.kind === "invite")!,
      assets,
    );
    expect(html).toContain('<form class="invite-form" method="post" action="/invito">');
    expect(html).toContain('type="email" name="email" required=""');
    expect(html).toMatch(/<input type="hidden" name="da" data-origin/);
    expect(html).toContain(`name="${HONEYPOT}" tabindex="-1"`);
    expect(html).toContain('name="privacy" required=""');
    expect(html).toContain('href="/privacy"');
    expect(html).not.toContain("noindex");
  });

  test("fields cleaned, lists checked, origin `sito` without a valid one", () => {
    const p = parseInvite(body({ ...good, role: "presidente", expectation: "x".repeat(400), da: "" }));
    expect(p.kind).toBe("ok");
    if (p.kind !== "ok") return;
    expect(p.request).toEqual({
      email: "mister@esempio.test",
      role: null,
      category: "youth",
      expectation: "x".repeat(280),
      origin: "sito",
    });
    const q = parseInvite(body(good));
    expect(q.kind === "ok" && q.request.origin).toBe("ig-bio");
  });

  test("missing email or privacy: invalid, with the problems", () => {
    expect(parseInvite(body({ ...good, email: "senza-chiocciola", privacy: "" }))).toMatchObject({
      kind: "invalid",
      problems: ["email", "privacy"],
    });
    expect(parseInvite(body({ ...good, email: `${"a".repeat(250)}@e.it` }))).toMatchObject({ problems: ["email"] });
  });

  test("the hidden field filled: a robot", () => {
    expect(parseInvite(body({ ...good, [HONEYPOT]: "https://spam.example" })).kind).toBe("robot");
  });
});

describe("the POST", () => {
  test("saved: «Sei in lista» with the address, not cached, not indexed", async () => {
    const requests: InviteRequest[] = [];
    const reply = await inviteReply(body(good), HASH, memoryData({}, [], requests), assets);
    expect(reply.status).toBe(200);
    expect(reply.headers["Cache-Control"]).toBe("no-store");
    expect(reply.headers["X-Robots-Tag"]).toBe("noindex");
    expect(reply.body).toContain(`<h1>${it.invite.doneHeading}</h1>`);
    expect(reply.body).toContain("mister@esempio.test");
    expect(requests).toEqual([
      {
        email: "mister@esempio.test",
        role: "coach",
        category: "youth",
        expectation: "La settimana",
        origin: "ig-bio",
        clientHash: HASH,
      },
    ]);
  });

  test("a robot gets the same answer and nothing is saved", async () => {
    const requests: InviteRequest[] = [];
    const reply = await inviteReply(body({ ...good, [HONEYPOT]: "x" }), HASH, memoryData({}, [], requests), assets);
    expect(reply.status).toBe(200);
    expect(reply.body).toContain(it.invite.doneHeading);
    expect(requests).toEqual([]);
  });

  test("something missing: the form again with what was typed and the message", async () => {
    const reply = await inviteReply(body({ ...good, privacy: "" }), HASH, memoryData({}), assets);
    expect(reply.status).toBe(400);
    expect(reply.body).toContain('value="mister@esempio.test"');
    expect(reply.body).toContain('<option value="coach" selected="">');
    expect(reply.body).toContain(it.invite.problems.privacy.replace(/'/g, "&#x27;"));
  });

  test("over the limit: 429 and «riprova tra un'ora»; the fourth from the same fingerprint", async () => {
    const data = memoryData({});
    for (let i = 0; i < 3; i++)
      expect((await inviteReply(body({ ...good, email: `p${i}@e.it` }), HASH, data, assets)).status).toBe(200);
    const reply = await inviteReply(body(good), HASH, data, assets);
    expect(reply.status).toBe(429);
    expect(reply.body).toContain("riprova tra un&#x27;ora");
  });

  test("without the pepper or the database: 503, the form kept", async () => {
    for (const [hash, data] of [
      [null, memoryData({})],
      [HASH, emptyData],
    ] as [string | null, SiteData][]) {
      const reply = await inviteReply(body(good), hash, data, assets);
      expect(reply.status).toBe(503);
      expect(reply.body).toContain(it.invite.unavailable.replace(/'/g, "&#x27;"));
      expect(reply.body).toContain('value="mister@esempio.test"');
    }
  });

  test("Supabase: request_invite with the public key, the fingerprint and the privacy", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    const data = supabaseData({ url: "https://p.supabase.co", anonKey: "pk" }, fetchImpl as unknown as typeof fetch);
    await data.requestInvite({
      email: "a@b.it",
      role: null,
      category: null,
      expectation: null,
      origin: "sito",
      clientHash: HASH,
    });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://p.supabase.co/rest/v1/rpc/request_invite");
    expect(JSON.parse(String(init.body))).toEqual({
      p_email: "a@b.it",
      p_role: null,
      p_category: null,
      p_expectation: null,
      p_origin: "sito",
      p_client_hash: HASH,
      p_privacy: true,
    });
    const failing = supabaseData(
      { url: "https://p.supabase.co", anonKey: "pk" },
      (async () => new Response("{}", { status: 400 })) as unknown as typeof fetch,
    );
    await expect(
      failing.requestInvite({
        email: "a@b.it",
        role: null,
        category: null,
        expectation: null,
        origin: null,
        clientHash: HASH,
      }),
    ).rejects.toBeInstanceOf(DataError);
  });
});

describe("the visitor's fingerprint", () => {
  test("the first address of x-forwarded-for, else x-real-ip, else the socket", () => {
    expect(clientIp({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" })).toBe("203.0.113.7");
    expect(clientIp({ "x-real-ip": "203.0.113.8" })).toBe("203.0.113.8");
    expect(clientIp({}, "127.0.0.1")).toBe("127.0.0.1");
  });

  test("sha256 with the pepper: 64 hex characters, never the IP, different with another pepper", () => {
    const h = clientHash("203.0.113.7", "pepe");
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(h).not.toContain("203");
    expect(clientHash("203.0.113.7", "altro")).not.toBe(h);
  });

  test("routes: the POST of /invito to the function, the GET is the fixed page", () => {
    const routes = outputConfig(["invito.html"]).routes;
    expect(routes).toContainEqual({ src: "/invito", methods: ["POST"], dest: "/render?p=/invito" });
    const post = routes.findIndex((r) => "methods" in r);
    const filesystem = routes.findIndex((r) => "handle" in r);
    expect(post).toBeLessThan(filesystem);
  });
});

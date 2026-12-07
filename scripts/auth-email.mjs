/**
 * Writes the Italian sign-in emails of supabase/email (docs/PIANO_BETA_PUBBLICA.md §6) and the 6-digit
 * code into the Supabase project's auth settings, through the Management API.
 *
 *   SUPABASE_PROJECT_REF=xxxx pnpm auth:email          (add --dry-run to only compare)
 *
 * Supabase accepts custom templates only once the project sends through its own SMTP (Resend): before
 * that the call fails with `entitlement_required`.
 *
 * The personal access token goes in SUPABASE_ACCESS_TOKEN; in Claude Code cloud sessions the network
 * proxy adds it to requests for api.supabase.com. Node's fetch needs NODE_USE_ENV_PROXY=1 (package script).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ref = process.env.SUPABASE_PROJECT_REF;
if (!ref) {
  console.error("Imposta SUPABASE_PROJECT_REF con il riferimento del progetto (es. abcdefghijklmnopqrst)");
  process.exit(1);
}
const dryRun = process.argv.includes("--dry-run");
const token = process.env.SUPABASE_ACCESS_TOKEN ?? "proxy-injected";
const url = `https://api.supabase.com/v1/projects/${ref}/config/auth`;
const dir = join(import.meta.dirname, "../supabase/email");
const read = (file) => readFileSync(join(dir, file), "utf8");

const wanted = {
  mailer_otp_length: 6,
  mailer_otp_exp: 86400, // 24 hours: invitations are often opened the next day
  mailer_subjects_magic_link: "Il tuo accesso a Trama",
  mailer_templates_magic_link_content: read("accesso.html"),
  mailer_subjects_confirmation: "Il tuo invito a Trama: conferma la tua email ed entra",
  mailer_templates_confirmation_content: read("primo-accesso.html"),
};

async function call(method, body) {
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${json.message ?? JSON.stringify(json)}`);
  return json;
}

const current = await call("GET");
const changed = Object.keys(wanted).filter((k) => current[k] !== wanted[k]);
if (!current.smtp_host) console.warn("Attenzione: nessun SMTP personalizzato, Supabase rifiuterà i modelli.");
if (!changed.length) {
  console.log("Email d'accesso già aggiornate.");
  process.exit(0);
}
for (const k of changed) console.log(`da aggiornare: ${k}`);
if (dryRun) process.exit(0);
const after = await call("PATCH", Object.fromEntries(changed.map((k) => [k, wanted[k]])));
const wrong = changed.filter((k) => after[k] !== wanted[k]);
if (wrong.length) {
  console.error(`Non aggiornati: ${wrong.join(", ")}`);
  process.exit(1);
}
console.log("Email d'accesso aggiornate.");

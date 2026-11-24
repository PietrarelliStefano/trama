/**
 * Applies the pending migrations of supabase/migrations to the Supabase project through the
 * Management API (no CLI, no Docker), each in a transaction, and records them in
 * supabase_migrations.schema_migrations like the Supabase CLI does.
 *
 *   SUPABASE_PROJECT_REF=xxxx pnpm db:push           (add --dry-run to only list them)
 *
 * Node's fetch ignores HTTPS_PROXY unless NODE_USE_ENV_PROXY=1 (set by the package script).
 *
 * The personal access token goes in SUPABASE_ACCESS_TOKEN; in Claude Code cloud sessions the
 * network proxy adds it to requests for api.supabase.com, so the variable can be absent there.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ref = process.env.SUPABASE_PROJECT_REF;
if (!ref) {
  console.error("Imposta SUPABASE_PROJECT_REF con il riferimento del progetto (es. abcdefghijklmnopqrst)");
  process.exit(1);
}
const dryRun = process.argv.includes("--dry-run");
const token = process.env.SUPABASE_ACCESS_TOKEN ?? "proxy-injected";
const dir = join(import.meta.dirname, "../supabase/migrations");

async function query(sql) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ query: sql }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${text}`);
  return JSON.parse(text);
}

const quote = (s) => `'${s.replaceAll("'", "''")}'`;

if (!dryRun) {
  await query(`create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text);`);
}
const [{ exists }] = await query("select to_regclass('supabase_migrations.schema_migrations') is not null as exists");
const applied = new Set(
  exists ? (await query("select version from supabase_migrations.schema_migrations")).map((r) => r.version) : [],
);

const files = readdirSync(dir)
  .filter((f) => /^\d+_.+\.sql$/.test(f))
  .sort();
// Two files with the same version: the second would be taken as applied and silently skipped (24/11).
const versions = files.map((f) => f.split("_")[0]);
const twins = files.filter((f, i) => versions.indexOf(versions[i]) !== i);
if (twins.length) {
  console.error(`Versione di migrazione ripetuta, rinomina il file non ancora applicato: ${twins.join(", ")}`);
  process.exit(1);
}
const pending = files.filter((f) => !applied.has(f.split("_")[0]));
if (!pending.length) {
  console.log("Nessuna migrazione da applicare: il database è aggiornato.");
  process.exit(0);
}
for (const f of pending) {
  const [version, ...rest] = f.replace(/\.sql$/, "").split("_");
  const name = rest.join("_");
  if (dryRun) {
    console.log(`da applicare: ${f}`);
    continue;
  }
  const sql = readFileSync(join(dir, f), "utf8");
  await query(`begin;
${sql}
insert into supabase_migrations.schema_migrations (version, statements, name) values (${quote(version)}, array[${quote(sql)}], ${quote(name)});
commit;`);
  console.log(`applicata: ${f}`);
}

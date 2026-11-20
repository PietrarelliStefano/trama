/**
 * Copy of the Supabase project's data before a migration (docs/ARCHITETTURA.md A8): every table of the
 * `public` schema, the ids of the accounts they refer to and the list of applied migrations, as one
 * gzipped JSON encrypted with AES-256-GCM (key from a passphrase with scrypt). Written outside the repo.
 *
 *   TRAMA_BACKUP_PASSPHRASE=... SUPABASE_PROJECT_REF=xxxx pnpm db:dump [cartella]
 *
 * Default folder: ~/TramaBackup. Check a copy with `pnpm db:restore-check <file>` (local Postgres).
 * The personal access token goes in SUPABASE_ACCESS_TOKEN (in cloud sessions the proxy adds it).
 * Accounts: only their ids (needed by the foreign keys), never emails or names.
 */
import { createCipheriv, randomBytes, scryptSync } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, relative, resolve } from "node:path";
import { gzipSync } from "node:zlib";

const MAGIC = Buffer.from("TRAMA-BACKUP-1\n");
const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

const ref = process.env.SUPABASE_PROJECT_REF;
const passphrase = process.env.TRAMA_BACKUP_PASSPHRASE;
if (!ref || !passphrase) {
  console.error(
    "Imposta SUPABASE_PROJECT_REF e TRAMA_BACKUP_PASSPHRASE (la frase per cifrare la copia, da conservare a parte).",
  );
  process.exit(1);
}
if (passphrase.length < 12) {
  console.error("TRAMA_BACKUP_PASSPHRASE troppo corta: almeno 12 caratteri.");
  process.exit(1);
}
const dir = resolve(process.argv[2] ?? join(homedir(), "TramaBackup"));
const repo = resolve(import.meta.dirname, "..");
const inside = relative(repo, dir);
if (!inside.startsWith("..") && !isAbsolute(inside)) {
  console.error("La copia contiene dati personali: va scritta fuori dal repo.");
  process.exit(1);
}
const token = process.env.SUPABASE_ACCESS_TOKEN ?? "proxy-injected";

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

const tables = (
  await query(
    "select table_name as name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name",
  )
).map((r) => r.name);
const data = {};
for (const t of tables) {
  const [{ rows }] = await query(
    `select coalesce(json_agg(t), '[]'::json) as rows from public."${t.replaceAll('"', '""')}" t`,
  );
  data[t] = rows;
}
const users = (await query("select id from auth.users order by id")).map((r) => r.id);
const migrations = (
  await query("select version, name from supabase_migrations.schema_migrations order by version")
).map((r) => `${r.version}_${r.name}`);

const at = new Date().toISOString();
const payload = { format: "trama-backup/1", ref, at, migrations, users, tables: data };
const salt = randomBytes(16);
const iv = randomBytes(12);
const key = scryptSync(passphrase, salt, 32, SCRYPT);
const cipher = createCipheriv("aes-256-gcm", key, iv);
const body = Buffer.concat([cipher.update(gzipSync(JSON.stringify(payload))), cipher.final()]);
const file = join(dir, `trama-${ref}-${at.replace(/[-:]/g, "").slice(0, 15)}.json.gz.enc`);
mkdirSync(dir, { recursive: true, mode: 0o700 });
writeFileSync(file, Buffer.concat([MAGIC, salt, iv, cipher.getAuthTag(), body]), { mode: 0o600 });

console.log(`Copia scritta: ${file}`);
for (const t of tables) console.log(`  ${t}: ${data[t].length}`);
console.log(`  account (solo id): ${users.length}; migrazioni applicate: ${migrations.length}`);

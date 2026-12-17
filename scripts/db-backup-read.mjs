/**
 * Reads a copy made by `pnpm db:dump` (used by scripts/db-restore-check.sh):
 *   node scripts/db-backup-read.mjs <file> migrations   → migrations applied at copy time, one per line
 *   node scripts/db-backup-read.mjs <file> sql          → SQL that loads the data and checks the counts
 * Needs TRAMA_BACKUP_PASSPHRASE. A wrong passphrase or a changed byte fails (AES-GCM).
 */
import { createDecipheriv, scryptSync } from "node:crypto";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const MAGIC = Buffer.from("TRAMA-BACKUP-1\n");
const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

const [file, mode] = process.argv.slice(2);
const passphrase = process.env.TRAMA_BACKUP_PASSPHRASE;
if (!file || !["migrations", "sql"].includes(mode) || !passphrase) {
  console.error("Uso: TRAMA_BACKUP_PASSPHRASE=... node scripts/db-backup-read.mjs <copia> migrations|sql");
  process.exit(1);
}
const raw = readFileSync(file);
if (!raw.subarray(0, MAGIC.length).equals(MAGIC)) {
  console.error("Non è una copia di Trama (pnpm db:dump).");
  process.exit(1);
}
let at = MAGIC.length;
const take = (n) => raw.subarray(at, (at += n));
const salt = take(16);
const iv = take(12);
const tag = take(16);
const decipher = createDecipheriv("aes-256-gcm", scryptSync(passphrase, salt, 32, SCRYPT), iv);
decipher.setAuthTag(tag);
let payload;
try {
  payload = JSON.parse(
    gunzipSync(Buffer.concat([decipher.update(raw.subarray(at)), decipher.final()])).toString("utf8"),
  );
} catch {
  console.error("Copia illeggibile: frase sbagliata o file alterato.");
  process.exit(1);
}

if (mode === "migrations") {
  console.log(payload.migrations.join("\n"));
} else {
  const lit = (s) => `'${s.replaceAll("'", "''")}'`;
  const out = [
    "-- Data of a Trama copy: triggers and foreign keys off while loading (they held on the source).",
    "set session_replication_role = replica;",
  ];
  for (const id of payload.users) out.push(`insert into auth.users (id) values (${lit(id)}) on conflict do nothing;`);
  // Some tables are filled by migrations too (the plans catalog): the copy replaces their rows.
  for (const table of Object.keys(payload.tables)) out.push(`delete from public."${table.replaceAll('"', '""')}";`);
  for (const [table, rows] of Object.entries(payload.tables)) {
    if (!rows.length) continue;
    const t = `public."${table.replaceAll('"', '""')}"`;
    // Identity columns (usage_events, client_errors, push_outbox): keep the copy's ids, then move the sequence past them.
    out.push(
      `insert into ${t} overriding system value select * from json_populate_recordset(null::${t}, ${lit(JSON.stringify(rows))});`,
    );
  }
  out.push(
    "do $$ declare c record; begin for c in select table_name, column_name from information_schema.columns where table_schema = 'public' and is_identity = 'YES' loop execute format('select setval(pg_get_serial_sequence(%L, %L), coalesce(max(%I), 0) + 1, false) from public.%I', 'public.' || quote_ident(c.table_name), c.column_name, c.column_name, c.table_name); end loop; end $$;",
  );
  out.push("set session_replication_role = origin;");
  for (const [table, rows] of Object.entries(payload.tables)) {
    const t = `public."${table.replaceAll('"', '""')}"`;
    out.push(
      `do $$ begin if (select count(*) from ${t}) <> ${rows.length} then raise exception 'FAIL ripristino ${table}: righe diverse'; end if; raise notice 'ok - ${table}: ${rows.length} righe'; end $$;`,
    );
  }
  console.log(out.join("\n"));
}

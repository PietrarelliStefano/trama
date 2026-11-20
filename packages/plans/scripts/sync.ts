/**
 * pnpm plans:sync: writes a new migration `<timestamp>_plan_catalog.sql` when the catalog differs from
 * the latest generated one; otherwise says so and writes nothing (migrations are only appended).
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { bodyOf, catalogMigration, catalogSql, MIGRATION_SUFFIX, migrationStamp } from "../src/sql";

const dir = join(import.meta.dirname, "../../../supabase/migrations");
const files = readdirSync(dir).sort();
const generated = files.filter((f) => f.endsWith(MIGRATION_SUFFIX));
const body = catalogSql();
const last = generated.at(-1);
if (last && bodyOf(readFileSync(join(dir, last), "utf8")) === body) {
  console.log(`Il catalogo coincide con ${last}: nessuna migrazione da generare.`);
} else {
  // After every existing migration, whatever its time.
  let stamp = migrationStamp();
  const latest = files.at(-1)?.slice(0, 14);
  if (latest && stamp <= latest) stamp = String(BigInt(latest) + 1n);
  const name = `${stamp}${MIGRATION_SUFFIX}`;
  writeFileSync(join(dir, name), catalogMigration(body));
  console.log(`Scritta supabase/migrations/${name}: applicala con pnpm db:push.`);
}

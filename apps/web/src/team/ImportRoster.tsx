/**
 * «Rosa da file o da Excel» (docs/PIANO_FUNZIONALITA.md F2): rows pasted from a spreadsheet or a CSV file become
 * players of the active team, after a summary with the columns the coach can change. Players already in the roster
 * are never touched; the database decides who may write (RLS on `players`).
 */
import {
  guessColumns,
  planRosterImport,
  readRosterTable,
  ROSTER_FIELDS,
  type Player,
  type RosterField,
  type RosterRow,
  type RosterTable,
  type Team,
} from "@trama/core-data";
import { Button, DataTable, Field, FormGrid, Notice, Section, Select, TextArea } from "@trama/ui";
import { useEffect, useMemo, useState } from "react";
import { FilePick } from "../FilePick";
import { it } from "../it";
import { core } from "../store";

const t = it.team.csv;

export function ImportRoster({ team, onDone }: { team: Team; onDone?: () => void }) {
  const [text, setText] = useState("");
  const [existing, setExisting] = useState<Player[]>([]);
  const [columns, setColumns] = useState<(RosterField | null)[]>([]);
  const [progress, setProgress] = useState<number | null>(null);
  const [done, setDone] = useState<number | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    core
      .listPlayers(team.id)
      .then(setExisting)
      .catch((e: Error) => setError(e.message));
  }, [team.id, done]);

  const table = useMemo<RosterTable | null>(() => (text.trim() ? readRosterTable(text) : null), [text]);
  // New text, new guess; the coach's changes hold until the text changes.
  useEffect(() => setColumns(table ? guessColumns(table) : []), [table]);
  const plan = useMemo(
    () => (table && columns.includes("lastName") ? planRosterImport(table, columns, existing) : null),
    [table, columns, existing],
  );

  const run = async () => {
    if (!plan) return;
    setError("");
    setProgress(0);
    let n = 0;
    try {
      for (const row of plan.create) {
        await core.createPlayer(team.id, row.input);
        setProgress(++n);
      }
      setText("");
      setDone(n);
    } catch (e) {
      setError((e as Error).message);
      // The ones written so far stay: reading the roster again shows them as already there.
      if (n) setDone(n);
    } finally {
      setProgress(null);
    }
  };

  const options = [
    { value: "", label: t.fields.ignore },
    ...ROSTER_FIELDS.map((f) => ({ value: f, label: t.fields[f] })),
  ];
  const feet = it.roster.feet;
  const fullDates = !!table && columns.includes("birthYear") && hasFullDates(table, columns.indexOf("birthYear"));

  return (
    <Section title={t.title} label={t.title} intro={t.intro}>
      <Field label={t.paste}>
        <TextArea
          rows={5}
          value={text}
          placeholder={t.pastePlaceholder}
          spellCheck={false}
          onChange={(e) => {
            setDone(null);
            setText(e.target.value);
          }}
        />
      </Field>
      <div className="row">
        <FilePick
          label={t.file}
          accept=".csv,.tsv,.txt,text/csv,text/plain"
          onFile={async (f) => {
            setDone(null);
            setText(await f.text());
          }}
        />
      </div>

      {table && columns.length > 0 && (
        <>
          <p className="muted small">{t.columnsIntro}</p>
          <FormGrid onSubmit={(e) => e.preventDefault()}>
            {columns.map((f, i) => {
              const sample = table.rows.find((r) => r[i])?.[i];
              return (
                <Field
                  key={i}
                  label={table.header?.[i] || t.column(i + 1)}
                  hint={sample ? t.example(sample) : undefined}
                >
                  <Select
                    value={f ?? ""}
                    options={options}
                    onChange={(e) => {
                      const v = (e.target.value || null) as RosterField | null;
                      // A field belongs to one column: the column that had it goes back to «Non importare».
                      setColumns((now) => now.map((x, j) => (j === i ? v : v && x === v ? null : x)));
                    }}
                  />
                </Field>
              );
            })}
          </FormGrid>
          {!plan && <Notice tone="warn">{t.noLastName}</Notice>}
        </>
      )}

      {plan && (
        <>
          {plan.create.length > 0 ? (
            <DataTable<RosterRow>
              label={t.preview}
              rows={plan.create}
              rowKey={(r) => String(r.line)}
              rowTone={(r) => (r.notes.length ? "warn" : undefined)}
              columns={[
                { key: "n", header: it.roster.number, numeric: true, cell: (r) => r.input.number ?? "" },
                {
                  key: "name",
                  header: it.roster.lastName,
                  primary: true,
                  cell: (r) => [r.input.lastName, r.input.firstName].filter(Boolean).join(" "),
                },
                { key: "role", header: it.roster.position, cell: (r) => r.input.positions?.join(", ") ?? "" },
                { key: "foot", header: it.roster.foot, cell: (r) => (r.input.foot ? feet[r.input.foot] : "") },
                { key: "year", header: it.roster.birthYear, numeric: true, cell: (r) => r.input.birthYear ?? "" },
                { key: "notes", header: t.notes, cell: (r) => r.notes.join("; ") },
              ]}
            />
          ) : (
            <Notice>{t.nothing}</Notice>
          )}
          {fullDates && <p className="muted small">{t.yearOnly}</p>}
          {plan.duplicates.length > 0 && (
            <Notice tone="warn">
              {t.duplicates(plan.duplicates.length)}: {plan.duplicates.map((d) => d.name).join(", ")}.
            </Notice>
          )}
          {plan.errors.length > 0 && (
            <div className="notice">
              <b>{t.errors(plan.errors.length)}</b>
              <ul>
                {plan.errors.map((e) => (
                  <li key={e.line}>
                    {t.line(e.line)}: {e.message}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {plan.create.length > 0 && (
            <div className="row">
              <Button variant="primary" disabled={progress !== null} onClick={() => void run()}>
                {progress !== null ? t.working(progress, plan.create.length) : t.go(plan.create.length)}
              </Button>
            </div>
          )}
        </>
      )}

      {done !== null && (
        <Notice>
          {t.done(done, team.name)}{" "}
          {onDone && (
            <Button variant="quiet" size="sm" onClick={onDone}>
              {t.open}
            </Button>
          )}
        </Notice>
      )}
      {error && <Notice tone="error">{error}</Notice>}
    </Section>
  );
}

/** Some cell of the year column is a whole date (only the year is kept: say so). */
function hasFullDates(table: RosterTable, col: number): boolean {
  return table.rows.some((r) => /\d[/.-]\d/.test(r[col] ?? ""));
}

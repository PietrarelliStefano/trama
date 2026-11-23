/**
 * The team's own settings (plan 2.0, T9: Staff and settings on one page): name, season, category and match
 * day, the same fields as when the team was created. The database checks who may change them.
 */
import type { Team } from "@trama/core-data";
import { Button, Field, FormGrid, Input, Notice, Section, Select, useToast } from "@trama/ui";
import { useState } from "react";
import { it } from "../it";
import { useTeam } from "./team";

const t = it.team;

export function TeamSettings({ team }: { team: Team }) {
  const { updateTeam } = useTeam();
  const toast = useToast();
  const [name, setName] = useState(team.name);
  const [season, setSeason] = useState(team.season);
  const [category, setCategory] = useState(team.category ?? "");
  const [matchDay, setMatchDay] = useState(team.matchWeekday ? String(team.matchWeekday) : "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Section title={t.settings} label={t.settings} intro={t.settingsIntro}>
      <FormGrid
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            await updateTeam({ name, season, category, matchWeekday: matchDay ? Number(matchDay) : null });
            toast(t.settingsSaved, "ok");
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <Field label={t.name}>
          <Input required value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={t.season}>
          <Input required value={season} pattern="\d{4}/\d{2}" onChange={(e) => setSeason(e.target.value)} />
        </Field>
        <Field label={t.category}>
          <Input value={category} placeholder={t.categoryPlaceholder} onChange={(e) => setCategory(e.target.value)} />
        </Field>
        <Field label={t.matchDay}>
          <Select
            value={matchDay}
            onChange={(e) => setMatchDay(e.target.value)}
            placeholder={t.none}
            options={it.weekdays.map((d, i) => ({ value: String(i + 1), label: d }))}
          />
        </Field>
        {error && <Notice tone="error">{error}</Notice>}
        <div className="tu-actions">
          <Button type="submit" variant="primary" disabled={busy}>
            {t.saveSettings}
          </Button>
        </div>
      </FormGrid>
    </Section>
  );
}

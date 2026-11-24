/**
 * «Da fare» in Oggi (24/11, request of Stefano): every item opens exactly what it talks about, and the list can be
 * managed — put an item off to tomorrow, ignore it, write your own tasks with an optional day, tick them. What the
 * staff does is stored per team (`team_todos`), so it holds on every device.
 */
import type { TeamTodo, TeamTodoInput } from "@trama/core-data";
import { addDays } from "@trama/method";
import {
  Button,
  ButtonLink,
  DateField,
  EmptyState,
  Input,
  ListRow,
  Menu,
  Notice,
  ProductDot,
  RowList,
  Section,
  useToast,
} from "@trama/ui";
import { useState, type FormEvent } from "react";
import { it } from "../it";
import { core } from "../store";
import { dayLabel, today } from "../team/dates";
import { todoBoard, type Todo, type TodoLine } from "./today";

const t = it.home;
const m = t.manage;
const shortDay = (date: string) => dayLabel(`${date}T12:00:00`);

function todoText(x: Todo): { title: string; where: string } {
  const where = x.name ? t.whereMatch(x.name) : "";
  switch (x.kind) {
    case "callups":
      return { title: x.count ? t.todo.callupsPending(x.count) : t.todo.callupsNone, where };
    case "lineup":
      return { title: t.todo.lineup, where };
    case "plan":
      return { title: t.todo.plan, where };
    case "session":
      return { title: t.todo.session, where: t.whereToday };
    case "rpe":
      return { title: t.todo.rpe(x.count ?? 0), where: x.name ? t.whereSession(x.name) : "" };
    case "review":
      return { title: t.todo.review, where };
    case "attendance":
      return { title: t.todo.attendance, where: x.name ? t.whereSession(x.name) : "" };
    case "result":
      return { title: t.todo.result, where };
    case "emptyWeek":
      return { title: t.todo.emptyWeek, where: x.name ? t.whereSession(x.name) : "" };
  }
}

const inputOf = (r: TeamTodo, patch: Partial<Pick<TeamTodo, "due" | "snoozedUntil" | "doneAt">>): TeamTodoInput => {
  const next = { due: r.due, snoozedUntil: r.snoozedUntil, doneAt: r.doneAt, ...patch };
  return r.key
    ? { key: r.key, snoozedUntil: next.snoozedUntil, doneAt: next.doneAt }
    : { text: r.text ?? "", due: next.due, snoozedUntil: next.snoozedUntil, doneAt: next.doneAt };
};

export function TodoSection({ teamId, items, rows: initial }: { teamId: string; items: Todo[]; rows: TeamTodo[] }) {
  const [rows, setRows] = useState(initial);
  const [showLater, setShowLater] = useState(false);
  const [text, setText] = useState("");
  const [due, setDue] = useState("");
  const [error, setError] = useState("");
  const toast = useToast();
  const day = today();
  const board = todoBoard(items, rows, day);

  const put = (r: TeamTodo) => setRows((all) => [...all.filter((x) => x.id !== r.id), r]);
  const run = async (job: () => Promise<void>, done?: string) => {
    setError("");
    try {
      await job();
      if (done) toast(done, "ok");
    } catch (e) {
      setError((e as Error).message);
    }
  };
  /** Saves what the staff did with an automatic item (one row per key). */
  const mark = (key: string, patch: { snoozedUntil?: string | null; doneAt?: string | null }, done: string) =>
    run(async () => put(await core.saveTodo(teamId, { key, snoozedUntil: null, doneAt: null, ...patch })), done);
  const update = (r: TeamTodo, patch: Parameters<typeof inputOf>[1], done: string) =>
    run(async () => put(await core.saveTodo(teamId, inputOf(r, patch), r.id)), done);
  const remove = (r: TeamTodo, done: string) =>
    run(async () => {
      await core.deleteTodo(r.id);
      setRows((all) => all.filter((x) => x.id !== r.id));
    }, done);
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    void run(async () => {
      put(await core.saveTodo(teamId, { text, due: due || null }));
      setText("");
      setDue("");
    });
  };

  const line = (l: TodoLine, later: boolean) => {
    if ("auto" in l) {
      const x = l.auto;
      const { title, where } = todoText(x);
      const state = l.row?.doneAt ? m.ignored : l.row?.snoozedUntil ? m.snoozedTo(shortDay(l.row.snoozedUntil)) : "";
      const meta = [it.nav.products[x.product], where, x.date ? shortDay(x.date) : "", later ? state : ""]
        .filter(Boolean)
        .join(" · ");
      return (
        <ListRow
          key={x.key}
          leading={<ProductDot product={x.product} />}
          title={title}
          meta={meta}
          trailing={
            <span className="row tight">
              <ButtonLink size="sm" href={x.href}>
                {t.open}
              </ButtonLink>
              {later && l.row ? (
                <Button size="sm" variant="quiet" onClick={() => void remove(l.row!, m.toastRestored)}>
                  {m.restore}
                </Button>
              ) : (
                <Menu
                  label={m.actions(title)}
                  items={[
                    {
                      label: m.snooze,
                      onSelect: () => void mark(x.key, { snoozedUntil: addDays(day, 1) }, m.toastSnoozed),
                    },
                    {
                      label: m.ignore,
                      onSelect: () => void mark(x.key, { doneAt: new Date().toISOString() }, m.toastIgnored),
                    },
                  ]}
                />
              )}
            </span>
          }
        />
      );
    }
    const r = l.task;
    const title = r.text ?? "";
    const when = r.snoozedUntil && r.snoozedUntil > day ? r.snoozedUntil : r.due;
    const meta = [
      m.reminder,
      when ? (when < day ? m.overdue(shortDay(when)) : later ? m.dueOn(shortDay(when)) : "") : "",
    ]
      .filter(Boolean)
      .join(" · ");
    return (
      <ListRow
        key={r.id}
        leading={
          <input
            type="checkbox"
            aria-label={m.done(title)}
            onChange={() => void update(r, { doneAt: new Date().toISOString() }, m.toastDone)}
          />
        }
        title={title}
        meta={meta}
        trailing={
          later ? (
            <Button
              size="sm"
              variant="quiet"
              onClick={() => void update(r, { due: day, snoozedUntil: null }, m.toastRestored)}
            >
              {m.restoreToday}
            </Button>
          ) : (
            <Menu
              label={m.actions(title)}
              items={[
                { label: m.snooze, onSelect: () => void update(r, { snoozedUntil: addDays(day, 1) }, m.toastSnoozed) },
                { label: m.remove, danger: true, onSelect: () => void remove(r, "") },
              ]}
            />
          )
        }
      />
    );
  };

  return (
    <Section title={t.todoTitle} label={t.todoTitle} actions={<span>{t.todoCount(board.open.length)}</span>}>
      {error && <Notice tone="error">{error}</Notice>}
      {board.open.length === 0 ? (
        <EmptyState title={t.todoNone} />
      ) : (
        <RowList label={m.openList}>{board.open.map((l) => line(l, false))}</RowList>
      )}
      <form className="row tight" onSubmit={add}>
        <Input
          aria-label={m.addLabel}
          placeholder={m.addPlaceholder}
          value={text}
          maxLength={300}
          onChange={(e) => setText(e.target.value)}
        />
        <DateField aria-label={m.dueLabel} value={due} min={day} onChange={setDue} />
        <Button type="submit" size="sm" disabled={!text.trim()}>
          {m.add}
        </Button>
      </form>
      {board.later.length > 0 && (
        <>
          <Button size="sm" variant="quiet" aria-expanded={showLater} onClick={() => setShowLater(!showLater)}>
            {showLater ? m.hideLater : m.later(board.later.length)}
          </Button>
          {showLater && <RowList label={m.laterList}>{board.later.map((l) => line(l, true))}</RowList>}
        </>
      )}
    </Section>
  );
}

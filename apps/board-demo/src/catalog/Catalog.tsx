/**
 * Catalogue of @trama/ui (plan 2.0, T3): every component with invented data, in the dark and light themes.
 * Each block is a `section[data-component]`: e2e/catalog.mjs takes a control screenshot of each.
 */
import {
  Chip,
  DayAdd,
  DayCard,
  DayCardMeta,
  DayMatch,
  RpeMeter,
  WeekDay,
  WeekGrid,
  WeekSwitch,
  WeekSwitchLabel,
  AddCard,
  AiButton,
  Button,
  Card,
  CardGrid,
  LineupPitch,
  MatchHero,
  MediaCard,
  MediaGrid,
  MediaLink,
  NavFooter,
  NavItem,
  NavList,
  Sheet,
  SheetHead,
  SideLayout,
  ProductDot,
  Split,
  StatGrid,
  Summary,
  TitleInput,
  CommandPalette,
  SaveIndicator,
  ButtonLink,
  DataTable,
  DateField,
  TimeField,
  Rail,
  RailGroup,
  RailItem,
  RailSpacer,
  RailTabs,
  RailTool,
  Dialog,
  DrawingThumb,
  Drawer,
  DurationBar,
  EmptyState,
  Field,
  FieldRow,
  InlineForm,
  FormGrid,
  IconButton,
  Input,
  ListRow,
  RowList,
  MatchSteps,
  MonthGrid,
  Menu,
  MicrocycleProfile,
  PairBars,
  AssistantDock,
  ChatBubble,
  ChatLog,
  ChatSuggestion,
  ChatThread,
  DropMenu,
  EventList,
  EventRow,
  Facts,
  ProgressRow,
  ToolBar,
  ToolBarTitle,
  FieldCard,
  FieldClock,
  FieldHead,
  FieldLayout,
  PresenceGrid,
  PresenceTile,
  RpeScale,
  SyncState,
  SeasonLine,
  ShareBars,
  SparkBars,
  Notice,
  NumberStepper,
  PageHeader,
  PitchThumb,
  PlayerNumber,
  Section,
  Segmented,
  Select,
  Stat,
  StatusDot,
  Switch,
  Tabs,
  TextArea,
  TextLink,
  ToastProvider,
  useConfirm,
  useConflict,
  useToast,
  type Column,
  type Status,
  EntryCard,
  EntryText,
  GoogleButton,
  Payoff,
  Wordmark,
} from "@trama/ui";
import type { PresenceStatus } from "@trama/ui";
import { MessagesSquare, Plus, Search, X } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { stillScene } from "@trama/board-core";
import { renderSvg } from "@trama/board-render";
import { demoBoard } from "../demoBoard";
import googleG from "@trama/tokens/icons/google-g.svg";
import { it } from "../it";

const c = it.catalog;
type Player = (typeof c.players)[number];

// The suite's drawn icons (Identità I6): one grid and one stroke, in the colour of the text around them.
const LINE_ICONS = Object.entries(
  import.meta.glob<string>("../../../../packages/tokens/icons/line/*.svg", {
    query: "?raw",
    import: "default",
    eager: true,
  }),
)
  .map(([path, svg]) => ({ name: path.split("/").pop()!.replace(".svg", ""), svg }))
  .sort(
    (a, b) =>
      Number(b.name.startsWith("product-")) - Number(a.name.startsWith("product-")) || a.name.localeCompare(b.name),
  );
const lineIcon = (name: string) => LINE_ICONS.find((i) => i.name === name)!.svg;

function LineIcon({ name }: { name: string }) {
  return <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: lineIcon(name) }} />;
}

function Block({ name, children }: { name: string; children: ReactNode }) {
  return (
    <section className="cat-block" data-component={name} aria-label={name}>
      <h3 className="cat-name">{name}</h3>
      <div className="cat-body">{children}</div>
    </section>
  );
}

function Commands() {
  const [open, setOpen] = useState(false);
  const commands = [
    ...c.commands.map((label) => ({ id: label, label, group: c.commandPages, onSelect: () => undefined })),
    { id: "theme", label: c.commandTheme, group: c.commandActions, hint: "⌘⇧L", onSelect: () => undefined },
  ];
  return (
    <>
      <Button onClick={() => setOpen(true)}>{c.openCommands}</Button>
      <CommandPalette open={open} onClose={() => setOpen(false)} commands={commands} />
    </>
  );
}

function Overlays() {
  const [dialog, setDialog] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [assistant, setAssistant] = useState(false);
  const [ask, confirmDialog] = useConfirm();
  const [askConflict, conflictDialog] = useConflict();
  const toast = useToast();
  return (
    <FieldRow>
      <Button onClick={() => setDialog(true)}>{c.openDialog}</Button>
      <Button onClick={() => void ask(c.confirmText, { action: c.takeOff, danger: true })}>{c.openConfirm}</Button>
      <Button onClick={() => void askConflict(c.conflictText)}>{c.openConflict}</Button>
      <Button onClick={() => setDrawer(true)}>{c.openDrawer}</Button>
      <Button onClick={() => setSheet(true)}>{c.openSheet}</Button>
      <Button onClick={() => setAssistant(true)}>{c.openAssistant}</Button>
      <Button onClick={() => toast(c.toast, "ok")}>{c.openToast}</Button>
      <Dialog
        open={dialog}
        title={c.dialogTitle}
        onClose={() => setDialog(false)}
        actions={
          <>
            <Button onClick={() => setDialog(false)}>{c.secondary}</Button>
            <Button variant="primary" onClick={() => setDialog(false)}>
              {c.primary}
            </Button>
          </>
        }
      >
        <FormGrid onSubmit={(e) => e.preventDefault()}>
          <Field label={c.name}>
            <Input placeholder={c.namePlaceholder} />
          </Field>
          <Field label={c.role}>
            <Select placeholder="—" options={c.roles} defaultValue="" />
          </Field>
        </FormGrid>
      </Dialog>
      <Drawer open={drawer} title={c.drawerTitle} onClose={() => setDrawer(false)}>
        <p>{c.drawerText}</p>
        <DurationBar segments={c.segments} />
      </Drawer>
      {assistant && (
        <AssistantDock label={c.assistantTitle}>
          <SheetHead title={c.assistantTitle} onClose={() => setAssistant(false)} />
          <ChatPieces />
        </AssistantDock>
      )}
      {sheet && (
        <Sheet aria-label={c.sheetTitle}>
          <SheetHead title={c.sheetTitle} onClose={() => setSheet(false)} />
          <p>{c.sheetText}</p>
        </Sheet>
      )}
      {confirmDialog}
      {conflictDialog}
    </FieldRow>
  );
}

function ToolBarDemo() {
  const [title, setTitle] = useState<string>(c.boardTitle);
  return (
    <div style={{ minHeight: 230 }}>
      <ToolBar>
        <Button variant="quiet">{c.back}</Button>
        <ToolBarTitle aria-label={c.titleLabel} value={title} onChange={(e) => setTitle(e.target.value)} />
        <DropMenu label={c.exportMenu} name="catalog-menu">
          <Button variant="quiet">{c.exportVideo}</Button>
          <Button variant="quiet">{c.exportPng}</Button>
          <Button variant="quiet">{c.exportPdf}</Button>
        </DropMenu>
      </ToolBar>
      <ProgressRow label={c.exporting} value={0.4} action={<Button>{c.cancelJob}</Button>} />
    </div>
  );
}

function EventsDemo() {
  const [open, setOpen] = useState<string | null>("e1");
  return (
    <EventList>
      {c.events.map(([key, kind, day, time, title, place]) => (
        <EventRow
          key={key}
          kind={kind}
          current={open === key}
          day={day}
          time={time}
          title={title}
          place={place || undefined}
          onOpen={() => setOpen(open === key ? null : key)}
          actions={<Button variant="quiet">{c.removeEvent}</Button>}
        />
      ))}
    </EventList>
  );
}

function ChatPieces() {
  return (
    <ChatLog>
      <ChatSuggestion onClick={() => undefined}>{c.chatSuggestion}</ChatSuggestion>
      <ChatBubble from="user">{c.chatUser}</ChatBubble>
      <ChatBubble from="assistant">{c.chatAssistant}</ChatBubble>
      <ChatThread title={c.chatThread} meta={c.chatThreadMeta} current onOpen={() => undefined} />
      <ChatThread title={c.chatThreadOld} meta={c.chatThreadOldMeta} onOpen={() => undefined} />
    </ChatLog>
  );
}

function FieldDemo() {
  const [state, setState] = useState<Record<string, PresenceStatus>>(
    Object.fromEntries(c.presence.map(([key, , , status]) => [key, status])),
  );
  const [rpe, setRpe] = useState<number | null>(7);
  const labels: Record<PresenceStatus, string> = Object.fromEntries(
    c.presence.map(([, , , status, label]) => [status, label]),
  ) as Record<PresenceStatus, string>;
  const next: Record<PresenceStatus, PresenceStatus> = {
    none: "present",
    present: "late",
    late: "absent",
    absent: "present",
  };
  return (
    <FieldLayout>
      <FieldHead>
        <b>{c.fieldTitle}</b>
        <SyncState waiting={false}>{c.fieldSaved}</SyncState>
        <SyncState waiting>{c.fieldWaiting}</SyncState>
      </FieldHead>
      <PresenceGrid>
        {c.presence.map(([key, number, name]) => (
          <PresenceTile
            key={key}
            number={number}
            name={name}
            status={state[key]!}
            statusLabel={labels[state[key]!]}
            label={c.presenceLabel(name, labels[state[key]!])}
            onClick={() => setState((s) => ({ ...s, [key]: next[s[key]!] }))}
          />
        ))}
      </PresenceGrid>
      <FieldCard>
        <FieldClock label={c.fieldClockLabel}>4:12</FieldClock>
      </FieldCard>
      <RpeScale label={c.rpeLabel} value={rpe} onChange={setRpe} />
    </FieldLayout>
  );
}

function SeasonLineDemo() {
  const [on, setOn] = useState("c3");
  return (
    <SeasonLine
      stretches={c.season.map(([key, name, start, length, dates]) => ({
        key,
        name,
        start,
        length,
        title: `${name} · ${dates}`,
        now: key === "c3",
      }))}
      selected={on}
      today={0.58}
      onSelect={setOn}
    />
  );
}

export function Catalog() {
  const [theme, setTheme] = useState<"dark" | "light">(
    document.documentElement.dataset.theme === "light" ? "light" : "dark",
  );
  const [day, setDay] = useState("2026-11-24");
  const [time, setTime] = useState("18:30");
  const [goals, setGoals] = useState<number | null>(2);
  const [past, setPast] = useState(false);
  const [view, setView] = useState<string>("list");
  const [tab, setTab] = useState<string>("plan");
  const [month, setMonth] = useState("2026-11");
  const [picked, setPicked] = useState<string | null>("2026-11-24");
  const [pickedPlayer, setPickedPlayer] = useState<string | null>("m3");
  const board = useMemo(() => demoBoard(), []);
  const boardSvgMarkup = useMemo(() => renderSvg(stillScene(board, 0), { label: c.pitchLabel }), [board]);
  const columns: Column<Player>[] = [
    { key: "n", header: c.columns.number, numeric: true, cell: (p) => <PlayerNumber number={p.number} /> },
    { key: "name", header: c.columns.name, primary: true, cell: (p) => <TextLink href="#">{p.name}</TextLink> },
    { key: "role", header: c.columns.role, cell: (p) => p.role },
    { key: "year", header: c.columns.year, numeric: true, cell: (p) => p.year },
    {
      key: "today",
      header: c.columns.today,
      summary: true,
      cell: (p) => <StatusDot status={p.status as Status} label={c.statusLabel[p.status as Status]} />,
    },
    {
      key: "act",
      header: "",
      actions: true,
      cell: (p) => (
        <>
          <Button size="sm">{c.edit}</Button>
          <IconButton size="sm" icon={X} label={`${c.danger}: ${p.name}`} />
        </>
      ),
    },
  ];

  return (
    <ToastProvider>
      <main className="cat">
        <PageHeader
          eyebrow="@trama/ui"
          title={c.title}
          meta={c.intro}
          actions={
            <Segmented
              label={c.theme}
              value={theme}
              onChange={(v) => {
                document.documentElement.dataset.theme = v;
                setTheme(v);
              }}
              options={[
                { value: "dark", label: c.dark },
                { value: "light", label: c.light },
              ]}
            />
          }
        />

        <h2 className="cat-group">{c.groups.base}</h2>
        <Block name="Button · AiButton">
          <FieldRow>
            <Button variant="primary">{c.primary}</Button>
            <Button>{c.secondary}</Button>
            <Button variant="quiet">{c.quiet}</Button>
            <Button variant="danger">{c.danger}</Button>
            <AiButton>{c.ai}</AiButton>
            <Button icon={Plus}>{c.add}</Button>
            <Button size="sm">{c.small}</Button>
            <Button disabled>{c.disabled}</Button>
            <ButtonLink href="#">{c.rowOpen}</ButtonLink>
          </FieldRow>
        </Block>
        <Block name="IconButton">
          <FieldRow>
            <IconButton icon={Search} label={c.search} />
            <IconButton icon={Plus} label={c.add} variant="secondary" />
            <IconButton icon={X} label={c.danger} size="sm" />
          </FieldRow>
        </Block>
        <Block name="Field">
          <FormGrid onSubmit={(e) => e.preventDefault()}>
            <Field label={c.name}>
              <Input placeholder={c.namePlaceholder} />
            </Field>
            <Field label={c.role}>
              <Select placeholder="—" options={c.roles} defaultValue="def" />
            </Field>
            <Field label={c.notes} hint={c.notesHint} wide>
              <TextArea rows={2} />
            </Field>
            <Field label={c.name} error={c.error}>
              <Input defaultValue="?" />
            </Field>
          </FormGrid>
        </Block>
        <Block name="InlineForm">
          <InlineForm onSubmit={(e) => e.preventDefault()}>
            <Input aria-label={c.todoPlaceholder} placeholder={c.todoPlaceholder} />
            <DateField aria-label={c.day} value={day} onChange={setDay} />
            <Button type="submit">{c.todoAdd}</Button>
          </InlineForm>
        </Block>
        <Block name="DateField">
          <FieldRow>
            <Field label={c.day}>
              <DateField value={day} onChange={setDay} />
            </Field>
          </FieldRow>
        </Block>
        <Block name="TimeField">
          <FieldRow>
            <Field label={c.time}>
              <TimeField value={time} onChange={setTime} />
            </Field>
          </FieldRow>
        </Block>
        <Block name="NumberStepper">
          <FieldRow>
            <Field label={c.goals}>
              <NumberStepper label={c.goals} value={goals} onChange={setGoals} max={20} />
            </Field>
          </FieldRow>
        </Block>
        <Block name="Switch">
          <Switch checked={past} onChange={setPast} label={c.showPast} />
        </Block>
        <Block name="Segmented">
          <Segmented label={c.view} value={view} onChange={setView} options={c.views} />
        </Block>
        <Block name="Tabs">
          <Tabs label={c.sections} tabs={c.tabs} value={tab} onChange={setTab} />
        </Block>
        <Block name="Menu">
          <Menu items={c.menu.map((m) => ({ ...m, onSelect: () => undefined }))} />
        </Block>
        <Block name="Dialog · ConfirmDialog · ConflictDialog · Drawer · Sheet · AssistantDock · Toast">
          <Overlays />
        </Block>

        <Block name="CommandPalette">
          <Commands />
        </Block>
        <Block name="SaveIndicator">
          <FieldRow>
            <SaveIndicator state={{ kind: "saved" }} />
            <SaveIndicator state={{ kind: "pending" }} />
            <SaveIndicator state={{ kind: "saving" }} />
            <SaveIndicator state={{ kind: "error", message: "la rete non risponde" }} />
            <SaveIndicator state={{ kind: "saved" }} readOnly />
          </FieldRow>
        </Block>

        <h2 className="cat-group">{c.groups.structure}</h2>
        <Block name="PageHeader">
          <PageHeader
            eyebrow={c.eyebrow}
            title={c.pageTitle}
            meta={c.pageMeta}
            actions={<Button variant="primary">{c.add}</Button>}
          />
        </Block>
        <Block name="Section">
          <Section title={c.sectionTitle} intro={c.sectionIntro} actions={<Button size="sm">{c.rowOpen}</Button>}>
            <RowList>
              <ListRow
                leading={<StatusDot status="ok" label="" />}
                title={c.rowTitle}
                meta={c.rowMeta}
                trailing={<Button size="sm">{c.rowOpen}</Button>}
              />
            </RowList>
          </Section>
        </Block>
        <Block name="DataTable">
          <DataTable
            label={c.tableLabel}
            rows={c.players}
            rowKey={(p) => p.id}
            columns={columns}
            details={(p) => p.name}
          />
        </Block>
        <Block name="Stat">
          <div className="cat-stats">
            {c.stats.map((s) => (
              <Stat
                key={s.label}
                value={s.value}
                label={s.label}
                tone={s.tone}
                {...("unit" in s ? { unit: s.unit } : {})}
              />
            ))}
          </div>
        </Block>
        <Block name="Notice">
          <Notice>{c.notice}</Notice>
          <Notice tone="warn">{c.warn}</Notice>
          <Notice tone="error">{c.error}</Notice>
        </Block>
        <Block name="EmptyState">
          <EmptyState
            title={c.emptyTitle}
            text={c.emptyText}
            action={<Button variant="primary">{c.emptyAction}</Button>}
          />
        </Block>

        <Block name="Split · Card · CardGrid · AddCard · TitleInput">
          <Split
            aside={
              <>
                <Card tone="selected" label={c.cards.selected}>
                  <b>{c.cards.selected}</b>
                  <span>{c.cards.selectedText}</span>
                </Card>
                <Card title={c.cards.bench}>
                  <RowList>
                    {c.cards.benchPlayers.map((n, i) => (
                      <ListRow key={n} leading={<PlayerNumber number={12 + i * 2} />} title={n} />
                    ))}
                  </RowList>
                </Card>
              </>
            }
          >
            <CardGrid>
              <Card
                tone="accent"
                corner={
                  <Button variant="quiet" size="sm" aria-label={c.cards.remove}>
                    ✕
                  </Button>
                }
              >
                <TitleInput aria-label={c.cards.concept} defaultValue={c.cards.concept} />
                <TextArea aria-label={c.cards.conceptText} rows={3} defaultValue={c.cards.conceptText} />
              </Card>
              <AddCard onClick={() => undefined}>{c.cards.add}</AddCard>
            </CardGrid>
          </Split>
        </Block>

        <Block name="Summary · StatGrid · ProductDot · MediaLink">
          <Summary title={c.summary.title} meta={c.summary.meta} />
          <StatGrid>
            <Stat tone="ok" value="16" label={c.stats[0].label} />
            <Stat tone="warn" value="2" label={c.stats[1].label} />
          </StatGrid>
          <RowList>
            <ListRow leading={<ProductDot product="train" />} title={c.summary.todoTrain} />
            <ListRow leading={<ProductDot product="squad" />} title={c.summary.todoSquad} />
          </RowList>
          <div className="cat-pitch">
            <MediaLink href="#catalog" svg={boardSvgMarkup} title={c.pitchLabel} />
          </div>
        </Block>

        <Block name="SideLayout · NavList · MediaGrid · MediaCard">
          <SideLayout
            side={
              <NavList label={c.gallery.folders}>
                <NavItem active>{c.gallery.all}</NavItem>
                <NavItem>{c.gallery.folder}</NavItem>
                <NavFooter>
                  <Button variant="quiet" size="sm">
                    {c.gallery.rename}
                  </Button>
                </NavFooter>
              </NavList>
            }
          >
            <MediaGrid>
              <li>
                <AddCard onClick={() => undefined}>{c.gallery.add}</AddCard>
              </li>
              <MediaCard
                svg={boardSvgMarkup}
                openLabel={c.pitchLabel}
                onOpen={() => undefined}
                title={c.pitchLabel}
                meta={c.gallery.meta}
                actions={
                  <Menu label={c.gallery.more} items={c.menu.map((m) => ({ ...m, onSelect: () => undefined }))} />
                }
              />
            </MediaGrid>
          </SideLayout>
        </Block>

        <h2 className="cat-group">{c.groups.football}</h2>
        <Block name="MicrocycleProfile">
          <MicrocycleProfile days={c.profileDays} note={c.profileNote} />
        </Block>
        <Block name="PitchThumb">
          <div className="cat-pitch">
            <PitchThumb doc={board} label={c.pitchLabel} />
          </div>
        </Block>
        <Block name="ToolBar · ToolBarTitle · DropMenu · ProgressRow">
          <ToolBarDemo />
        </Block>
        <Block name="EventList · EventRow">
          <EventsDemo />
        </Block>
        <Block name="EntryCard · Wordmark · Payoff · EntryText · GoogleButton">
          <EntryCard>
            <Wordmark name={c.entryName} sub={c.entrySub} label={`${c.entryName} ${c.entrySub}`} />
            <Payoff>{c.entryPayoff}</Payoff>
            <EntryText>{c.entryText}</EntryText>
            <GoogleButton icon={googleG} onClick={() => undefined}>
              {c.entryGoogle}
            </GoogleButton>
          </EntryCard>
        </Block>
        <Block name="ChatLog · ChatBubble · ChatSuggestion · ChatThread">
          <div style={{ maxWidth: 400 }}>
            <ChatPieces />
          </div>
        </Block>
        <Block name="FieldLayout · FieldHead · SyncState · PresenceTile · FieldCard · FieldClock · RpeScale">
          <FieldDemo />
        </Block>
        <Block name="SeasonLine">
          <SeasonLineDemo />
        </Block>
        <Block name="ShareBars">
          <ShareBars
            rows={c.shares.map(([key, label, value, highlighted]) => ({
              key,
              label,
              value,
              valueLabel: `${value}′`,
              highlighted,
            }))}
          />
        </Block>
        <Block name="Facts · SparkBars">
          <Facts items={c.facts.map(([key, value, label]) => ({ key, value, label }))} />
          <SparkBars
            label={c.sparkLabel}
            bars={[320, 410, 380, 0, 450, 520, 300, 480, 390, 410].map((ua, i) => ({
              key: String(i),
              value: ua,
              title: c.sparkTitle(i + 1, ua),
            }))}
          />
        </Block>
        <Block name="DrawingThumb">
          <FieldRow>
            <DrawingThumb svg={boardSvgMarkup} />
            <DrawingThumb svg={null} emptyText={c.thumbEmpty} />
          </FieldRow>
        </Block>
        <Block name="PairBars">
          <div style={{ maxWidth: 420 }}>
            <PairBars
              tone="load"
              label={c.pairsLabel}
              slots={6}
              pairs={c.pairs.map(([key, planned, real, date, monotony]) => ({
                key,
                first: planned,
                second: real,
                firstTitle: c.pairsPlanned(planned),
                secondTitle: c.pairsReal(real),
                lines: [date, monotony],
                warn: [false, Number(monotony) > 2],
              }))}
            />
          </div>
        </Block>
        <Block name="LineupPitch">
          <div className="cat-pitch">
            <LineupPitch
              label={c.lineupLabel}
              players={c.lineupPlayers.map((p) => ({ ...p, label: p.name }))}
              selected={pickedPlayer}
              onSelect={(id) => setPickedPlayer(pickedPlayer === id ? null : id)}
            />
          </div>
        </Block>
        <Block name="PlayerNumber · StatusDot">
          <FieldRow>
            <PlayerNumber number={10} />
            <PlayerNumber number={null} />
            <StatusDot status="ok" />
            <StatusDot status="warn" />
            <StatusDot status="out" />
            <StatusDot status="none" />
          </FieldRow>
        </Block>
        <Block name="MatchHero">
          <MatchHero
            us={c.hero.us}
            where={c.hero.where}
            them={c.hero.them}
            meta={c.hero.meta}
            countdown={c.hero.countdown}
            action={
              <Button variant="quiet" size="sm">
                {c.hero.close}
              </Button>
            }
          />
        </Block>
        <Block name="WeekSwitch · WeekGrid · WeekDay · DayCard · Chip · RpeMeter">
          <WeekSwitch
            label={c.week.nav}
            prevLabel={c.week.prev}
            nextLabel={c.week.next}
            onPrev={() => undefined}
            onNext={() => undefined}
          >
            <WeekSwitchLabel week={c.week.number} range={c.week.range} />
          </WeekSwitch>
          <WeekGrid>
            {c.week.days.map((d, i) => (
              <WeekDay
                key={d.weekday}
                weekday={d.weekday}
                day={23 + i}
                today={i === 1}
                matchday={d.md === "MD"}
                todayLabel={c.week.today}
                chip={<Chip kind={d.kind}>{d.md}</Chip>}
              >
                {d.md === "MD" ? (
                  <DayMatch>
                    <b>{c.week.match}</b>
                    <DayCardMeta>15:00</DayCardMeta>
                  </DayMatch>
                ) : d.title ? (
                  <DayCard kind={d.kind} open={i === 1}>
                    <b>{d.title}</b>
                    <DayCardMeta>18:00 · 90′</DayCardMeta>
                    <RpeMeter value={d.rpe} />
                  </DayCard>
                ) : (
                  <DayAdd>{c.week.add}</DayAdd>
                )}
              </WeekDay>
            ))}
          </WeekGrid>
        </Block>
        <Block name="MatchSteps">
          <MatchSteps steps={c.steps} />
        </Block>
        <Block name="MonthGrid">
          <MonthGrid
            month={month}
            entries={c.monthEntries}
            selected={picked}
            today="2026-11-24"
            onSelect={setPicked}
            onMonth={setMonth}
          />
        </Block>
        <Block name="Rail · RailItem · RailTabs · RailTool">
          {/* The rail is fixed to the window: the frame (a transform) keeps it inside the block. */}
          <div className="cat-rail">
            <Rail label={c.rail.label} product="train">
              <RailGroup label={c.rail.team} team>
                <RailItem
                  href="#rail"
                  color="team"
                  team
                  icon={<LineIcon name="roster" />}
                  title={c.rail.teamName}
                  hint={c.rail.teamHint}
                />
              </RailGroup>
              <RailTool icon={<Search aria-hidden="true" />} shortcut="⌘K" onClick={() => undefined}>
                {c.rail.search}
              </RailTool>
              <RailGroup>
                <RailItem href="#rail" color="today" icon={<LineIcon name="today" />} title={c.rail.today} />
              </RailGroup>
              <RailGroup>
                <RailItem
                  href="#rail"
                  color="train"
                  active
                  icon={<LineIcon name="product-train" />}
                  title={c.rail.train}
                  hint={c.rail.trainHint}
                  busy
                />
                <RailTabs pages={c.rail.sections} activeId={c.rail.sections[0]!.id} label={c.rail.train} />
              </RailGroup>
              <RailSpacer />
              <RailItem
                color="assistant"
                expanded={false}
                onClick={() => undefined}
                icon={<MessagesSquare aria-hidden="true" />}
                title={c.rail.assistant}
              />
            </Rail>
          </div>
        </Block>
        <Block name="Icone">
          <ul className="cat-icons">
            {LINE_ICONS.map((i) => (
              <li key={i.name}>
                <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: i.svg }} />
                <small>{i.name}</small>
              </li>
            ))}
          </ul>
        </Block>
        <Block name="DurationBar">
          <DurationBar segments={c.segments} />
        </Block>
      </main>
    </ToastProvider>
  );
}

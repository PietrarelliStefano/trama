/**
 * The beta inside the app (docs/BETA_ADMIN.md §8): starts measuring once signed in, shows the notice the first
 * time, holds the «Segnala» window (with the right to object) and sends the errors nobody caught. The admin is
 * never measured and sees «Amministrazione» in the rail.
 */
import { Button, Dialog, Field, Notice, RowList, ListRow, Segmented, Switch, TextArea, useToast } from "@trama/ui";
import { Component, createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { it } from "../it";
import { useSession } from "../session";
import { supabase } from "../store";
import { useTeam } from "../team/team";
import { routeTemplate } from "../telemetry/events";
import { ScreenshotCover } from "./ScreenshotCover";
import {
  appVersion,
  captureErrors,
  deviceKind,
  flush,
  reportError as reportCaught,
  setTelemetryOrg,
  startTelemetry,
  stopTelemetry,
  track,
} from "../telemetry/telemetry";
import {
  answerSurvey,
  dismissSurvey,
  markNoticeSeen,
  saveOrigin,
  myBeta,
  myFeedback,
  reportError,
  sendFeedback,
  setOptOut,
  supabaseTransport,
  type FeedbackKind,
  type MyBeta,
  type MyFeedback,
} from "./api";
import { forgetOrigin, pendingOrigin } from "./origin";

const t = it.beta;

interface BetaState {
  loaded: boolean;
  admin: boolean;
  /** Opens «Segnala» (and the switch of the measure). */
  openReport: () => void;
}

const BetaContext = createContext<BetaState>({ loaded: false, admin: false, openReport: () => undefined });

export const useBeta = () => useContext(BetaContext);

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined;

export function BetaProvider({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const { orgId } = useTeam();
  const [me, setMe] = useState<MyBeta | null>(null);
  const [notice, setNotice] = useState(false);
  const [report, setReport] = useState(false);

  // Errors: from every signed-in account, also those who objected (they are needed to make the app work).
  useEffect(() => (supabase && user ? captureErrors(reportError) : undefined), [user]);

  // Where the tester came from, once after the sign-in (block 3 of the public beta); kept for the next visit if it fails.
  useEffect(() => {
    if (!supabase || !user) return;
    void saveOrigin(pendingOrigin()).then(forgetOrigin, () => undefined);
  }, [user]);

  useEffect(() => {
    // Without accounts (development, browser tests) the answer is local: no notice, admin only for the demo.
    if (supabase && !user) return;
    let live = true;
    myBeta()
      .then((b) => {
        if (!live) return;
        setMe(b);
        if (!b.admin && !b.noticeSeen) setNotice(true);
      })
      .catch(() => live && setMe({ admin: false, noticeSeen: true, optedOut: false }));
    return () => {
      live = false;
    };
  }, [user]);

  // Measuring: only with an account, never for the admin or those who objected.
  const measured = !!(supabase && url && key && me && !me.admin && !me.optedOut);
  useEffect(() => {
    if (!measured || !supabase || !url || !key) return;
    startTelemetry(supabaseTransport(supabase, url, key));
    return () => {
      void flush(true);
      stopTelemetry();
    };
  }, [measured]);

  useEffect(() => setTelemetryOrg(orgId ?? null), [orgId]);

  const openReport = useCallback(() => setReport(true), []);
  const value: BetaState = { loaded: me !== null, admin: !!me?.admin, openReport };

  return (
    <BetaContext.Provider value={value}>
      {children}
      <NoticeDialog
        open={notice}
        onClose={(settings) => {
          setNotice(false);
          track("notice.seen");
          void markNoticeSeen().catch(() => undefined);
          if (settings) setReport(true);
        }}
      />
      <SurveyDialog
        open={!!me?.survey && !notice && !report}
        onDone={() => setMe((m) => (m ? { ...m, survey: false } : m))}
      />
      {report && me && (
        <ReportDialog
          optedOut={me.optedOut}
          onOptOut={(out) => setMe({ ...me, optedOut: out })}
          onClose={() => setReport(false)}
        />
      )}
    </BetaContext.Provider>
  );
}

/** «Quanto ti mancherebbe Trama?» after 14 days (P3): 1–5 and why; «Più tardi» puts it off a week. */
function SurveyDialog({ open, onDone }: { open: boolean; onDone: () => void }) {
  const toast = useToast();
  const [score, setScore] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const later = () => {
    onDone();
    void dismissSurvey().catch(() => undefined);
  };
  const send = async () => {
    if (!score) {
      setError(t.surveyPick);
      return;
    }
    setBusy(true);
    try {
      await answerSurvey(Number(score), reason.trim());
      toast(t.surveyThanks);
      onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={open}
      title={t.surveyTitle}
      onClose={later}
      actions={
        <>
          <Button onClick={later}>{t.surveyLater}</Button>
          <Button variant="primary" disabled={busy} onClick={() => void send()}>
            {t.surveySend}
          </Button>
        </>
      }
    >
      <p>{t.surveyQuestion}</p>
      <Segmented
        label={t.surveyQuestion}
        value={score}
        onChange={(v) => {
          setScore(v);
          setError("");
        }}
        options={t.surveyScale.map((label, i) => ({ value: String(i + 1), label: `${i + 1} · ${label}` }))}
      />
      <Field label={t.surveyWhy} hint={t.noNames} error={error || undefined}>
        <TextArea rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </Dialog>
  );
}

function NoticeDialog({ open, onClose }: { open: boolean; onClose: (settings: boolean) => void }) {
  return (
    <Dialog
      open={open}
      title={t.noticeTitle}
      onClose={() => onClose(false)}
      actions={
        <>
          <Button onClick={() => onClose(true)}>{t.noticeSettings}</Button>
          <Button variant="primary" onClick={() => onClose(false)}>
            {t.noticeOk}
          </Button>
        </>
      }
    >
      <p>{t.noticeIntro}</p>
      <RowList label={t.weRecord}>
        {t.recorded.map((r) => (
          <ListRow key={r} title={r} meta={t.weRecord} />
        ))}
        {t.notRecorded.map((r) => (
          <ListRow key={r} title={r} meta={t.never} />
        ))}
      </RowList>
      <Notice>{t.noticeFoot}</Notice>
    </Dialog>
  );
}

function ReportDialog({
  optedOut,
  onOptOut,
  onClose,
}: {
  optedOut: boolean;
  onOptOut: (out: boolean) => void;
  onClose: () => void;
}) {
  const toast = useToast();
  const { orgId } = useTeam();
  const [kind, setKind] = useState<FeedbackKind>("problem");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [mine, setMine] = useState<MyFeedback[]>([]);
  const [shot, setShot] = useState<Blob | null>(null);
  const onShot = useCallback((b: Blob | null) => setShot(b), []);
  const page = routeTemplate(location.hash);

  useEffect(() => {
    void myFeedback().then(setMine, () => setMine([]));
  }, []);

  const send = async () => {
    if (!body.trim()) {
      setError(t.empty);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const r = await sendFeedback({
        kind,
        body: body.trim(),
        route: page,
        version: appVersion(),
        device: deviceKind(),
        org: orgId ?? null,
        screenshot: shot,
      });
      track("feedback.sent", { kind });
      if (shot && !r.screenshotSaved) toast(t.screenshotFailed, "error");
      else toast(t.sent);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      title={t.reportTitle}
      onClose={onClose}
      actions={
        <>
          <Button onClick={onClose}>{it.cancel}</Button>
          <Button variant="primary" disabled={busy} onClick={() => void send()}>
            {busy ? t.sending : t.send}
          </Button>
        </>
      }
    >
      <Segmented
        label={t.kind}
        value={kind}
        onChange={setKind}
        options={(Object.keys(t.kinds) as FeedbackKind[]).map((k) => ({ value: k, label: t.kinds[k] }))}
      />
      <Field label={t.body} hint={t.noNames} error={error || undefined}>
        <TextArea
          rows={5}
          maxLength={2000}
          placeholder={t.bodyPlaceholder}
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
      </Field>
      <ScreenshotCover onChange={onShot} />
      <p className="muted">{t.autoInfo(page)}</p>
      {mine.length > 0 && (
        <RowList label={t.mine}>
          {mine.slice(0, 5).map((f) => (
            <ListRow
              key={f.id}
              title={f.body}
              meta={[t.kinds[f.kind], t.status[f.status], f.admin_reply ? `${t.reply}: ${f.admin_reply}` : ""]
                .filter(Boolean)
                .join(" · ")}
            />
          ))}
        </RowList>
      )}
      <Field label={t.measure} hint={t.measureHint}>
        <Switch
          checked={!optedOut}
          label={t.measureOn}
          onChange={(on) => {
            void setOptOut(!on).then(
              () => {
                onOptOut(!on);
                toast(t.measureSaved(on));
              },
              (e: Error) => setError(e.message),
            );
          }}
        />
      </Field>
    </Dialog>
  );
}

/** A page that broke: a short message instead of a blank screen, and the error to the beta's list. */
export class CrashBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: unknown) {
    reportCaught(error);
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="home">
        <section className="panel stack narrow" role="alert">
          <h2>{t.crashTitle}</h2>
          <p>{t.crashText}</p>
          <p>
            <Button variant="primary" onClick={() => location.reload()}>
              {t.crashReload}
            </Button>
          </p>
        </section>
      </div>
    );
  }
}

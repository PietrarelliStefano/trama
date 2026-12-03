/**
 * «Il tuo account» under the staff of the team (docs/PIANO_CRITICITA.md, C7): «Scarica i miei dati» (one JSON file,
 * `myData.ts`) and «Elimina l'account», confirmed by typing ELIMINA. The database decides what goes and what stays
 * (`delete_my_account`); a refusal (the only owner of a club with members) comes back as its Italian message.
 */
import { Button, Field, FieldRow, Input, Notice, Section, Stack } from "@trama/ui";
import { useState } from "react";
import { it } from "../it";
import { useSession } from "../session";
import { removeAllPhotos } from "../modules/board/photos";
import { core } from "../store";
import { myData, myDataFileName } from "./myData";

const t = it.team.account;

export function Account() {
  const { user, store, signOut } = useSession();
  const [busy, setBusy] = useState<"download" | "remove" | null>(null);
  const [asking, setAsking] = useState(false);
  const [word, setWord] = useState("");
  const [error, setError] = useState("");

  const download = async () => {
    setBusy("download");
    setError("");
    try {
      const data = await myData({ id: user?.id ?? "local", email: user?.email ?? null }, store);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: "application/json" }));
      a.download = myDataFileName();
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    setBusy("remove");
    setError("");
    try {
      await removeAllPhotos();
      await core.deleteMyAccount();
      await signOut();
      location.hash = "#/";
      location.reload();
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  };

  return (
    <Section title={t.title} label={t.title} intro={t.intro}>
      <FieldRow>
        <Button onClick={() => void download()} disabled={busy !== null}>
          {busy === "download" ? t.downloading : t.download}
        </Button>
        {!asking && (
          <Button variant="danger" onClick={() => setAsking(true)} disabled={busy !== null}>
            {t.remove}
          </Button>
        )}
      </FieldRow>
      {asking && (
        <Stack>
          <Notice tone="warn">
            <strong>{t.removeTitle}</strong> {t.removeText}
          </Notice>
          <Field label={t.typeWord}>
            <Input value={word} autoComplete="off" onChange={(e) => setWord(e.target.value)} />
          </Field>
          <FieldRow>
            <Button variant="danger" disabled={word.trim() !== t.word || busy !== null} onClick={() => void remove()}>
              {busy === "remove" ? t.removing : t.confirm}
            </Button>
            <Button
              onClick={() => {
                setAsking(false);
                setWord("");
              }}
              disabled={busy !== null}
            >
              {t.cancel}
            </Button>
          </FieldRow>
        </Stack>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </Section>
  );
}

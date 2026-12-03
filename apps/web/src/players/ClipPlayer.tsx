/** One clip: the signed URL (10 minutes) is asked only when the user presses «Guarda». */
import { Button, Notice } from "@trama/ui";
import { useState } from "react";
import { it } from "../it";
import { players } from "../store";

const t = it.players;

export function ClipPlayer({ title, path }: { title: string; path: string }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  if (url) return <video src={url} controls autoPlay playsInline preload="metadata" aria-label={title} />;
  return (
    <>
      <Button
        variant="quiet"
        onClick={async () => {
          setError("");
          try {
            setUrl(await players.clipUrl(path));
          } catch (e) {
            setError((e as Error).message);
          }
        }}
      >
        {t.clipOpen(title)}
      </Button>
      {error && <Notice tone="error">{error}</Notice>}
    </>
  );
}

/** Switches of an organisation (docs/PIANO_GIOCATORI.md §0): read once per organisation, only to hide buttons. */
import type { OrgFeature } from "@trama/core-data";
import { useEffect, useState } from "react";
import { players } from "../store";

const cache = new Map<string, Promise<OrgFeature[]>>();

export function orgFeatures(orgId: string): Promise<OrgFeature[]> {
  let p = cache.get(orgId);
  if (!p) {
    p = players.orgFeatures(orgId).catch(() => [] as OrgFeature[]);
    cache.set(orgId, p);
  }
  return p;
}

export function useOrgFeatures(orgId: string | null | undefined): OrgFeature[] {
  const [features, setFeatures] = useState<OrgFeature[]>([]);
  useEffect(() => {
    if (!orgId) return;
    let alive = true;
    void orgFeatures(orgId).then((f) => alive && setFeatures(f));
    return () => {
      alive = false;
    };
  }, [orgId]);
  return features;
}

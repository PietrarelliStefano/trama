/** The features of Trama Board for the active organisation (docs/PIANO_VENDITA.md V4). */
import { useMemo } from "react";
import { useRights } from "../rights";
import { boardFeatures, type BoardFeatures } from "./boardFeatures";
import { sellingOn } from "./paddle";

export function useBoardFeatures(): BoardFeatures {
  const { entitlements } = useRights();
  return useMemo(() => {
    const e = entitlements.find((x) => x.module === "board" && x.active);
    return boardFeatures(e?.limits ?? null, sellingOn());
  }, [entitlements]);
}

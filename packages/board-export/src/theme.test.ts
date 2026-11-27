import { describe, expect, it } from "vitest";
import { blobOfDataUrl } from "./theme";

describe("crest from a data URL, without fetch (C4)", () => {
  it("decodes base64 and plain data URLs with their type", async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>';
    const b64 = blobOfDataUrl(`data:image/svg+xml;base64,${btoa(svg)}`);
    expect(b64.type).toBe("image/svg+xml");
    expect(await b64.text()).toBe(svg);
    const plain = blobOfDataUrl(`data:image/svg+xml,${encodeURIComponent(svg)}`);
    expect(await plain.text()).toBe(svg);
    const bytes = new Uint8Array(await blobOfDataUrl("data:image/png;base64,iVBORw0K").arrayBuffer());
    expect([...bytes.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
  });
});

import { assertBoard, sceneAt, totalDuration } from "@trama/board-core";
import { describe, expect, it } from "vitest";
import { loginAction } from "./action";

describe("sign-in action", () => {
  it("is a light, valid board of a few seconds, ending with the ball at the striker under the Focus", () => {
    const doc = assertBoard(loginAction());
    const total = totalDuration(doc);
    expect(total).toBeGreaterThan(5);
    expect(total).toBeLessThan(10);
    const end = sceneAt(doc, total);
    const ball = end.entities.find((e) => e.id === "ball")!;
    const nine = end.entities.find((e) => e.id === "a9")!;
    // The ball sits at 1.25 disc radii from the carrier (size "l": under 3 m).
    expect(Math.hypot(ball.x - nine.x, ball.y - nine.y)).toBeLessThan(3);
    expect(end.annotations.some((a) => a.type === "spotlight")).toBe(true);
    expect(doc.entities.filter((e) => e.kind !== "ball")).toHaveLength(8);
  });
});

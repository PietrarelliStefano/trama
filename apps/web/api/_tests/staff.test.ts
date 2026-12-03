import { describe, expect, it } from "vitest";
import { readStaffActions, staffText, SYSTEM } from "../_ai/contract";

const answer = (json: string) => `Sposto il lavoro sulla riaggressione a martedì.\n\n\`\`\`trama\n${json}\n\`\`\``;

describe("the assistant's actions on the sessions", () => {
  it("are asked in the chat's prompt", () => {
    expect(SYSTEM.chat).toContain("```trama");
    expect(SYSTEM.chat).toContain("feedback dell'ultima partita");
  });

  it("are read from the block closing the answer, checked and kept in range", () => {
    const actions = readStaffActions(
      answer(
        JSON.stringify({
          actions: [
            { type: "edit_session", day: 1, title: "Riaggressione", plannedRpe: 14 },
            {
              type: "add_exercise",
              day: 1,
              position: 2,
              exercise: { name: "Rondo 5c2", phase: "iniziale", minutes: 500 },
            },
            {
              type: "new_session",
              day: 3,
              week: "next",
              title: "Durata",
              exercises: [{ name: "Possesso", minutes: 30 }],
            },
            { type: "remove_exercise", day: 9, index: 0 },
            { type: "move_session", day: 2, to: 2 },
            { type: "edit_session", day: 4 },
            { type: "boh" },
          ],
        }),
      ),
    );
    expect(actions.map((a) => a.type)).toEqual(["edit_session", "add_exercise", "new_session"]);
    expect(actions[0]).toEqual({ type: "edit_session", day: 1, title: "Riaggressione", plannedRpe: 10 });
    const add = actions[1] as Extract<(typeof actions)[number], { type: "add_exercise" }>;
    expect(add.exercise).toMatchObject({
      name: "Rondo 5c2",
      phase: "iniziale",
      minutes: 120,
      libraryId: null,
      drawing: null,
    });
    expect(actions[2]).toMatchObject({ week: "next", day: 3, minutes: 30, plannedRpe: 5 });
  });

  it("are none while the block is still arriving or is not JSON", () => {
    expect(readStaffActions('Testo\n```trama\n{"actions":[{"type":"remove_session","day":1}]')).toEqual([]);
    expect(readStaffActions(answer("non è json"))).toEqual([]);
    expect(readStaffActions("Solo una risposta.")).toEqual([]);
  });

  it("leave the coach the text only", () => {
    expect(staffText(answer('{"actions":[]}'))).toBe("Sposto il lavoro sulla riaggressione a martedì.");
    expect(staffText("Testo\n```trama\n{")).toBe("Testo");
  });
});

/**
 * «Scarica i miei dati» (docs/PIANO_CRITICITA.md, C7): one JSON file with what the signed-in user has in Trama — the
 * account, the organisations and their role, the backup of every team they can read (the same as «Scarica un
 * backup»), their boards and the assistant's conversations. Read with the user's own rights: nothing of others'.
 */
import type { BoardStore } from "@trama/board-store";
import { core } from "../store";
import { teamBackup } from "./backup";

export const ACCOUNT_FORMAT = "trama-account/1";

export async function myData(account: { id: string; email: string | null }, store: BoardStore, now = new Date()) {
  const orgs = await core.listOrgs();
  const teams = await core.listTeams();
  const [members, backups, boards, chats] = await Promise.all([
    Promise.all(orgs.map(async (o) => ({ org: o, members: await core.listMembers(o.id).catch(() => []) }))),
    Promise.all(teams.map((t) => teamBackup(t, now))),
    store
      .listBoards()
      .then((list) => Promise.all(list.map(async (b) => ({ ...b, doc: await store.getBoard(b.id) }))))
      .catch(() => []),
    Promise.all(
      teams.map(async (t) => {
        const threads = await core.listChatThreads(t.id).catch(() => []);
        return {
          teamId: t.id,
          threads: (await Promise.all(threads.map((x) => core.getChatThread(x.id).catch(() => null)))).filter(Boolean),
        };
      }),
    ),
  ]);
  return {
    format: ACCOUNT_FORMAT,
    exportedAt: now.toISOString(),
    account,
    organisations: members.map(({ org, members: list }) => ({
      ...org,
      role: list.find((m) => m.userId === account.id)?.role ?? null,
    })),
    teams: backups,
    boards,
    assistant: chats,
  };
}

/** «Trama dati <dd-mm-yyyy>.json». */
export function myDataFileName(now = new Date()): string {
  const d = String(now.getDate()).padStart(2, "0");
  const m = String(now.getMonth() + 1).padStart(2, "0");
  return `Trama dati ${d}-${m}-${now.getFullYear()}.json`;
}

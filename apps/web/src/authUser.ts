/**
 * Keeps the same user object while the same person stays signed in. Supabase hands out a new session (and a new
 * `User` object) when it refreshes the token, which happens on coming back to the tab after a while: a new object
 * re-ran everything keyed on the user (teams, rights, the open board) and the reload overwrote unsaved edits.
 */
import type { User } from "@supabase/supabase-js";

export function keepUser(prev: User | null, next: User | null): User | null {
  return prev && next && prev.id === next.id ? prev : next;
}

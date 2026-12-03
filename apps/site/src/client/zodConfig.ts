/**
 * Zod without its compiled fast path, as in the app (apps/web/src/zodConfig.ts, docs/PIANO_CRITICITA.md C4): it
 * builds functions from strings, which the site's Content-Security-Policy (`script-src 'self'`) refuses. Imported
 * first by player.ts, before board-core reads a document.
 */
import { z } from "zod";

z.config({ jitless: true });

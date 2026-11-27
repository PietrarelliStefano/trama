/**
 * Zod without its compiled fast path (docs/PIANO_CRITICITA.md, C4): it builds functions from strings, which the site's
 * Content-Security-Policy (`script-src 'self'`, no `unsafe-eval`) refuses. Imported first by main.tsx, before any
 * schema is used; the same Zod instance serves the packages of the suite.
 */
import { z } from "zod";

z.config({ jitless: true });

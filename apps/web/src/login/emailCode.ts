/** What the user typed as the emailed code: digits only (spaces and dashes from a copied code go away). */
export const codeDigits = (raw: string) => raw.replace(/\D/g, "");

/** Supabase sends 6 to 10 digits (the project's setting); fewer cannot be a code. */
export const CODE_MIN = 6;

/**
 * The email code is offered once Supabase sends it: own SMTP and the templates of supabase/email/ (the built-in
 * service only mails the team, 2 an hour). `VITE_EMAIL_LOGIN=on` in the deployment.
 */
export const EMAIL_LOGIN = import.meta.env.VITE_EMAIL_LOGIN === "on";

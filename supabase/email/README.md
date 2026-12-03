# Email di accesso

`codice.html` è il testo delle email con il codice d'accesso (`Login.tsx`, «Accedi con l'email»). In Supabase va in
due modelli, perché il primo accesso di un indirizzo nuovo usa «Confirm signup» e i successivi «Magic link»:

- `mailer_templates_magic_link_content` e `mailer_templates_confirmation_content`: il contenuto di `codice.html`;
- `mailer_subjects_magic_link` e `mailer_subjects_confirmation`: `Il tuo codice per Trama: {{ .Token }}`.

Si impostano con la Management API (`PATCH /v1/projects/<ref>/config/auth`) o in Authentication → Emails. Nessun
link nell'email: aprirebbe il browser del telefono, mentre l'accesso è partito altrove (per esempio dentro Instagram).

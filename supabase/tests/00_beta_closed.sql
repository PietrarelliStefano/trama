-- The tests of the other areas were written for the free grants of the catalog (board and train, without Squad): for them the
-- public beta is closed, so new organisations start as before 20261204110000_beta_rights. zz_beta_rights.sql opens it, checks
-- the beta's rights and closes it again. In production the beta is open (the migration's default).
update private.beta_settings set open = false;
-- Invite-only beta (20261204150000_beta_invite): the other tests sign in new accounts that were never invited, so for them the
-- beta is open to everyone; zz_beta_invite.sql switches to invitations and back.
update private.beta_settings set access_mode = 'open';

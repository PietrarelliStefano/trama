-- «In prima squadra»: a player who usually trains elsewhere (e.g. with the first team) without being injured
-- or absent. Out of this team's trainings, still available for its matches.
alter table public.availability drop constraint if exists availability_status_check;
alter table public.availability add constraint availability_status_check
  check (status in ('injured', 'ill', 'absent', 'suspended', 'doubtful', 'first_team'));

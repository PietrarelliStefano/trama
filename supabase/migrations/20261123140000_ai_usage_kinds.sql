-- Every kind of AI request counts towards the daily limit: the check allowed only week, session and chat,
-- so the inserts of the others (review, exercise, drawing, adapt) failed and went uncounted. Adds the board
-- from text (Trama Board, 23/11).
alter table public.ai_usage drop constraint if exists ai_usage_kind_check;
alter table public.ai_usage add constraint ai_usage_kind_check
  check (kind in ('week', 'session', 'chat', 'review', 'exercise', 'drawing', 'adapt', 'board'));

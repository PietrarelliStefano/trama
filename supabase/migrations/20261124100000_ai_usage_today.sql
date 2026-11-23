-- «Compila "oggi" dalle analisi delle partite» (TrainMind's realtaAi, Train › Metodo): one more kind of AI request
-- that counts towards the daily limit.
alter table public.ai_usage drop constraint if exists ai_usage_kind_check;
alter table public.ai_usage add constraint ai_usage_kind_check
  check (kind in ('week', 'session', 'chat', 'review', 'exercise', 'drawing', 'adapt', 'board', 'today'));

alter table public.sundays add column supplies text check (supplies is null or char_length(supplies) <= 300);

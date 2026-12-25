-- Real scores the user copied from a bureau, each stored with our estimate at that moment.
-- Keeping the estimate lets us measure honestly how close the formula was.
create table bureau_scores (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references users(id) on delete cascade,
  bureau     text not null check (bureau in ('cibil', 'experian', 'equifax', 'crif')),
  score      int not null check (score between 300 and 900),
  as_on      date not null,
  estimate   int check (estimate between 300 and 900),
  created_at timestamptz not null default now(),
  unique (user_id, bureau, as_on)
);

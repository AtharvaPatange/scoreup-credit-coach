-- Users and login sessions
create table users (
  id            uuid primary key,
  email         text not null unique,
  name          text not null,
  password_hash text not null,
  created_at    timestamptz not null default now()
);

-- We store only a hash of the session token, so a leaked database cannot be used to log in.
create table sessions (
  token_hash text primary key,
  user_id    uuid not null references users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index sessions_user on sessions(user_id);

-- The user's current credit profile and plan choices (one row per user)
create table profiles (
  user_id    uuid primary key references users(id) on delete cascade,
  data       jsonb not null,
  plan       jsonb not null default '{"deselected":[],"selectedExtra":[],"done":[]}',
  updated_at timestamptz not null default now()
);

-- One row each time the profile changes. "What changed" compares two of these.
create table snapshots (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references users(id) on delete cascade,
  score      int check (score between 300 and 900),
  profile    jsonb not null,
  reason     text not null,
  created_at timestamptz not null default now()
);
create index snapshots_user on snapshots(user_id, id desc);

-- Proof of what the user agreed to, when, and until when
create table consents (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references users(id) on delete cascade,
  source     text not null,
  purpose    text not null,
  granted_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);
create index consents_user on consents(user_id);

-- Counts attempts so passwords cannot be guessed by brute force
create table rate_limits (
  key      text primary key,
  count    int not null,
  reset_at timestamptz not null
);

create table if not exists public.career_profiles (
  id uuid primary key,
  pin_hash text,
  profile_json jsonb not null,
  linked_resume_id uuid references public.resumes(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.career_profiles enable row level security;

create table if not exists public.role_analyses (
  id uuid primary key default gen_random_uuid(),
  resume_id uuid not null references public.resumes(id) on delete cascade,
  target_role text not null,
  result jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists public.skill_projects (
  id uuid primary key default gen_random_uuid(),
  resume_id uuid not null references public.resumes(id) on delete cascade,
  title text not null,
  objective text not null,
  target_role text not null,
  skills jsonb not null default '[]'::jsonb,
  duration_days integer not null check (duration_days between 3 and 7),
  architecture_overview text not null,
  daily_milestones jsonb not null default '[]'::jsonb,
  deliverables jsonb not null default '[]'::jsonb,
  draft_bullet text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.bullet_rewrites (
  id uuid primary key default gen_random_uuid(),
  resume_id uuid not null references public.resumes(id) on delete cascade,
  job_description text not null,
  rewrites jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists public.interview_sessions (
  id uuid primary key default gen_random_uuid(),
  resume_id uuid not null references public.resumes(id) on delete cascade,
  target_role text,
  questions jsonb not null,
  evaluations jsonb,
  created_at timestamptz not null default now()
);

insert into storage.buckets (id, name, public)
values ('resumes', 'resumes', false)
on conflict (id) do nothing;

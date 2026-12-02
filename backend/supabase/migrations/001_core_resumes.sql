create extension if not exists pgcrypto;

create table if not exists public.resumes (
  id uuid primary key default gen_random_uuid(),
  file_name text not null,
  file_type text not null check (file_type in (
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/png',
    'image/jpeg',
    'image/webp'
  )),
  file_size integer not null check (file_size between 1 and 5242880),
  page_count integer not null check (page_count >= 1),
  storage_path text not null unique,
  raw_text text not null default '',
  extracted_pages jsonb not null default '[]'::jsonb,
  parser_traps jsonb not null default '[]'::jsonb,
  parsed_profile jsonb not null default '{}'::jsonb,
  selected_dream_job text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.resumes enable row level security;

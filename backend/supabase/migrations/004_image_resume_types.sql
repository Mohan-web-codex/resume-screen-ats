alter table public.resumes
  drop constraint if exists resumes_file_type_check;

alter table public.resumes
  add constraint resumes_file_type_check
  check (file_type in (
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/png',
    'image/jpeg',
    'image/webp'
  ));

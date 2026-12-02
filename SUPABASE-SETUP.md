# Supabase setup (5 minutes, free)

1. Go to supabase.com → sign up → **New project** (any name, save the database password, pick the nearest region).
2. Left menu → **SQL Editor** → **New query** → paste this → **Run**:

```sql
create table reports (
  id text primary key,
  user_id uuid not null default auth.uid(),
  data jsonb not null,
  updated bigint
);
alter table reports enable row level security;
create policy "owner only" on reports for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
```

3. **Authentication → Users → Add user → Create new user**: enter your email + a password, tick *Auto confirm user*.
4. **Authentication → Sign In / Providers**: turn **off** "Allow new users to sign up" (so only you can log in).
5. **Project Settings → API**: copy the **Project URL** and the **anon public** key.
6. In the tool: **Reports → ☁️ Cloud sync**, paste URL + key, enter your email + password, tap **Sign in**. Do the same on each device.

Only your login can read or write the reports; the anon key alone is useless.

---

## LessonStage library (PDF, PowerPoint, links and edits — files up to 100 MB)

Everything is saved in your Supabase project and shows up in **📚 Library** on every device where you are signed in (**Reports → ☁️ Cloud sync**, step 6).

### One-time Storage setup (needed for files bigger than 12 MB)

**SQL Editor → New query → paste this → Run** (safe to run again):

```sql
-- Run once in Supabase SQL Editor to enable larger LessonStage file uploads.
-- Creates a private bucket with a 100 MB per-file cap.
insert into storage.buckets (id, name, public, file_size_limit)
values ('lessonstage-library', 'lessonstage-library', false, 104857600)
on conflict (id) do update set public = false, file_size_limit = 104857600;

drop policy if exists "LessonStage users upload own files" on storage.objects;
drop policy if exists "LessonStage users read own files" on storage.objects;
drop policy if exists "LessonStage users update own files" on storage.objects;
drop policy if exists "LessonStage users delete own files" on storage.objects;

create policy "LessonStage users upload own files"
on storage.objects for insert to authenticated
with check (bucket_id = 'lessonstage-library' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "LessonStage users read own files"
on storage.objects for select to authenticated
using (bucket_id = 'lessonstage-library' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "LessonStage users update own files"
on storage.objects for update to authenticated
using (bucket_id = 'lessonstage-library' and (storage.foldername(name))[1] = auth.uid()::text)
with check (bucket_id = 'lessonstage-library' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "LessonStage users delete own files"
on storage.objects for delete to authenticated
using (bucket_id = 'lessonstage-library' and (storage.foldername(name))[1] = auth.uid()::text);
```

This creates a **private** bucket `lessonstage-library` (100 MB per file). Each signed-in user can only read and write files inside their own folder.

### What gets stored

| What | Where | Notes |
| --- | --- | --- |
| PDF / PowerPoint / image file | Storage bucket `lessonstage-library`, folder = your user id | up to **100 MB**; a small row `stage:<file name>\|<size>` in `reports` points to it |
| Website / YouTube link | `reports` row `stage:link\|<url>` | link only |
| Your edits for a file (drawings, slide notes, words, study cards) | `reports` row `stage:meta:<file name>\|<size>` | saved a few seconds after each change and when you switch tabs; loaded automatically when you open the same file again |

- Rows whose `id` starts with `stage:` are ignored by the Reports list.
- If the Storage SQL has **not** been run, files up to 12 MB still sync the old way (inside the `reports` table); bigger files stay on that device only and Stage tells you to run the SQL.
- Files saved earlier in the old format keep opening normally.
- Deleting an item in the Library removes the file, its link row and its saved edits.
- Without sign-in, everything still saves in the browser and uploads the next time you sign in and open the Library.

---

## Private parent links (one link per student)

**SQL Editor → New query → paste this → Run** (safe to run again):

```sql
create table if not exists parent_reports (
  token text not null,
  rid text not null,
  user_id uuid not null default auth.uid(),
  data jsonb not null,
  updated bigint,
  primary key (token, rid)
);
alter table parent_reports enable row level security;
drop policy if exists "owner only" on parent_reports;
create policy "owner only" on parent_reports for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

create or replace function get_parent_reports(p_token text)
returns table(rid text, data jsonb, updated bigint)
language sql security definer set search_path = public as $$
  select rid, data, updated from parent_reports
  where token = p_token and length(p_token) >= 12
  order by updated desc;
$$;
revoke all on function get_parent_reports(text) from public;
grant execute on function get_parent_reports(text) to anon, authenticated;
```

Use: Reports → saved list → tap 🔗 on any report of the student → send the link on WhatsApp. **Stop sharing** in the same window turns the link off.

### Family and academy links

Reports → **Family / Academy links**:
- **Family link**: one link that shows several students together (for example siblings).
- **Academy link**: one private link for the academy staff. It shows **only the students you tick**; students who do not belong to the academy are never listed. Do not send it to parents.
- Edit the ticked students any time with **Edit students**; the link stays the same and updates itself.

No new SQL is needed for these.

### Optional: "parent confirms they have seen it"

Run this once (safe to run again). Without it everything still works; only the seen tick is missing.

```sql
create table if not exists parent_seen (
  token text not null,
  rid text not null,
  user_id uuid,
  seen_at timestamptz not null default now(),
  primary key (token, rid)
);
alter table parent_seen enable row level security;
drop policy if exists "owner read" on parent_seen;
create policy "owner read" on parent_seen for select using (auth.uid() = user_id);
drop policy if exists "owner delete" on parent_seen;
create policy "owner delete" on parent_seen for delete using (auth.uid() = user_id);

create or replace function mark_report_seen(p_token text, p_rid text)
returns void language sql security definer set search_path = public as $$
  insert into parent_seen(token, rid, user_id)
  select token, rid, user_id from parent_reports
  where token = p_token and rid = p_rid and length(p_token) >= 12
  on conflict (token, rid) do nothing;
$$;

create or replace function get_parent_seen(p_token text)
returns table(rid text) language sql security definer set search_path = public as $$
  select rid from parent_seen where token = p_token and length(p_token) >= 12;
$$;

revoke all on function mark_report_seen(text, text) from public;
revoke all on function get_parent_seen(text) from public;
grant execute on function mark_report_seen(text, text) to anon, authenticated;
grant execute on function get_parent_seen(text) to anon, authenticated;
```

### Separate parent site (so parents never see your main site)

1. On GitHub create a **new repository** (for example `parent-reports`) and turn on **Settings → Pages** (main branch).
2. Upload **only** `r.html` to it.
3. In the app open any parent link window and type the address in **Parent site address**, for example `https://prompterhelp.github.io/parent-reports/`. It is saved on that device.
4. Links already sent keep working on the old address until you press **Stop sharing** and send a new one.

-- Dán toàn bộ đoạn SQL này vào Supabase -> SQL Editor -> bấm Run (1 lần duy nhất)

-- 1. Tạo bảng lưu dữ liệu trang web (hồ sơ, danh sách tranh, link MXH, bảng giá)
create table if not exists public.studio_state (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- Bật bảo mật RLS (chỉ server có Service Role Key mới đọc/ghi được)
alter table public.studio_state enable row level security;

-- 2. Tạo kho lưu ảnh công khai tên là "artworks"
insert into storage.buckets (id, name, public)
values ('artworks', 'artworks', true)
on conflict (id) do update set public = true;

-- 3. Cho phép khách truy cập xem ảnh trong kho "artworks"
drop policy if exists "Public read artworks" on storage.objects;
create policy "Public read artworks"
on storage.objects for select
using (bucket_id = 'artworks');

-- 분실물 제자리 · Supabase 설정 (SQL Editor에 통째로 붙여 넣고 Run)

-- 1) 칸 정보: 종류 → 실제 칸 이름 (보관실 칸이 정해지면 shelf_name, place 를 고치세요)
create table if not exists shelves (
  category   text primary key,
  shelf_name text not null,
  place      text
);
insert into shelves (category, shelf_name, place) values
  ('의류', 'A칸', '보관실 왼쪽 첫째 칸'),
  ('물병·텀블러', 'B칸', '보관실 왼쪽 둘째 칸'),
  ('필기구·필통', 'C칸', '보관실 가운데 첫째 칸'),
  ('책·공책', 'D칸', '보관실 가운데 둘째 칸'),
  ('전자기기·소품', 'E칸', '보관실 오른쪽 첫째 칸'),
  ('기타', 'F칸', '보관실 오른쪽 둘째 칸')
on conflict (category) do nothing;

-- 2) 물건 기록
create table if not exists items (
  id           bigint generated always as identity primary key,
  category     text not null references shelves(category),
  ai_category  text,                  -- 모델이 처음 고른 종류
  ai_prob      real,                  -- 모델 확률
  corrected    boolean default false, -- 학생이 종류를 직접 바꿨는가
  model        text,
  photo_path   text not null,
  finder_name  text not null,         -- 공개 목록에는 보이지 않음
  reg_seconds  real,                  -- 처음 찍은 순간부터 등록까지 (성공 기준 S3)
  app_version  text,
  status       text not null default '보관 중' check (status in ('보관 중', '회수됨')),
  created_at   timestamptz not null default now()
);

-- 3) 회수 기록
create table if not exists pickups (
  id          bigint generated always as identity primary key,
  item_id     bigint not null references items(id),
  picker_name text not null,
  picked_at   timestamptz not null default now()
);

-- 4) 공개 목록: 이름을 뺀 보기
create or replace view items_public as
  select i.id, i.category, s.shelf_name, i.photo_path, i.status, i.created_at
  from items i join shelves s on s.category = i.category;

-- 5) 권한: 학생(anon)은 등록·회수·공개 목록만, 선생님(로그인)은 전체 기록
alter table shelves enable row level security;
alter table items   enable row level security;
alter table pickups enable row level security;

create policy "anyone reads shelves"   on shelves for select using (true);
create policy "anyone registers items" on items   for insert to anon, authenticated
  with check (status = '보관 중');
create policy "staff reads items"      on items   for select to authenticated using (true);
create policy "staff reads pickups"    on pickups for select to authenticated using (true);

revoke all on items, pickups from anon;
grant insert on items to anon;
grant select on items_public, shelves to anon, authenticated;

-- 6) 회수 처리: 상태 변경과 회수 기록을 한 번에 (학생은 이 함수로만 회수)
create or replace function pick_up(p_item bigint, p_name text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if coalesce(trim(p_name), '') = '' then raise exception 'name required'; end if;
  update items set status = '회수됨' where id = p_item and status = '보관 중';
  if not found then raise exception 'item not available'; end if;
  insert into pickups (item_id, picker_name) values (p_item, trim(p_name));
end $$;
grant execute on function pick_up(bigint, text) to anon, authenticated;

-- 7) 사진 저장소: 누구나 보기·올리기 (지우기·덮어쓰기는 불가)
insert into storage.buckets (id, name, public) values ('item-photos', 'item-photos', true)
  on conflict (id) do nothing;
create policy "anyone uploads item photos" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'item-photos');

-- 8) 권한 보강 (배포 테스트 T5에서 permission denied 발견 → 추가)
grant usage on schema public to anon, authenticated;
grant insert on items to anon, authenticated;
grant select on items, pickups to authenticated;
grant select on items_public, shelves to anon, authenticated;
grant execute on function pick_up(bigint, text) to anon, authenticated;

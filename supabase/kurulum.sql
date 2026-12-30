-- Kapı pencere kontrol: Supabase kurulumu.
-- Supabase > SQL Editor içinde tamamını bir kez çalıştırın. Tekrar çalıştırmak kayıtları silmez.

create table if not exists public.kullanicilar (
  id uuid primary key references auth.users(id) on delete cascade,
  ad text not null default '',
  firma text not null default '',
  eposta text not null default '',          -- e-postasız kayıtta boş
  rol text not null default 'bekliyor' check (rol in ('bekliyor','izleyici','saha','yonetici')),
  kayit_zamani timestamptz not null default now()
);

alter table public.kullanicilar add column if not exists firma text not null default '';
-- izleyici: her şeyi görür, hiçbir şeyi değiştiremez
alter table public.kullanicilar drop constraint if exists kullanicilar_rol_check;
alter table public.kullanicilar add constraint kullanicilar_rol_check check (rol in ('bekliyor','izleyici','saha','yonetici'));

create table if not exists public.pdfler (
  id uuid primary key,
  bina text not null,
  ad text not null,
  yol text not null,
  sayfalar jsonb not null,
  yukleme_zamani timestamptz not null default now()
);

create table if not exists public.kapilar (
  id uuid primary key default gen_random_uuid(),
  bina text not null,
  ad text not null,
  tip text not null check (tip in ('kapi','buyuk','pencere')),
  olcu text not null default '',
  tedarik text not null default '' check (tedarik in ('','S','E')),
  yerler jsonb not null default '[]',
  durum text not null default 'yok' check (durum in ('takili','degil','yok')),
  firma text not null default '' check (length(firma) <= 80),      -- montajı yapanın firması
  montajci text not null default '' check (length(montajci) <= 80), -- montajı yapan kişi
  montaj_tarihi date,
  notu text not null default '',
  isaretleyen text not null default '',
  isaret_zamani timestamptz,
  guncellendi timestamptz not null default now(),
  unique (bina, ad)
);
create index if not exists kapilar_guncellendi on public.kapilar (guncellendi);

create table if not exists public.isaretler (
  id uuid primary key,
  kapi_id uuid not null references public.kapilar(id) on delete cascade,
  durum text not null,
  firma text not null,
  montajci text not null default '',
  montaj_tarihi date,
  notu text not null,
  kullanici_id uuid,
  kullanici_ad text not null,
  zaman timestamptz not null
);
create index if not exists isaretler_kapi on public.isaretler (kapi_id, zaman desc);

-- Takılı kapılara sahadan yazılan yorumlar. İşareti, firmayı ve tarihi değiştirmez.
alter table public.kapilar add column if not exists yorum integer not null default 0;      -- kapanmamış yorum sayısı
create table if not exists public.yorumlar (
  id uuid primary key,
  kapi_id uuid not null references public.kapilar(id) on delete cascade,
  metin text not null check (length(metin) between 1 and 1000),
  kullanici_id uuid,
  kullanici_ad text not null,
  zaman timestamptz not null,
  kapandi timestamptz
);
create index if not exists yorumlar_kapi on public.yorumlar (kapi_id, zaman desc);

-- Oturumdaki kişinin rolü. Kayıt yoksa 'bekliyor'.
create or replace function public.rolum() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select rol from public.kullanicilar where id = auth.uid()), 'bekliyor')
$$;

-- E-postayla ilk kayıt olan kişi yönetici olur. Sonrakiler ve e-postasız kaydolanlar onay bekler.
create or replace function public.yeni_kullanici() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  lock table public.kullanicilar in share row exclusive mode;
  insert into public.kullanicilar (id, ad, firma, eposta, rol)
  values (new.id,
          left(coalesce(nullif(trim(new.raw_user_meta_data->>'ad'), ''), nullif(split_part(new.email, '@', 1), ''), 'Adsız'), 80),
          left(coalesce(trim(new.raw_user_meta_data->>'firma'), ''), 80),
          coalesce(new.email, ''),
          case when coalesce(new.email, '') = '' or exists (select 1 from public.kullanicilar where eposta <> '') then 'bekliyor' else 'yonetici' end)
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists yeni_kullanici on auth.users;
create trigger yeni_kullanici after insert on auth.users
  for each row execute function public.yeni_kullanici();

-- Sahadan gelen işaret. Aynı kayıt iki kez gelirse bir kez yazılır;
-- çevrimdışı bekleyip geç gelen eski işaret, daha yeni işaretin üstüne yazmaz.
create or replace function public.isaretle(
  p_id uuid, p_kapi uuid, p_durum text, p_montajci text, p_montaj_tarihi date, p_firma text, p_not text, p_zaman timestamptz
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_ad text;
  v_eski text;
  v_zaman timestamptz := least(p_zaman, now());
  v_firma text := trim(coalesce(p_firma, ''));
  v_montajci text := trim(coalesce(p_montajci, ''));
begin
  if public.rolum() not in ('saha','yonetici') then
    raise exception 'Yetkiniz yok' using errcode = '42501';
  end if;
  if p_durum = 'takili' then
    if v_montajci = '' or v_firma = '' or p_montaj_tarihi is null then
      raise exception 'Takılı için ad, montaj tarihi ve firma gerekli' using errcode = '22023';
    end if;
    if p_montaj_tarihi > (now() at time zone 'utc')::date + 1 then
      raise exception 'Montaj tarihi ileri bir gün olamaz' using errcode = '22023';
    end if;
  else
    v_montajci := ''; v_firma := ''; p_montaj_tarihi := null;
  end if;
  select durum into v_eski from public.kapilar where id = p_kapi for update;
  if not found then return; end if;
  if exists (select 1 from public.isaretler where id = p_id) then return; end if;   -- bağlantı koptuğu için tekrar gelen kayıt
  -- Takılı bir kapıyı yalnızca yönetici değiştirir.
  if v_eski = 'takili' and public.rolum() <> 'yonetici' then
    raise exception 'Kapı zaten takılı, yalnızca yönetici değiştirebilir' using errcode = 'KPK01';
  end if;
  select ad into v_ad from public.kullanicilar where id = auth.uid();
  insert into public.isaretler (id, kapi_id, durum, firma, montajci, montaj_tarihi, notu, kullanici_id, kullanici_ad, zaman)
  values (p_id, p_kapi, p_durum, v_firma, v_montajci, p_montaj_tarihi, left(p_not, 1000), auth.uid(), v_ad, v_zaman)
  on conflict (id) do nothing;
  if not found then return; end if;
  update public.kapilar
     set durum = p_durum, firma = v_firma, montajci = v_montajci, montaj_tarihi = p_montaj_tarihi, notu = left(p_not, 1000),
         isaretleyen = v_ad, isaret_zamani = v_zaman, guncellendi = clock_timestamp()
   where id = p_kapi and (isaret_zamani is null or isaret_zamani <= v_zaman);
end $$;

create or replace function public.yorum_yaz(p_id uuid, p_kapi uuid, p_metin text, p_zaman timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.rolum() not in ('saha','yonetici') then
    raise exception 'Yetkiniz yok' using errcode = '42501';
  end if;
  perform 1 from public.kapilar where id = p_kapi for update;
  if not found then return; end if;
  insert into public.yorumlar (id, kapi_id, metin, kullanici_id, kullanici_ad, zaman)
  values (p_id, p_kapi, left(trim(p_metin), 1000), auth.uid(), (select ad from public.kullanicilar where id = auth.uid()), least(p_zaman, now()))
  on conflict (id) do nothing;
  if not found then return; end if;
  update public.kapilar set yorum = yorum + 1, guncellendi = clock_timestamp() where id = p_kapi;
end $$;

-- Yönetici yorumu tamamlandı sayar; ünlem kalkar, yorum kayıtta durur.
create or replace function public.yorum_kapat(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_kapi uuid;
begin
  if public.rolum() <> 'yonetici' then
    raise exception 'Yetkiniz yok' using errcode = '42501';
  end if;
  select kapi_id into v_kapi from public.yorumlar where id = p_id;
  perform 1 from public.kapilar where id = v_kapi for update;
  update public.yorumlar set kapandi = now() where id = p_id and kapandi is null;
  if not found then return; end if;
  update public.kapilar set yorum = greatest(yorum - 1, 0), guncellendi = clock_timestamp() where id = v_kapi;
end $$;

-- PDF'ten okunan veya elle eklenen kapıları binaya işler.
-- Aynı bina ve numara varsa yeri eklenir, sahada verilmiş işaret korunur.
create or replace function public.kapi_ekle(p_bina text, p_liste jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.rolum() <> 'yonetici' then
    raise exception 'Yetkiniz yok' using errcode = '42501';
  end if;
  insert into public.kapilar as k (bina, ad, tip, olcu, tedarik, yerler, durum)
  select p_bina, x.ad, x.tip, coalesce(x.olcu,''), coalesce(x.tedarik,''), coalesce(x.yerler,'[]'), coalesce(x.durum,'yok')
    from jsonb_to_recordset(p_liste) as x(ad text, tip text, olcu text, tedarik text, yerler jsonb, durum text)
  on conflict (bina, ad) do update
     set tip = excluded.tip,
         olcu = coalesce(nullif(excluded.olcu, ''), k.olcu),
         tedarik = coalesce(nullif(excluded.tedarik, ''), k.tedarik),
         yerler = k.yerler || excluded.yerler,
         durum = case when k.isaret_zamani is null and excluded.durum <> 'yok' then excluded.durum else k.durum end,
         guncellendi = clock_timestamp();
end $$;

-- PDF'i siler. Başka PDF'te yeri kalmayan ve sahada hiç işaretlenmemiş kapılar da silinir.
create or replace function public.pdf_sil(p_pdf uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.rolum() <> 'yonetici' then
    raise exception 'Yetkiniz yok' using errcode = '42501';
  end if;
  update public.kapilar k
     set yerler = coalesce((select jsonb_agg(y) from jsonb_array_elements(k.yerler) y where y->>'pdf' <> p_pdf::text), '[]'),
         guncellendi = clock_timestamp()
   where k.yerler @> jsonb_build_array(jsonb_build_object('pdf', p_pdf::text));
  delete from public.kapilar where yerler = '[]' and isaret_zamani is null
     and bina = (select bina from public.pdfler where id = p_pdf);
  delete from public.pdfler where id = p_pdf;
end $$;

alter table public.kullanicilar enable row level security;
alter table public.pdfler       enable row level security;
alter table public.kapilar      enable row level security;
alter table public.isaretler    enable row level security;
alter table public.yorumlar     enable row level security;

revoke all on public.kullanicilar, public.pdfler, public.kapilar, public.isaretler, public.yorumlar from anon, authenticated;
grant select on public.kullanicilar, public.pdfler, public.kapilar, public.isaretler, public.yorumlar to authenticated;
grant update (rol, ad) on public.kullanicilar to authenticated;
grant insert on public.pdfler to authenticated;
grant delete on public.kapilar to authenticated;

drop policy if exists oku on public.kullanicilar;
create policy oku on public.kullanicilar for select to authenticated
  using (id = (select auth.uid()) or (select public.rolum()) = 'yonetici');
drop policy if exists rol_ver on public.kullanicilar;
create policy rol_ver on public.kullanicilar for update to authenticated
  using ((select public.rolum()) = 'yonetici' and id <> (select auth.uid()))
  with check ((select public.rolum()) = 'yonetici' and id <> (select auth.uid()));

drop policy if exists oku on public.pdfler;
create policy oku on public.pdfler for select to authenticated using ((select public.rolum()) in ('izleyici','saha','yonetici'));
drop policy if exists ekle on public.pdfler;
create policy ekle on public.pdfler for insert to authenticated with check ((select public.rolum()) = 'yonetici');

drop policy if exists oku on public.kapilar;
create policy oku on public.kapilar for select to authenticated using ((select public.rolum()) in ('izleyici','saha','yonetici'));
drop policy if exists sil on public.kapilar;
create policy sil on public.kapilar for delete to authenticated using ((select public.rolum()) = 'yonetici');

drop policy if exists oku on public.isaretler;
create policy oku on public.isaretler for select to authenticated using ((select public.rolum()) in ('izleyici','saha','yonetici'));

drop policy if exists oku on public.yorumlar;
create policy oku on public.yorumlar for select to authenticated using ((select public.rolum()) in ('izleyici','saha','yonetici'));

revoke execute on function public.rolum(), public.yeni_kullanici(),
  public.isaretle(uuid,uuid,text,text,date,text,text,timestamptz),
  public.yorum_yaz(uuid,uuid,text,timestamptz), public.yorum_kapat(uuid),
  public.kapi_ekle(text,jsonb), public.pdf_sil(uuid) from public, anon, authenticated;
grant execute on function public.rolum(),
  public.isaretle(uuid,uuid,text,text,date,text,text,timestamptz),
  public.yorum_yaz(uuid,uuid,text,timestamptz), public.yorum_kapat(uuid),
  public.kapi_ekle(text,jsonb), public.pdf_sil(uuid) to authenticated;

-- PDF dosyaları: herkese kapalı, yalnızca onaylı kullanıcılar okur.
insert into storage.buckets (id, name, public) values ('pdfler', 'pdfler', false)
on conflict (id) do update set public = false;
drop policy if exists kpk_oku on storage.objects;
create policy kpk_oku on storage.objects for select to authenticated
  using (bucket_id = 'pdfler' and (select public.rolum()) in ('izleyici','saha','yonetici'));
drop policy if exists kpk_yukle on storage.objects;
create policy kpk_yukle on storage.objects for insert to authenticated
  with check (bucket_id = 'pdfler' and (select public.rolum()) = 'yonetici');
drop policy if exists kpk_sil on storage.objects;
create policy kpk_sil on storage.objects for delete to authenticated
  using (bucket_id = 'pdfler' and (select public.rolum()) = 'yonetici');

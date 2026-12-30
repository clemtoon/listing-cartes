-- Comptes des bêta-testeurs et photos, dans le projet Supabase « whatstock » (déjà appliqué, ne sert qu'à recréer ailleurs).
-- Les comptes se gèrent dans admin.html. Rendre un compte administrateur se fait seulement ici :
--   update auth.users set raw_app_meta_data = raw_app_meta_data || '{"admin": true}' where email = 'jean@testeur.invalid';
-- Un accès coupé l'est vraiment au bout d'1 h (durée du jeton). Pas de banned_until = 'infinity' : il fait planter Supabase.

create function private.mot_de_passe() returns text language sql set search_path = '' as
  $$ select regexp_replace(encode(extensions.gen_random_bytes(6), 'hex'), '(.{4})(.{4})(.{4})', '\1-\2-\3') $$;
revoke all on function private.mot_de_passe from public;

-- Mots de passe générés, gardés en clair pour que l'administrateur puisse les relire (choix assumé : ils n'ouvrent que la bêta).
-- Le schéma private n'est pas exposé par l'API : seul admin_tableau les lit
create table private.mots_de_passe (qui uuid primary key references auth.users on delete cascade, mdp text not null);
alter table private.mots_de_passe enable row level security;
revoke all on private.mots_de_passe from public, anon, authenticated;

-- Seul un compte marqué « testeur » ici peut envoyer des photos : s'inscrire soi-même ne donne aucun droit.
-- marche : 'us' pour l'app américaine (/us), sinon la française
create function private.creer_testeur(identifiant text, livraison text default null, marche text default null) returns text
language plpgsql set search_path = '' as $$
declare
  _id uuid := gen_random_uuid();
  _mail text := lower(identifiant) || '@testeur.invalid';
  _mdp text := private.mot_de_passe();
begin
  if lower(identifiant) !~ '^[a-z0-9_-]{2,30}$' then raise exception 'identifiant : 2 à 30 lettres sans accent, chiffres, - ou _'; end if;
  if marche <> 'us' then raise exception 'marché inconnu'; end if;
  if exists (select from auth.users where email = _mail) then raise exception 'identifiant déjà pris'; end if;
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      confirmation_token, recovery_token, email_change_token_new, email_change, created_at, updated_at)
    values ('00000000-0000-0000-0000-000000000000', _id, 'authenticated', 'authenticated', _mail, extensions.crypt(_mdp, extensions.gen_salt('bf', 10)), now(),
      jsonb_strip_nulls(jsonb_build_object('provider', 'email', 'providers', array['email'], 'testeur', true, 'livraison', livraison, 'marche', marche)), '{}',
      '', '', '', '', now(), now());
  insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
    values (_id::text, _id, jsonb_build_object('sub', _id, 'email', _mail, 'email_verified', true), 'email', now(), now());
  insert into private.mots_de_passe values (_id, _mdp);
  return _mdp;
end $$;
revoke all on function private.creer_testeur from public;

-- Photos lisibles par lien (Whatnot doit les télécharger), mais ni listables ni modifiables
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('photos', 'photos', true, 3145728, '{image/jpeg}');
create policy "testeurs : envoi dans leur dossier" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select auth.jwt()) -> 'app_metadata' -> 'testeur' = 'true'::jsonb);

-- Utilisation de l'app : écrite par les testeurs, lue seulement par admin_tableau
create table public.evenements (
  id bigint generated always as identity primary key,
  qui uuid not null default auth.uid() references auth.users on delete cascade,
  quand timestamptz not null default now(),
  quoi text not null check (quoi in ('ouverture', 'carte', 'export', 'erreur')),
  detail text check (char_length(detail) <= 300)
);
create index on public.evenements (qui, quand);
alter table public.evenements enable row level security;
revoke all on public.evenements from anon, authenticated;
grant insert (quoi, detail) on public.evenements to authenticated;
create policy "testeurs : leurs évènements" on public.evenements for insert to authenticated
  with check (qui = (select auth.uid()) and (select auth.jwt()) -> 'app_metadata' -> 'testeur' = 'true'::jsonb);

-- Retours : chacun voit les siens, l'administrateur les voit tous et les marque traités
create table public.retours (
  id bigint generated always as identity primary key,
  qui uuid not null default auth.uid() references auth.users on delete cascade,
  quand timestamptz not null default now(),
  genre text not null check (genre in ('probleme', 'idee')),
  texte text not null check (char_length(btrim(texte)) between 1 and 2000),
  contexte text check (char_length(contexte) <= 300),
  traite boolean not null default false
);
create index on public.retours (qui);
alter table public.retours enable row level security;
revoke all on public.retours from anon, authenticated;
grant select, insert (genre, texte, contexte), update (traite) on public.retours to authenticated;
create policy "testeurs : écrire un retour" on public.retours for insert to authenticated
  with check (qui = (select auth.uid()) and (select auth.jwt()) -> 'app_metadata' -> 'testeur' = 'true'::jsonb);
create policy "lire ses retours, ou tous pour l'administrateur" on public.retours for select to authenticated
  using (qui = (select auth.uid()) or (select auth.jwt()) -> 'app_metadata' -> 'admin' = 'true'::jsonb);
create policy "administrateur : marquer traité" on public.retours for update to authenticated
  using ((select auth.jwt()) -> 'app_metadata' -> 'admin' = 'true'::jsonb);
-- 20 retours par testeur et par 24 h. Le verrou fait passer un par un ceux envoyés en même temps
create function private.limiter_retours() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('retours ' || new.qui, 0));
  if (select count(*) from public.retours where qui = new.qui and quand > now() - interval '1 day') >= 20 then
    raise exception using message = case when auth.jwt() -> 'app_metadata' ->> 'marche' = 'us' then 'limit of 20 per day reached' else 'limite de 20 par jour atteinte' end;
  end if;
  return new;
end $$;
revoke execute on function private.limiter_retours() from public;
create trigger limite before insert on public.retours for each row execute function private.limiter_retours();

-- Fonctions de admin.html. Le droit est relu dans la base à chaque appel, pas dans le jeton
create function private.exiger_admin() returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select from auth.users where id = auth.uid() and raw_app_meta_data -> 'admin' = 'true'::jsonb and coalesce(banned_until, now()) <= now()) then
    raise exception 'réservé à l’administrateur' using errcode = '42501';
  end if;
end $$;
revoke all on function private.exiger_admin from public;

create function public.admin_tableau() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare _jour date := (now() at time zone 'Europe/Paris')::date;
begin
  perform private.exiger_admin();
  return jsonb_build_object(
    'octets', (select coalesce(sum((metadata ->> 'size')::bigint), 0) from storage.objects where bucket_id = 'photos'),
    'erreurs', (select coalesce(jsonb_agg(e), '[]') from (select split_part(u.email, '@', 1) qui, v.quand, v.detail from public.evenements v join auth.users u on u.id = v.qui
      where v.quoi = 'erreur' and v.quand > now() - interval '14 days' order by v.quand desc limit 20) e),
    -- Cartes absentes du catalogue, saisies à la main (« [main] », voir template.html)
    'manquantes', (select coalesce(jsonb_agg(m), '[]') from (select regexp_replace(v.detail, ' \[main\].*$', '') titre, count(*) fois from public.evenements v
      where v.quoi = 'carte' and v.detail ~ ' \[main\]' and v.quand > now() - interval '90 days' group by 1 order by 2 desc, max(v.quand) desc limit 30) m),
    'testeurs', (select coalesce(jsonb_agg(t order by t.vu desc nulls last, t.nom), '[]') from (
      select u.id, split_part(u.email, '@', 1) nom, u.raw_app_meta_data ->> 'livraison' livraison, u.raw_app_meta_data ->> 'marche' marche, u.raw_app_meta_data -> 'admin' = 'true'::jsonb admin, u.raw_app_meta_data -> 'premium' = 'true'::jsonb premium,
        count(*) filter (where v.quoi = 'carte' and v.detail ~ '\[[0-3]\]$') photos, count(*) filter (where v.quoi = 'carte' and v.detail ~ '\[[1-3]\]$') reconnues,
        coalesce(u.banned_until, now()) > now() coupe, (select m.mdp from private.mots_de_passe m where m.qui = u.id) mdp, max(v.quand) vu,
        count(*) filter (where v.quoi = 'carte') cartes, count(*) filter (where v.quoi = 'export') exports,
        count(*) filter (where v.quoi = 'export' and v.quand > now() - interval '7 days') exports7,
        (select jsonb_agg((select count(*) from public.evenements c where c.qui = u.id and c.quoi = 'carte' and (c.quand at time zone 'Europe/Paris')::date = _jour - d) order by d desc)
          from generate_series(0, 13) d) jours
      from auth.users u left join public.evenements v on v.qui = u.id
      where u.raw_app_meta_data -> 'testeur' = 'true'::jsonb group by u.id) t));
end $$;

create function public.admin_creer(identifiant text, livraison text default null, marche text default null) returns text language plpgsql security definer set search_path = '' as $$
begin
  perform private.exiger_admin();
  return private.creer_testeur(identifiant, nullif(btrim(livraison), ''), nullif(marche, ''));
end $$;

create function public.admin_acces(testeur uuid, ouvert boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.exiger_admin();
  update auth.users set banned_until = case when ouvert then null else '2100-01-01'::timestamptz end
    where id = testeur and raw_app_meta_data -> 'testeur' = 'true'::jsonb and raw_app_meta_data -> 'admin' is null;
  if not found then raise exception 'testeur introuvable'; end if;
  if not ouvert then delete from auth.sessions where user_id = testeur; end if;
end $$;

-- Premium : accès à /beta, la reconnaissance par photo
create function public.admin_premium(testeur uuid, oui boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.exiger_admin();
  update auth.users set raw_app_meta_data = case when oui then raw_app_meta_data || '{"premium": true}' else raw_app_meta_data - 'premium' end
    where id = testeur and raw_app_meta_data -> 'testeur' = 'true'::jsonb;
  if not found then raise exception 'testeur introuvable'; end if;
end $$;
create function public.admin_mdp(testeur uuid) returns text language plpgsql security definer set search_path = '' as $$
declare _mdp text := private.mot_de_passe();
begin
  perform private.exiger_admin();
  update auth.users set encrypted_password = extensions.crypt(_mdp, extensions.gen_salt('bf', 10)) where id = testeur and raw_app_meta_data -> 'testeur' = 'true'::jsonb;
  if not found then raise exception 'testeur introuvable'; end if;
  insert into private.mots_de_passe values (testeur, _mdp) on conflict (qui) do update set mdp = _mdp;
  delete from auth.sessions where user_id = testeur;
  return _mdp;
end $$;

-- Efface le compte, ses listes, son suivi et ses retours. Ses photos restent : ses annonces Whatnot peuvent encore s'en servir
create function public.admin_supprimer(testeur uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.exiger_admin();
  delete from auth.users where id = testeur and raw_app_meta_data -> 'testeur' = 'true'::jsonb and raw_app_meta_data -> 'admin' is null;
  if not found then raise exception 'testeur introuvable'; end if;
end $$;

revoke all on function public.admin_tableau, public.admin_premium, public.admin_creer, public.admin_acces, public.admin_mdp, public.admin_supprimer from public, anon;
grant execute on function public.admin_tableau, public.admin_premium, public.admin_creer, public.admin_acces, public.admin_mdp, public.admin_supprimer to authenticated;

-- Listes de cartes : un seul lot en cours par compte (exporte vide), puis les lots exportés. « version » évite que deux téléphones s'écrasent (lots.js)
create table public.lots (
  id uuid primary key,
  qui uuid not null default auth.uid() references auth.users on delete cascade,
  nom text not null default '' check (char_length(nom) <= 80),
  cartes jsonb not null check (jsonb_typeof(cartes) = 'array' and octet_length(cartes::text) < 5000000),
  nb int generated always as (jsonb_array_length(cartes)) stored,
  exporte timestamptz,
  version int not null
);
create unique index lots_un_seul_en_cours on public.lots (qui) where exporte is null;
create index lots_exportes on public.lots (qui, exporte desc);
alter table public.lots enable row level security;
revoke all on public.lots from anon, authenticated;
grant select, insert (id, nom, cartes, exporte, version), update (nom, cartes, exporte, version) on public.lots to authenticated;
create policy "testeurs : lire ses lots" on public.lots for select to authenticated using (qui = (select auth.uid()));
create policy "testeurs : créer ses lots" on public.lots for insert to authenticated
  with check (qui = (select auth.uid()) and (select auth.jwt()) -> 'app_metadata' -> 'testeur' = 'true'::jsonb);
create policy "testeurs : modifier ses lots" on public.lots for update to authenticated
  using (qui = (select auth.uid()) and (select auth.jwt()) -> 'app_metadata' -> 'testeur' = 'true'::jsonb) with check (qui = (select auth.uid()));

-- Sauvegarde de chaque nuit : comptes, listes et retours, 14 jours. Répare une erreur ou un bug, pas la perte du projet entier (même base).
-- Sans les mots de passe lisibles : la copie part dans l'historique d'un dépôt GitHub, et la version chiffrée suffit pour rendre un compte
-- shortcut: chaque copie est complète, à alléger si les listes dépassent quelques dizaines de Mo (base gratuite : 500 Mo)
create table private.sauvegardes (quand timestamptz primary key default now(), donnees jsonb not null);
alter table private.sauvegardes enable row level security;
revoke all on private.sauvegardes from public, anon, authenticated;

create function private.sauvegarder() returns void language sql set search_path = '' as $$
  insert into private.sauvegardes (donnees) select jsonb_build_object(
    'comptes', (select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'email', u.email, 'encrypted_password', u.encrypted_password, 'raw_app_meta_data', u.raw_app_meta_data, 'created_at', u.created_at)), '[]')
      from auth.users u where u.raw_app_meta_data -> 'testeur' = 'true'::jsonb),
    'lots', (select coalesce(jsonb_agg(l), '[]') from public.lots l),
    'retours', (select coalesce(jsonb_agg(r), '[]') from public.retours r));
  delete from private.sauvegardes where quand < now() - interval '14 days';
$$;
revoke all on function private.sauvegarder from public;
select cron.schedule('easylist-sauvegarde', '15 3 * * *', 'select private.sauvegarder()');

-- L'horloge des robots GitHub, qui saute ses propres lancements programmés ou les fait avec des heures de retard. Sans le secret, ne fait rien.
-- Secret « github_robots » (Supabase, Vault) : clé GitHub limitée à listing-cartes et easylist-sauvegardes, permission Actions seulement
create extension if not exists pg_net with schema extensions;
create function private.lancer_robot(depot text, robot text) returns bigint language sql set search_path = '' as $$
  select net.http_post(
    url := format('https://api.github.com/repos/clemtoon/%s/actions/workflows/%s.yml/dispatches', depot, robot),
    body := '{"ref": "main"}'::jsonb,
    headers := jsonb_build_object('authorization', 'Bearer ' || btrim(decrypted_secret, E' \n\r\t'), 'accept', 'application/vnd.github+json', 'content-type', 'application/json', 'user-agent', 'EasyList'),
    timeout_milliseconds := 10000)
  from vault.decrypted_secrets where name = 'github_robots';
$$;
revoke all on function private.lancer_robot from public;
select cron.schedule('easylist-catalogue', '37 2 * * *', $$select private.lancer_robot('listing-cartes', 'catalogue')$$);
select cron.schedule('easylist-copie', '52 3 * * *', $$select private.lancer_robot('easylist-sauvegardes', 'copie')$$);
select cron.schedule('easylist-alertes', '11,41 * * * *', $$select private.lancer_robot('listing-cartes', 'alertes')$$);

-- Rend à un vendeur ses listes telles qu'elles étaient : select private.restaurer('jean', '2026-12-28');
-- Elles arrivent dans ses « Lots exportés », d'où il peut les reprendre. Rien de ce qu'il a aujourd'hui n'est touché.
create function private.restaurer(identifiant text, jour date) returns int language plpgsql set search_path = '' as $$
declare _n int;
begin
  insert into public.lots (id, qui, nom, cartes, exporte, version)
    select gen_random_uuid(), u.id, left('Retrouvé : ' || coalesce(nullif(l ->> 'nom', ''), 'ma liste'), 80), l -> 'cartes', now(), 1
    from auth.users u, (select donnees from private.sauvegardes where (quand at time zone 'Europe/Paris')::date = jour order by quand desc limit 1) s, jsonb_array_elements(s.donnees -> 'lots') l
    where u.email = lower(identifiant) || '@testeur.invalid' and l ->> 'qui' = u.id::text and jsonb_array_length(l -> 'cartes') > 0;
  get diagnostics _n = row_count;
  return _n;
end $$;
revoke all on function private.restaurer from public;

-- La dernière sauvegarde, pour la copie de chaque nuit dans le dépôt privé easylist-sauvegardes. La clé (64 caractères au hasard) n'est que là-bas, dans le secret SAUVEGARDE_CLE.
-- La changer : refaire la fonction avec l'empreinte sha256 de la nouvelle
create function public.sauvegarde(cle text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if encode(sha256(convert_to(coalesce(cle, ''), 'utf8')), 'hex') <> '1d7c2b79b7ccc0170d3a10543f8d2225f752ad29b66388c863b65b57139e863e' then
    raise exception 'clé refusée' using errcode = '42501';
  end if;
  return (select jsonb_build_object('quand', quand, 'donnees', donnees) from private.sauvegardes order by quand desc limit 1);
end $$;
revoke all on function public.sauvegarde from public, authenticated;
grant execute on function public.sauvegarde to anon;

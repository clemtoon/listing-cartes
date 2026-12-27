-- Comptes des bêta-testeurs et photos, dans le projet Supabase « whatstock » (déjà appliqué, ne sert qu'à recréer ailleurs).
-- Créer un compte :   select private.creer_testeur('jean');  -- renvoie le mot de passe, affiché une seule fois
--   avec logo PKG et profil de livraison à lui : select private.creer_testeur('jean', true, 'Mon profil Whatnot');
-- Couper un accès :   update auth.users set banned_until = '2100-01-01' where email = 'jean@testeur.invalid';  -- effet en 1 h maximum ; pas 'infinity', qui fait planter Supabase
-- Le rendre :         update auth.users set banned_until = null where email = 'jean@testeur.invalid';

-- Seul un compte marqué « testeur » ici peut envoyer des photos : s'inscrire soi-même ne donne aucun droit.
create function private.creer_testeur(identifiant text, logo boolean default false, livraison text default null) returns text
language plpgsql set search_path = '' as $$
declare
  _id uuid := gen_random_uuid();
  _mail text := lower(identifiant) || '@testeur.invalid';
  _mdp text := regexp_replace(encode(extensions.gen_random_bytes(6), 'hex'), '(.{4})(.{4})(.{4})', '\1-\2-\3');
begin
  if lower(identifiant) !~ '^[a-z0-9_-]{2,30}$' then raise exception 'identifiant : 2 à 30 lettres sans accent, chiffres, - ou _'; end if;
  if exists (select from auth.users where email = _mail) then raise exception 'identifiant déjà pris'; end if;
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      confirmation_token, recovery_token, email_change_token_new, email_change, created_at, updated_at)
    values ('00000000-0000-0000-0000-000000000000', _id, 'authenticated', 'authenticated', _mail, extensions.crypt(_mdp, extensions.gen_salt('bf', 10)), now(),
      jsonb_strip_nulls(jsonb_build_object('provider', 'email', 'providers', array['email'], 'testeur', true, 'logo', logo, 'livraison', livraison)), '{}',
      '', '', '', '', now(), now());
  insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
    values (_id::text, _id, jsonb_build_object('sub', _id, 'email', _mail, 'email_verified', true), 'email', now(), now());
  return _mdp;
end $$;
revoke all on function private.creer_testeur from public;

-- Photos lisibles par lien (Whatnot doit les télécharger), mais ni listables ni modifiables
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('photos', 'photos', true, 3145728, '{image/jpeg}');
create policy "testeurs : envoi dans leur dossier" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select auth.jwt()) -> 'app_metadata' -> 'testeur' = 'true'::jsonb);

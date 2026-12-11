-- À exécuter UNE fois dans Supabase (SQL Editor) pour créer VOTRE compte administrateur.
-- Le résultat est un code à ajouter à la fin de l'adresse de l'appli.
with jeton as (
  select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') as valeur
), ajout as (
  insert into public.invitations (jeton_hash, role)
  select encode(sha256(convert_to(valeur, 'UTF8')), 'hex'), 'admin' from jeton
)
select '#invitation=' || valeur as a_coller_apres_l_adresse from jeton;

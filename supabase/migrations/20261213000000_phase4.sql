-- Phase 4 : partage de projets, historique des modifications, niveau Découverte/Pro,
-- changement de mot de passe obligatoire après réinitialisation.

alter table public.profils
  add column niveau text not null default 'decouverte' check (niveau in ('decouverte', 'pro')),
  add column doit_changer_mdp boolean not null default false;

create table public.partages (
  projet uuid not null references public.projets (id) on delete cascade,
  membre uuid not null references public.profils (id) on delete cascade,
  droit text not null check (droit in ('lecture', 'ecriture')),
  cree_par uuid not null default auth.uid() references auth.users (id) on delete cascade,
  cree_le timestamptz not null default now(),
  primary key (projet, membre)
);
create index partages_membre on public.partages (membre);

create table public.historique (
  id bigint generated always as identity primary key,
  projet uuid not null references public.projets (id) on delete cascade,
  auteur uuid references auth.users (id) on delete set null,
  le timestamptz not null default now(),
  revision integer not null,
  action text not null check (action in ('creation', 'modification', 'suppression'))
);
create index historique_projet on public.historique (projet, id desc);

-- Fonctions de lecture des droits. « security definer » : elles lisent les tables sans repasser par leurs
-- propres règles, ce qui évite qu'une règle de « projets » et une règle de « partages » se renvoient la balle.
create function public.est_proprietaire(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.est_actif() and exists (select 1 from public.projets where id = p and proprietaire = auth.uid())
$$;

create function public.peut_voir(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.est_actif() and exists (
    select 1 from public.projets j
    where j.id = p and (
      j.proprietaire = auth.uid()
      or exists (select 1 from public.partages s where s.projet = j.id and s.membre = auth.uid())
    )
  )
$$;

create function public.peut_modifier(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.est_actif() and exists (
    select 1 from public.projets j
    where j.id = p and (
      j.proprietaire = auth.uid()
      or exists (select 1 from public.partages s where s.projet = j.id and s.membre = auth.uid() and s.droit = 'ecriture')
    )
  )
$$;

create function public.est_membre_actif(m uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profils where id = m and actif)
$$;

-- Liste des membres (adresse e-mail seulement), pour choisir avec qui partager et lire les historiques.
create function public.annuaire() returns table (id uuid, email text, actif boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, p.email, p.actif from public.profils p where public.est_actif() order by p.email
$$;

create function public.choisir_niveau(n text) returns void
language sql volatile security definer set search_path = '' as $$
  update public.profils set niveau = n where id = auth.uid() and n in ('decouverte', 'pro')
$$;

create function public.mot_de_passe_change() returns void
language sql volatile security definer set search_path = '' as $$
  update public.profils set doit_changer_mdp = false where id = auth.uid()
$$;

revoke all on function public.annuaire(), public.choisir_niveau(text), public.mot_de_passe_change() from public, anon;
grant execute on function public.annuaire(), public.choisir_niveau(text), public.mot_de_passe_change() to authenticated;

-- Garde-fous sur les projets : ni changement de propriétaire, ni saut de version,
-- et seul le propriétaire peut supprimer.
create function public.garde_projet() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.id <> old.id or new.proprietaire <> old.proprietaire then
    raise exception 'Identifiant et propriétaire non modifiables';
  end if;
  if new.revision <> old.revision + 1 then
    raise exception 'Numéro de version incorrect';
  end if;
  if new.supprime <> old.supprime and old.proprietaire is distinct from auth.uid() then
    raise exception 'Seul le propriétaire peut supprimer un projet';
  end if;
  return new;
end $$;

create trigger projets_garde before update on public.projets
  for each row execute function public.garde_projet();

-- Historique : qui a fait quoi, quand. Les modifications d'un même membre à moins de 10 minutes d'intervalle
-- sont regroupées en une seule ligne.
create function public.journaliser_projet() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  fait text;
  dernier public.historique%rowtype;
begin
  if tg_op = 'INSERT' then
    fait := 'creation';
  elsif new.supprime and not old.supprime then
    fait := 'suppression';
  else
    fait := 'modification';
  end if;
  if fait = 'modification' then
    select * into dernier from public.historique where projet = new.id order by id desc limit 1;
    if found and dernier.action = 'modification'
       and dernier.auteur is not distinct from auth.uid()
       and dernier.le > now() - interval '10 minutes' then
      update public.historique set le = now(), revision = new.revision where id = dernier.id;
      return null;
    end if;
  end if;
  insert into public.historique (projet, auteur, action, revision) values (new.id, auth.uid(), fait, new.revision);
  return null;
end $$;

create trigger projets_journal after insert or update on public.projets
  for each row execute function public.journaliser_projet();

alter table public.partages enable row level security;
alter table public.historique enable row level security;

revoke all on public.partages, public.historique from anon, authenticated;
grant select, insert, delete on public.partages to authenticated;
grant update (droit) on public.partages to authenticated;
grant select on public.historique to authenticated;
grant all on public.partages, public.historique to service_role;

-- Les projets : le propriétaire, et les membres avec qui il a partagé.
drop policy "voir ses projets" on public.projets;
drop policy "modifier ses projets" on public.projets;
create policy "voir ses projets et ceux partagés" on public.projets
  for select to authenticated using (public.peut_voir(id));
create policy "modifier ses projets et ceux partagés en modification" on public.projets
  for update to authenticated
  using (public.peut_modifier(id))
  with check (public.peut_modifier(id));

create policy "voir ses partages" on public.partages
  for select to authenticated using (public.est_actif() and (membre = auth.uid() or public.est_proprietaire(projet)));
create policy "le propriétaire partage" on public.partages
  for insert to authenticated with check (
    public.est_proprietaire(projet) and cree_par = auth.uid() and membre <> auth.uid() and public.est_membre_actif(membre)
  );
create policy "le propriétaire change le droit" on public.partages
  for update to authenticated using (public.est_proprietaire(projet)) with check (public.est_proprietaire(projet));
create policy "le propriétaire retire, le membre quitte" on public.partages
  for delete to authenticated using (public.est_actif() and (membre = auth.uid() or public.est_proprietaire(projet)));

create policy "voir l'historique des projets visibles" on public.historique
  for select to authenticated using (public.peut_voir(projet));

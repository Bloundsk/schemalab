-- Phase 1 : projets (schémas), privés à leur propriétaire. Le partage viendra en phase 4.

create table public.projets (
  id uuid primary key,
  proprietaire uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nom text not null check (char_length(nom) between 1 and 220),
  machine text not null default '' check (char_length(machine) <= 200),
  doc jsonb not null check (jsonb_typeof(doc) = 'object' and octet_length(doc::text) <= 2000000),
  modifie_le timestamptz not null default now(),
  revision integer not null default 1 check (revision >= 1),
  -- Suppression « douce » : les autres appareils doivent l'apprendre.
  supprime boolean not null default false,
  conflit_avec uuid
);

create index projets_proprietaire on public.projets (proprietaire);

alter table public.projets enable row level security;

revoke all on public.projets from anon, authenticated;
grant select, insert, update on public.projets to authenticated;
grant all on public.projets to service_role;

create policy "voir ses projets" on public.projets
  for select to authenticated using (proprietaire = auth.uid() and public.est_actif());
create policy "ajouter ses projets" on public.projets
  for insert to authenticated with check (proprietaire = auth.uid() and public.est_actif());
create policy "modifier ses projets" on public.projets
  for update to authenticated
  using (proprietaire = auth.uid() and public.est_actif())
  with check (proprietaire = auth.uid() and public.est_actif());

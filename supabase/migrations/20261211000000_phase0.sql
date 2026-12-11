-- Phase 0 : membres, invitations, notes de test de synchronisation.

create table public.profils (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  role text not null default 'membre' check (role in ('admin', 'membre')),
  actif boolean not null default true,
  cree_le timestamptz not null default now()
);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  -- Seule l'empreinte SHA-256 du jeton est stockée.
  jeton_hash text not null unique check (jeton_hash ~ '^[0-9a-f]{64}$'),
  role text not null default 'membre' check (role in ('admin', 'membre')),
  expire_le timestamptz not null default now() + interval '7 days',
  utilise_le timestamptz,
  cree_par uuid default auth.uid() references public.profils (id) on delete set null,
  cree_le timestamptz not null default now()
);

create table public.notes (
  id uuid primary key,
  proprietaire uuid not null default auth.uid() references auth.users (id) on delete cascade,
  texte text not null check (char_length(texte) between 1 and 2000),
  cree_le timestamptz not null default now()
);

create function public.est_actif() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profils where id = auth.uid() and actif)
$$;

create function public.est_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profils where id = auth.uid() and actif and role = 'admin')
$$;

alter table public.profils enable row level security;
alter table public.invitations enable row level security;
alter table public.notes enable row level security;

revoke all on public.profils, public.invitations, public.notes from anon, authenticated;
grant select on public.profils to authenticated;
grant select, insert, delete on public.invitations to authenticated;
grant select, insert on public.notes to authenticated;
grant all on public.profils, public.invitations, public.notes to service_role;

create policy "voir son profil, ou tous si admin" on public.profils
  for select to authenticated using (id = auth.uid() or public.est_admin());

create policy "admin voit les invitations" on public.invitations
  for select to authenticated using (public.est_admin());
create policy "admin crée une invitation de 7 jours maximum" on public.invitations
  for insert to authenticated with check (
    public.est_admin()
    and cree_par = auth.uid()
    and utilise_le is null
    and expire_le <= now() + interval '7 days'
  );
create policy "admin supprime une invitation" on public.invitations
  for delete to authenticated using (public.est_admin());

create policy "voir ses notes" on public.notes
  for select to authenticated using (proprietaire = auth.uid() and public.est_actif());
create policy "ajouter ses notes" on public.notes
  for insert to authenticated with check (proprietaire = auth.uid() and public.est_actif());

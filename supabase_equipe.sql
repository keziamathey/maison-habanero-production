-- Maison Habanero Production : données partagées par l'équipe
-- 1) Liste des membres de l'équipe (ajoute une ligne par personne)
create table if not exists public.team_members (email text primary key);
alter table public.team_members enable row level security;
insert into public.team_members (email) values
  ('ton-email@exemple.com')   -- remplace par ton e-mail, ajoute d'autres lignes pour l'équipe
on conflict do nothing;

-- 2) Données de l'appli, une seule fiche partagée
create table if not exists public.team_state (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by text
);
alter table public.team_state enable row level security;
create or replace function public.is_team_member() returns boolean
  language sql stable security definer set search_path = public as
  $$ select exists (select 1 from public.team_members where email = lower(auth.jwt() ->> 'email')) $$;
create policy "equipe lit" on public.team_state for select using (public.is_team_member());
create policy "equipe cree" on public.team_state for insert with check (public.is_team_member());
create policy "equipe modifie" on public.team_state for update using (public.is_team_member()) with check (public.is_team_member());

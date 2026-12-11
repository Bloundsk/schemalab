// Vérifie les règles de sécurité de la base dans un vrai Postgres local (PGlite).
import { PGlite } from '@electric-sql/pglite'
import { readdirSync, readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { hacher } from '../supabase/functions/accepter-invitation/logique.ts'

const ADMIN = '00000000-0000-0000-0000-00000000000a'
const PAUL = '00000000-0000-0000-0000-00000000000b'
const LEA = '00000000-0000-0000-0000-00000000000c'
const INACTIF = '00000000-0000-0000-0000-00000000000d'
const INCONNU = '00000000-0000-0000-0000-00000000000e'

const db = new PGlite()

/** Exécute une requête comme le ferait le navigateur d'une personne donnée. */
async function enTantQue(id: string | null, sql: string) {
  await db.exec(`set role ${id ? 'authenticated' : 'anon'}; set request.jwt.claim.sub = '${id ?? ''}';`)
  try {
    return (await db.query<Record<string, unknown>>(sql)).rows
  } finally {
    await db.exec('reset role')
  }
}

beforeAll(async () => {
  // Imitation minimale de ce que Supabase fournit.
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated, service_role;
  `)
  for (const fichier of readdirSync('supabase/migrations').sort()) {
    await db.exec(readFileSync(`supabase/migrations/${fichier}`, 'utf8'))
  }
  await db.exec(`
    insert into auth.users values ('${ADMIN}'), ('${PAUL}'), ('${LEA}'), ('${INACTIF}'), ('${INCONNU}');
    insert into public.profils (id, email, role, actif) values
      ('${ADMIN}', 'admin@x.fr', 'admin', true), ('${PAUL}', 'paul@x.fr', 'membre', true),
      ('${LEA}', 'lea@x.fr', 'membre', true), ('${INACTIF}', 'ancien@x.fr', 'membre', false);
    insert into public.notes (id, proprietaire, texte) values (gen_random_uuid(), '${PAUL}', 'secret de Paul');
  `)
}, 60_000)

const invitation = (hash: string, cree: string, duree = '1 day') =>
  `insert into public.invitations (jeton_hash, cree_par, expire_le) values ('${hash.repeat(64)}', '${cree}', now() + interval '${duree}')`

describe('sécurité de la base', () => {
  it('active la protection sur chaque table', async () => {
    const { rows } = await db.query(`select tablename from pg_tables where schemaname = 'public' and not rowsecurity`)
    expect(rows).toEqual([])
  })
  it('un visiteur sans compte ne lit rien', async () => {
    for (const table of ['profils', 'invitations', 'notes']) {
      await expect(enTantQue(null, `select * from public.${table}`)).rejects.toThrow(/permission denied/)
    }
  })
  it('chacun ne voit que ses notes, même l’admin', async () => {
    expect(await enTantQue(PAUL, 'select * from public.notes')).toHaveLength(1)
    expect(await enTantQue(LEA, 'select * from public.notes')).toHaveLength(0)
    expect(await enTantQue(ADMIN, 'select * from public.notes')).toHaveLength(0)
  })
  it('on ne peut pas écrire au nom d’un autre', async () => {
    await expect(
      enTantQue(LEA, `insert into public.notes (id, proprietaire, texte) values (gen_random_uuid(), '${PAUL}', 'x')`),
    ).rejects.toThrow(/row-level security/)
  })
  it('un compte désactivé ou sans profil ne peut rien ajouter', async () => {
    for (const id of [INACTIF, INCONNU]) {
      await expect(
        enTantQue(id, `insert into public.notes (id, texte) values (gen_random_uuid(), 'x')`),
      ).rejects.toThrow(/row-level security/)
    }
  })
  it('un membre ne voit que son profil et ne peut pas devenir admin', async () => {
    expect(await enTantQue(PAUL, 'select * from public.profils')).toHaveLength(1)
    await expect(enTantQue(PAUL, `update public.profils set role = 'admin'`)).rejects.toThrow(/permission denied/)
  })
  it('seul l’admin crée des invitations, pour 7 jours maximum', async () => {
    await expect(enTantQue(PAUL, invitation('1', PAUL))).rejects.toThrow(/row-level security/)
    await expect(enTantQue(ADMIN, invitation('2', ADMIN, '30 days'))).rejects.toThrow(/row-level security/)
    await enTantQue(ADMIN, invitation('3', ADMIN))
    expect(await enTantQue(PAUL, 'select * from public.invitations')).toHaveLength(0)
    expect(await enTantQue(ADMIN, 'select * from public.invitations')).toHaveLength(1)
  })
  it('le script de première invitation produit un code valide', async () => {
    const { rows } = await db.query<{ a_coller_apres_l_adresse: string }>(
      readFileSync('supabase/premiere-invitation.sql', 'utf8'),
    )
    const jeton = rows[0]!.a_coller_apres_l_adresse.replace('#invitation=', '')
    expect(jeton).toMatch(/^[0-9a-f]{64}$/)
    const trouvee = await db.query(`select role from public.invitations where jeton_hash = '${await hacher(jeton)}'`)
    expect(trouvee.rows).toEqual([{ role: 'admin' }])
  })
})

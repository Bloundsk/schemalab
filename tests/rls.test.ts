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

describe('sécurité des projets', () => {
  const projet = (id: string, proprietaire: string) =>
    `insert into public.projets (id, proprietaire, nom, doc) values ('${id}', '${proprietaire}', 'P', '{"version":1}')`
  const P1 = '10000000-0000-0000-0000-000000000001'
  const P2 = '10000000-0000-0000-0000-000000000002'

  beforeAll(async () => {
    await db.exec(projet(P1, PAUL))
  })

  it('un visiteur sans compte ne lit rien', async () => {
    await expect(enTantQue(null, 'select * from public.projets')).rejects.toThrow(/permission denied/)
  })
  it('un membre ne voit jamais le projet d’un autre, même l’admin', async () => {
    expect(await enTantQue(PAUL, 'select * from public.projets')).toHaveLength(1)
    expect(await enTantQue(LEA, 'select * from public.projets')).toHaveLength(0)
    expect(await enTantQue(ADMIN, 'select * from public.projets')).toHaveLength(0)
  })
  it('on ne peut pas créer un projet au nom d’un autre', async () => {
    await expect(enTantQue(LEA, projet(P2, PAUL))).rejects.toThrow(/row-level security/)
  })
  it('on ne peut pas modifier ni reprendre le projet d’un autre', async () => {
    expect(await enTantQue(LEA, `update public.projets set nom = 'piraté' where id = '${P1}' returning id`)).toHaveLength(0)
    await expect(enTantQue(LEA, `update public.projets set proprietaire = '${LEA}' where id = '${P1}'`)).resolves.toHaveLength(0)
    expect((await db.query<{ nom: string; proprietaire: string }>('select nom, proprietaire from public.projets')).rows[0]).toEqual({ nom: 'P', proprietaire: PAUL })
  })
  it('on ne peut pas donner son projet à un autre', async () => {
    await expect(enTantQue(PAUL, `update public.projets set proprietaire = '${LEA}' where id = '${P1}'`)).rejects.toThrow(/propriétaire non modifiables/)
  })
  it('modifier avec la bonne version marche, avec une ancienne ne change rien', async () => {
    const bon = await enTantQue(PAUL, `update public.projets set nom = 'V2', revision = 2 where id = '${P1}' and revision = 1 returning id`)
    expect(bon).toHaveLength(1)
    const ancien = await enTantQue(PAUL, `update public.projets set nom = 'V3', revision = 2 where id = '${P1}' and revision = 1 returning id`)
    expect(ancien).toHaveLength(0)
  })
  it('un compte désactivé ou sans profil ne peut rien faire', async () => {
    for (const id of [INACTIF, INCONNU]) {
      await expect(enTantQue(id, projet(P2, id))).rejects.toThrow(/row-level security/)
      expect(await enTantQue(id, 'select * from public.projets')).toHaveLength(0)
    }
  })
  it('un projet ne peut pas être supprimé pour de bon par le navigateur', async () => {
    await expect(enTantQue(PAUL, `delete from public.projets where id = '${P1}'`)).rejects.toThrow(/permission denied/)
  })
  it('refuse un schéma beaucoup trop gros', async () => {
    const gros = 'x'.repeat(2_100_000)
    await expect(enTantQue(PAUL, `insert into public.projets (id, nom, doc) values ('${P2}', 'G', '{"a":"${gros}"}')`)).rejects.toThrow(/check/)
  })
})

describe('partage des projets', () => {
  const S1 = '20000000-0000-0000-0000-000000000001'
  const S2 = '20000000-0000-0000-0000-000000000002'
  const ZOE = '00000000-0000-0000-0000-00000000000f'
  const partage = (projet: string, membre: string, droit: string, par: string) =>
    `insert into public.partages (projet, membre, droit, cree_par) values ('${projet}', '${membre}', '${droit}', '${par}')`

  beforeAll(async () => {
    await db.exec(`
      insert into auth.users values ('${ZOE}');
      insert into public.profils (id, email, role, actif) values ('${ZOE}', 'zoe@x.fr', 'membre', true);
      insert into public.projets (id, proprietaire, nom, doc) values ('${S1}', '${PAUL}', 'Partagé', '{"version":2}'), ('${S2}', '${PAUL}', 'Privé', '{"version":2}');
    `)
  })

  it('un projet reste privé tant qu’il n’est pas partagé', async () => {
    expect(await enTantQue(LEA, `select id from public.projets where id = '${S1}'`)).toHaveLength(0)
    expect(await enTantQue(LEA, `select * from public.historique where projet = '${S1}'`)).toHaveLength(0)
  })
  it('seul le propriétaire peut partager, avec un membre actif, pas avec soi-même', async () => {
    await expect(enTantQue(LEA, partage(S1, LEA, 'ecriture', LEA))).rejects.toThrow(/row-level security/)
    await expect(enTantQue(ADMIN, partage(S1, LEA, 'ecriture', ADMIN))).rejects.toThrow(/row-level security/)
    await expect(enTantQue(PAUL, partage(S1, PAUL, 'lecture', PAUL))).rejects.toThrow(/row-level security/)
    await expect(enTantQue(PAUL, partage(S1, INACTIF, 'lecture', PAUL))).rejects.toThrow(/row-level security/)
    await expect(enTantQue(PAUL, partage(S1, LEA, 'tout', PAUL))).rejects.toThrow(/check/)
    await expect(enTantQue(PAUL, partage(S1, LEA, 'lecture', LEA))).rejects.toThrow(/row-level security/)
    await enTantQue(PAUL, partage(S1, LEA, 'lecture', PAUL))
    await enTantQue(PAUL, partage(S1, ZOE, 'ecriture', PAUL))
  })
  it('en lecture : on voit le projet et son historique, on ne le modifie pas', async () => {
    expect(await enTantQue(LEA, `select id from public.projets where id = '${S1}'`)).toHaveLength(1)
    expect(await enTantQue(LEA, `select id from public.projets where id = '${S2}'`)).toHaveLength(0)
    expect((await enTantQue(LEA, `select * from public.historique where projet = '${S1}'`)).length).toBeGreaterThan(0)
    expect(await enTantQue(LEA, `update public.projets set nom = 'x', revision = 2 where id = '${S1}' returning id`)).toHaveLength(0)
  })
  it('en modification : on modifie, mais on ne supprime pas et on ne change pas de propriétaire', async () => {
    const ok = await enTantQue(ZOE, `update public.projets set nom = 'Par Zoé', revision = revision + 1 where id = '${S1}' returning id`)
    expect(ok).toHaveLength(1)
    await expect(enTantQue(ZOE, `update public.projets set supprime = true, revision = revision + 1 where id = '${S1}'`)).rejects.toThrow(/Seul le propriétaire/)
    await expect(enTantQue(ZOE, `update public.projets set proprietaire = '${ZOE}', revision = revision + 1 where id = '${S1}'`)).rejects.toThrow(/propriétaire non modifiables/)
    await expect(enTantQue(ZOE, `update public.projets set nom = 'saut', revision = revision + 5 where id = '${S1}'`)).rejects.toThrow(/Numéro de version/)
    expect(await enTantQue(ZOE, `select id from public.projets where id = '${S2}'`)).toHaveLength(0)
  })
  it('l’historique dit qui a modifié, et regroupe les modifications rapprochées', async () => {
    const lignes = await enTantQue(PAUL, `select auteur, action from public.historique where projet = '${S1}' order by id`)
    expect(lignes).toEqual([
      { auteur: PAUL, action: 'creation' },
      { auteur: ZOE, action: 'modification' },
    ])
    await enTantQue(ZOE, `update public.projets set nom = 'Encore', revision = revision + 1 where id = '${S1}'`)
    expect(await enTantQue(PAUL, `select id from public.historique where projet = '${S1}'`)).toHaveLength(2)
    await expect(enTantQue(PAUL, `insert into public.historique (projet, revision, action) values ('${S1}', 1, 'creation')`)).rejects.toThrow(/permission denied/)
    await expect(enTantQue(PAUL, `delete from public.historique`)).rejects.toThrow(/permission denied/)
  })
  it('chacun voit ses partages ; le propriétaire voit tous ceux de son projet', async () => {
    expect(await enTantQue(PAUL, 'select * from public.partages')).toHaveLength(2)
    expect(await enTantQue(LEA, 'select * from public.partages')).toHaveLength(1)
    expect(await enTantQue(ADMIN, 'select * from public.partages')).toHaveLength(0)
  })
  it('seul le propriétaire change le droit ; un membre peut quitter, pas retirer un autre', async () => {
    expect(await enTantQue(LEA, `update public.partages set droit = 'ecriture' where membre = '${LEA}' returning projet`)).toHaveLength(0)
    expect(await enTantQue(PAUL, `update public.partages set droit = 'ecriture' where membre = '${LEA}' returning projet`)).toHaveLength(1)
    await expect(enTantQue(PAUL, `update public.partages set membre = '${INACTIF}'`)).rejects.toThrow(/permission denied/)
    expect(await enTantQue(LEA, `delete from public.partages where membre = '${ZOE}' returning projet`)).toHaveLength(0)
    expect(await enTantQue(LEA, `delete from public.partages where membre = '${LEA}' returning projet`)).toHaveLength(1)
    expect(await enTantQue(LEA, `select id from public.projets where id = '${S1}'`)).toHaveLength(0)
  })
  it('retirer l’accès coupe tout, aussitôt', async () => {
    expect(await enTantQue(PAUL, `delete from public.partages where membre = '${ZOE}' returning projet`)).toHaveLength(1)
    expect(await enTantQue(ZOE, `select id from public.projets where id = '${S1}'`)).toHaveLength(0)
    expect(await enTantQue(ZOE, `update public.projets set nom = 'x', revision = revision + 1 where id = '${S1}' returning id`)).toHaveLength(0)
  })
  it('un compte désactivé perd l’accès aux projets partagés', async () => {
    await enTantQue(PAUL, partage(S1, ZOE, 'ecriture', PAUL))
    await db.exec(`update public.profils set actif = false where id = '${ZOE}'`)
    expect(await enTantQue(ZOE, `select id from public.projets where id = '${S1}'`)).toHaveLength(0)
    expect(await enTantQue(ZOE, 'select * from public.annuaire()')).toHaveLength(0)
    await db.exec(`update public.profils set actif = true where id = '${ZOE}'`)
  })
  it('l’annuaire donne les adresses aux membres actifs seulement, et pas aux visiteurs', async () => {
    expect((await enTantQue(LEA, 'select * from public.annuaire()')).length).toBeGreaterThanOrEqual(4)
    await expect(enTantQue(null, 'select * from public.annuaire()')).rejects.toThrow(/permission denied/)
  })
  it('chacun choisit son niveau, et seulement le sien', async () => {
    await enTantQue(LEA, `select public.choisir_niveau('pro')`)
    await enTantQue(LEA, `select public.choisir_niveau('nimporte')`)
    const { rows } = await db.query<{ id: string; niveau: string }>('select id, niveau from public.profils')
    expect(rows.find((r) => r.id === LEA)?.niveau).toBe('pro')
    expect(rows.filter((r) => r.niveau === 'pro')).toHaveLength(1)
    await expect(enTantQue(LEA, `update public.profils set niveau = 'pro'`)).rejects.toThrow(/permission denied/)
  })
  it('seul le serveur peut obliger à changer de mot de passe ; le membre lève l’obligation sur son compte', async () => {
    await db.exec(`update public.profils set doit_changer_mdp = true where id = '${LEA}'`)
    await enTantQue(LEA, 'select public.mot_de_passe_change()')
    const { rows } = await db.query<{ doit_changer_mdp: boolean }>(`select doit_changer_mdp from public.profils where id = '${LEA}'`)
    expect(rows[0]?.doit_changer_mdp).toBe(false)
    await expect(enTantQue(LEA, `update public.profils set doit_changer_mdp = true`)).rejects.toThrow(/permission denied/)
  })
})

import { lireSchemaDoc } from '../model/schemaDoc.ts'
import type { BaseLocale, Projet } from './db.ts'
import { SUFFIXE_CONFLIT } from './projets.ts'

export type ProjetDistant = Omit<Projet, 'enAttente' | 'recuLe' | 'doc'> & { doc: unknown }

export interface Distant {
  inventaire(): Promise<{ id: string; revision: number }[]>
  lire(ids: string[]): Promise<ProjetDistant[]>
  /** false si un projet avec cet identifiant existe déjà. */
  creer(projet: ProjetDistant): Promise<boolean>
  /** Remplace seulement si le serveur en est encore à `revisionAttendue` ; sinon false. */
  remplacer(projet: ProjetDistant, revisionAttendue: number): Promise<boolean>
}

/** Envoie ce qui attend, puis récupère ce qui vient des autres appareils. */
export async function synchroniser(base: BaseLocale, distant: Distant, proprietaire: string): Promise<{ illisibles: number }> {
  let illisibles = 0

  const enAttente = await base.projets.where('[proprietaire+enAttente]').equals([proprietaire, 1]).toArray()
  for (const projet of enAttente) {
    const revision = projet.revision + 1
    const envoi = pourServeur(projet, revision)
    const accepte = projet.revision === 0 ? await distant.creer(envoi) : await distant.remplacer(envoi, projet.revision)
    if (accepte) await marquerEnvoye(base, projet, revision)
    else if (!(await resoudreConflit(base, distant, projet.id))) illisibles++
  }

  const inventaire = await distant.inventaire()
  const locaux = new Map((await base.projets.where('proprietaire').equals(proprietaire).toArray()).map((p) => [p.id, p]))
  const aLire = inventaire.filter(({ id, revision }) => {
    const local = locaux.get(id)
    return !local || (!local.enAttente && revision > local.revision)
  })
  if (aLire.length > 0) {
    for (const recu of await distant.lire(aLire.map((p) => p.id))) {
      const projet = depuisServeur(recu)
      if (!projet) {
        illisibles++
        continue
      }
      await base.transaction('rw', base.projets, async () => {
        // Modifié ici pendant le téléchargement : on le traitera comme un conflit au prochain passage.
        if (!(await base.projets.get(projet.id))?.enAttente) await base.projets.put(projet)
      })
    }
  }
  return { illisibles }
}

function pourServeur({ enAttente: _, recuLe: __, ...projet }: Projet, revision: number): ProjetDistant {
  return { ...projet, revision }
}

/** null si la version reçue est illisible (appli pas à jour) : on ne touche alors à rien. */
function depuisServeur(recu: ProjetDistant): Projet | null {
  try {
    return { ...recu, doc: lireSchemaDoc(recu.doc), enAttente: 0, recuLe: new Date().toISOString() }
  } catch (erreur) {
    console.error(erreur)
    return null
  }
}

async function marquerEnvoye(base: BaseLocale, envoye: Projet, revision: number) {
  await base.transaction('rw', base.projets, async () => {
    const actuel = await base.projets.get(envoye.id)
    if (!actuel) return
    // Une modification faite pendant l'envoi reste à envoyer.
    await base.projets.update(envoye.id, { revision, enAttente: actuel.modifieLe === envoye.modifieLe ? 0 : 1 })
  })
}

/** Le serveur a une autre version que celle qu'on croyait : on ne perd rien. */
async function resoudreConflit(base: BaseLocale, distant: Distant, id: string): Promise<boolean> {
  const [recu] = await distant.lire([id])
  if (!recu) throw new Error(`Envoi refusé pour le projet ${id}`)
  const serveur = depuisServeur(recu)
  if (!serveur) return false
  await base.transaction('rw', base.projets, async () => {
    const local = await base.projets.get(id)
    if (!local) return
    // Même contenu (envoi réussi mais réponse perdue) : rien à faire.
    if (empreinte(local) === empreinte(serveur)) return void (await base.projets.put({ ...serveur, recuLe: local.recuLe }))
    // Une suppression ne l'emporte jamais sur une modification.
    if (!local.supprime) {
      await base.projets.add({
        ...local,
        id: crypto.randomUUID(),
        nom: local.nom + SUFFIXE_CONFLIT,
        revision: 0,
        enAttente: 1,
        conflitAvec: serveur.supprime ? null : id,
        recuLe: undefined,
      })
    }
    await base.projets.put(serveur)
  })
  return true
}

/** Texte identique pour deux contenus identiques, quel que soit l'ordre des champs. */
function empreinte({ nom, machine, doc, supprime }: Projet): string {
  return JSON.stringify([nom, machine, supprime, doc], (_, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v,
  )
}

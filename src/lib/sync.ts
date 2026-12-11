import { lireSchemaDoc } from '../model/schemaDoc.ts'
import type { BaseLocale, Droit, Projet } from './db.ts'
import { SUFFIXE_CONFLIT } from './projets.ts'

export type ProjetDistant = Omit<Projet, 'enAttente' | 'recuLe' | 'doc' | 'compte' | 'droit'> & { doc: unknown }

export interface Distant {
  /** Tout ce que le compte peut voir : ses projets et ceux partagés avec lui (avec son droit). */
  inventaire(): Promise<{ id: string; revision: number; droit?: Droit }[]>
  lire(ids: string[]): Promise<ProjetDistant[]>
  /** false si un projet avec cet identifiant existe déjà. */
  creer(projet: ProjetDistant): Promise<boolean>
  /** Remplace seulement si le serveur en est encore à `revisionAttendue` ; sinon false. */
  remplacer(projet: ProjetDistant, revisionAttendue: number): Promise<boolean>
}

/** Envoie ce qui attend, puis récupère ce qui vient des autres appareils et des autres membres. */
export async function synchroniser(base: BaseLocale, distant: Distant, compte: string): Promise<{ illisibles: number }> {
  let illisibles = 0

  const enAttente = await base.projets.where('[compte+enAttente]').equals([compte, 1]).toArray()
  for (const projet of enAttente) {
    // Un projet partagé en lecture seule ne part jamais : le serveur le refuserait de toute façon.
    if (projet.droit === 'lecture') {
      await base.projets.update(projet.id, { enAttente: 0 })
      continue
    }
    const revision = projet.revision + 1
    const envoi = pourServeur(projet, revision)
    const accepte = projet.revision === 0 ? await distant.creer(envoi) : await distant.remplacer(envoi, projet.revision)
    if (accepte) await marquerEnvoye(base, projet, revision)
    else if (!(await resoudreConflit(base, distant, projet.id, compte))) illisibles++
  }

  const inventaire = await distant.inventaire()
  const visibles = new Map(inventaire.map((p) => [p.id, p]))
  const locaux = new Map((await base.projets.where('compte').equals(compte).toArray()).map((p) => [p.id, p]))

  // L'accès à un projet partagé a été retiré : il disparaît de l'appareil (une copie reste si on l'avait modifié).
  for (const local of locaux.values()) {
    if (local.proprietaire !== compte && !visibles.has(local.id)) await retirerAcces(base, local, compte)
  }

  // Le droit a changé (lecture ↔ modification) sans que le contenu change.
  for (const { id, droit } of inventaire) {
    const local = locaux.get(id)
    if (local && local.droit !== droit) await base.projets.update(id, { droit })
  }

  const aLire = inventaire.filter(({ id, revision }) => {
    const local = locaux.get(id)
    return !local || (!local.enAttente && revision > local.revision)
  })
  if (aLire.length > 0) {
    for (const recu of await distant.lire(aLire.map((p) => p.id))) {
      const projet = depuisServeur(recu, compte, visibles.get(recu.id)?.droit)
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

function pourServeur({ enAttente: _, recuLe: __, compte: ___, droit: ____, ...projet }: Projet, revision: number): ProjetDistant {
  return { ...projet, revision }
}

/** null si la version reçue est illisible (appli pas à jour) : on ne touche alors à rien. */
function depuisServeur(recu: ProjetDistant, compte: string, droit?: Droit): Projet | null {
  try {
    return { ...recu, compte, droit, doc: lireSchemaDoc(recu.doc), enAttente: 0, recuLe: new Date().toISOString() }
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
async function resoudreConflit(base: BaseLocale, distant: Distant, id: string, compte: string): Promise<boolean> {
  const [recu] = await distant.lire([id])
  if (!recu) {
    const local = await base.projets.get(id)
    // Projet partagé dont l'accès vient d'être retiré.
    if (local && local.proprietaire !== compte) {
      await retirerAcces(base, local, compte)
      return true
    }
    throw new Error(`Envoi refusé pour le projet ${id}`)
  }
  const serveur = depuisServeur(recu, compte, (await base.projets.get(id))?.droit)
  if (!serveur) return false
  await base.transaction('rw', base.projets, async () => {
    const local = await base.projets.get(id)
    if (!local) return
    // Même contenu (envoi réussi mais réponse perdue) : rien à faire.
    if (empreinte(local) === empreinte(serveur)) return void (await base.projets.put({ ...serveur, recuLe: local.recuLe }))
    // Une suppression ne l'emporte jamais sur une modification.
    if (!local.supprime) {
      // La copie de ma version m'appartient : elle ne dépend pas des droits sur le projet partagé.
      await base.projets.add({
        ...local,
        id: crypto.randomUUID(),
        proprietaire: compte,
        droit: undefined,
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

/** L'accès a été retiré : si des modifications n'étaient pas parties, elles restent dans une copie personnelle. */
async function retirerAcces(base: BaseLocale, local: Projet, compte: string): Promise<void> {
  await base.transaction('rw', base.projets, async () => {
    if (local.enAttente && !local.supprime) {
      await base.projets.add({
        ...local,
        id: crypto.randomUUID(),
        proprietaire: compte,
        droit: undefined,
        nom: `${local.nom} (copie)`,
        revision: 0,
        enAttente: 1,
        conflitAvec: null,
        recuLe: undefined,
      })
    }
    await base.projets.delete(local.id)
  })
}

/** Texte identique pour deux contenus identiques, quel que soit l'ordre des champs. */
function empreinte({ nom, machine, doc, supprime }: Projet): string {
  return JSON.stringify([nom, machine, supprime, doc], (_, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v,
  )
}

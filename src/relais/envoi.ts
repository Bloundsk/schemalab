// Envoi du colis. L'appli ne contacte jamais une IA : elle remet les consignes et les images à la personne,
// qui les envoie elle-même à Claude (menu Partager sur Android, presse-papiers + téléchargement + claude.ai sur PC).
import type { ImageColis } from './images.ts'

export const ADRESSE_CLAUDE = 'https://claude.ai/new'

export type ResultatEnvoi =
  | { mode: 'partage'; copie: boolean }
  | { mode: 'annule' }
  | { mode: 'pc'; copie: boolean; telecharge: number }

/** Copie dans le presse-papiers. Renvoie false si le navigateur refuse (le texte reste alors à copier à la main). */
export async function copier(texte: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texte)
    return true
  } catch {
    return false
  }
}

/** Colle depuis le presse-papiers. Renvoie null si le navigateur refuse : la personne colle alors dans la zone de texte. */
export async function coller(): Promise<string | null> {
  try {
    return await navigator.clipboard.readText()
  } catch {
    return null
  }
}

export const fichiersDe = (images: ImageColis[]) => images.map((i) => new File([i.blob], i.nom, { type: i.blob.type }))

/** Le menu Partager accepte-t-il ces fichiers ? À vérifier avant de proposer le bouton. */
export function partagePossible(images: ImageColis[]): boolean {
  try {
    return typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && navigator.canShare({ files: fichiersDe(images) })
  } catch {
    return false
  }
}

function telecharger(images: ImageColis[]) {
  for (const i of images) {
    const a = document.createElement('a')
    a.href = i.url
    a.download = i.nom
    document.body.append(a)
    a.click()
    a.remove()
  }
}

/** Android : consignes copiées (au cas où l'application cible ignore le texte), puis menu Partager avec les images. */
export async function envoyerParPartage(consignes: string, images: ImageColis[]): Promise<ResultatEnvoi> {
  const copie = await copier(consignes)
  try {
    await navigator.share({ files: fichiersDe(images), text: consignes, title: 'Schéma à analyser' })
    return { mode: 'partage', copie }
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return { mode: 'annule' }
    // Partage refusé ou impossible : on bascule sur la méthode PC, qui marche partout.
    return envoyerParPc(consignes, images)
  }
}

/** PC : consignes dans le presse-papiers, images téléchargées, claude.ai ouvert dans un nouvel onglet. */
export async function envoyerParPc(consignes: string, images: ImageColis[]): Promise<ResultatEnvoi> {
  const copie = await copier(consignes)
  telecharger(images)
  window.open(ADRESSE_CLAUDE, '_blank', 'noopener,noreferrer')
  return { mode: 'pc', copie, telecharge: images.length }
}

export type ResultatTexte = { mode: 'partage'; copie: boolean } | { mode: 'annule' } | { mode: 'pc'; copie: boolean }

/** Envoie un texte seul (revue d'un schéma) : menu Partager si possible, sinon copie + claude.ai. */
export async function envoyerTexte(texte: string): Promise<ResultatTexte> {
  const copie = await copier(texte)
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ text: texte, title: 'Revue de schéma' })
      return { mode: 'partage', copie }
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return { mode: 'annule' }
    }
  }
  window.open(ADRESSE_CLAUDE, '_blank', 'noopener,noreferrer')
  return { mode: 'pc', copie }
}

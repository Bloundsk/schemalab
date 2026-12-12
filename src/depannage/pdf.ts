// Rapport d'intervention en PDF, fabriqué sur l'appareil (aucune bibliothèque, aucun envoi).
// PDF 1.4, police Helvetica (standard, non incorporée), codage WinAnsi.
import type { Intervention } from './types.ts'
import { MENTION_DEPANNAGE } from './securite.ts'

const LARGEUR = 595
const HAUTEUR = 842
const MARGE = 50

// Largeurs de la Helvetica (millièmes d'em) pour les caractères 32 à 126.
const LARGEURS = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722,
  278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556,
  333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
]
const SPECIAUX: Record<string, number> = { '’': 0x92, '‘': 0x91, '“': 0x93, '”': 0x94, '–': 0x96, '—': 0x97, '…': 0x85, '€': 0x80, 'œ': 0x9c, 'Œ': 0x8c, '•': 0x95, '→': 0x2d, '≈': 0x7e, '×': 0x78 }

/** Un caractère → son code WinAnsi (octet), « ? » si inconnu. */
export function octet(ch: string): number {
  const code = ch.codePointAt(0)!
  if (SPECIAUX[ch] !== undefined) return SPECIAUX[ch]!
  if (code === 0xa0) return 0x20
  if (code >= 0x20 && code <= 0x7e) return code
  if (code >= 0xa1 && code <= 0xff) return code
  return 0x3f
}

const largeur = (texte: string, taille: number) => {
  let w = 0
  for (const ch of texte) {
    const o = octet(ch)
    w += o >= 32 && o <= 126 ? LARGEURS[o - 32]! : 556
  }
  return (w * taille) / 1000
}

function coupe(texte: string, taille: number, max: number): string[] {
  const lignes: string[] = []
  for (const paragraphe of texte.split('\n')) {
    let ligne = ''
    for (const mot of paragraphe.split(/\s+/).filter(Boolean)) {
      const essai = ligne ? `${ligne} ${mot}` : mot
      if (largeur(essai, taille) <= max) ligne = essai
      else {
        if (ligne) lignes.push(ligne)
        // Mot plus long qu'une ligne : on le coupe.
        let reste = mot
        while (largeur(reste, taille) > max) {
          let n = reste.length
          while (n > 1 && largeur(reste.slice(0, n), taille) > max) n--
          lignes.push(reste.slice(0, n))
          reste = reste.slice(n)
        }
        ligne = reste
      }
    }
    lignes.push(ligne)
  }
  return lignes
}

const echapper = (t: string) => {
  let s = ''
  for (const ch of t) {
    const o = octet(ch)
    s += o === 0x28 || o === 0x29 || o === 0x5c ? `\\${String.fromCharCode(o)}` : String.fromCharCode(o)
  }
  return s
}

interface Ligne { texte: string; taille: number; gras: boolean; espaceAvant: number; retrait: number }

/** Met en page les lignes sur des pages A4. */
function pages(lignes: Ligne[]): string[] {
  const resultat: string[] = []
  let contenu: string[] = []
  let y = HAUTEUR - MARGE
  const nouvellePage = () => {
    if (contenu.length) resultat.push(contenu.join('\n'))
    contenu = []
    y = HAUTEUR - MARGE
  }
  for (const l of lignes) {
    const h = l.taille * 1.3
    if (y - l.espaceAvant - h < MARGE + 20) nouvellePage()
    y -= l.espaceAvant + h
    contenu.push(`BT /${l.gras ? 'F2' : 'F1'} ${l.taille} Tf ${MARGE + l.retrait} ${y.toFixed(1)} Td (${echapper(l.texte)}) Tj ET`)
  }
  nouvellePage()
  return resultat.length ? resultat : ['']
}

/** Fabrique les octets du PDF à partir de pages de contenu. */
export function assemblerPdf(contenus: string[], titre: string): Uint8Array {
  const objets: string[] = []
  const nPages = contenus.length
  // 1 = catalogue, 2 = pages, 3 = F1, 4 = F2, 5 = info, puis (page, contenu) pour chaque page
  objets[1] = '<< /Type /Catalog /Pages 2 0 R >>'
  objets[2] = `<< /Type /Pages /Kids [${contenus.map((_, i) => `${6 + i * 2} 0 R`).join(' ')}] /Count ${nPages} >>`
  objets[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'
  objets[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'
  objets[5] = `<< /Title (${echapper(titre)}) /Producer (SchemaLab) >>`
  contenus.forEach((c, i) => {
    objets[6 + i * 2] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${LARGEUR} ${HAUTEUR}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${7 + i * 2} 0 R >>`
    objets[7 + i * 2] = `<< /Length ${c.length} >>\nstream\n${c}\nendstream`
  })
  let sortie = '%PDF-1.4\n'
  const positions: number[] = []
  for (let n = 1; n < objets.length; n++) {
    positions[n] = sortie.length
    sortie += `${n} 0 obj\n${objets[n]}\nendobj\n`
  }
  const debutXref = sortie.length
  sortie += `xref\n0 ${objets.length}\n0000000000 65535 f \n`
  for (let n = 1; n < objets.length; n++) sortie += `${String(positions[n]).padStart(10, '0')} 00000 n \n`
  sortie += `trailer\n<< /Size ${objets.length} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${debutXref}\n%%EOF\n`
  // Tout est en octets 0–255 : une lettre = un octet.
  const octets = new Uint8Array(sortie.length)
  for (let i = 0; i < sortie.length; i++) octets[i] = sortie.charCodeAt(i) & 0xff
  return octets
}

const RESULTATS = { conforme: 'Conforme', 'non-conforme': 'Pas conforme', impossible: 'Non réalisé' } as const

export interface DonneesRapport {
  intervention: Intervention
  consignes: string[]
  /** Tests posés, dans l'ordre où les réponses ont été données. */
  mesures: { question: string; attendu: string; resultat: keyof typeof RESULTATS; valeur?: string }[]
}

const date = (iso: string) => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })

export function rapportPdf({ intervention: i, consignes, mesures }: DonneesRapport): Uint8Array {
  const L: Ligne[] = []
  const titre = (texte: string) => L.push({ texte, taille: 12, gras: true, espaceAvant: 14, retrait: 0 })
  const para = (texte: string, retrait = 0, gras = false) => {
    for (const l of coupe(texte, 10, LARGEUR - 2 * MARGE - retrait)) L.push({ texte: l, taille: 10, gras, espaceAvant: 0, retrait })
  }
  L.push({ texte: 'Rapport d’intervention', taille: 20, gras: true, espaceAvant: 0, retrait: 0 })
  para(`Machine : ${i.machine || '—'}`, 0, false)
  para(`Projet (schéma) : ${i.projetNom}`)
  para(`Date : ${date(i.termineLe ?? i.creeLe)}`)
  para(`Intervenant : ${i.intervenant || '—'}`)
  titre('Symptôme')
  para(i.symptome)
  titre('Consignation')
  if (consignes.length) {
    for (const c of consignes) para(`- ${c}`, 8)
  } else para('Non renseignée.')
  titre('Mesures et constats')
  if (mesures.length === 0) para('Aucune mesure enregistrée.')
  mesures.forEach((m, n) => {
    para(`${n + 1}. ${m.question}`, 0, true)
    para(`Attendu : ${m.attendu}`, 12)
    para(`Résultat : ${RESULTATS[m.resultat]}${m.valeur ? ` — valeur lue : ${m.valeur}` : ''}`, 12)
  })
  titre('Cause retenue')
  para(i.cause || '—')
  titre('Action réalisée')
  para(i.action || '—')
  if (i.notes) {
    titre('Notes')
    para(i.notes)
  }
  titre('Remarque')
  para(MENTION_DEPANNAGE)
  para('Document établi avec SchémaLab. Il ne remplace ni la consignation, ni l’habilitation, ni la vérification par un professionnel.')
  return assemblerPdf(pages(L), `Rapport d’intervention — ${i.machine || i.projetNom}`)
}

/** Télécharge le PDF sur l'appareil. */
export function telechargerPdf(octets: Uint8Array, nom: string) {
  const url = URL.createObjectURL(new Blob([octets as BlobPart], { type: 'application/pdf' }))
  const a = document.createElement('a')
  a.href = url
  a.download = nom
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

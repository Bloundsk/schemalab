// De la réponse de Claude à un schéma de l'appli, avec un « brouillon » que la personne corrige avant de valider.
import { problemes as problemesProgramme } from '../automate/executer.ts'
import { programme as programmeZod, type Programme } from '../model/programme.ts'
import { creerComposant, natureParDefaut, prochainRepere } from '../model/operations.ts'
import { schemaDoc, schemaVide, type Domaine, type Nature, type SchemaDoc } from '../model/schemaDoc.ts'
import { geometrie, proprietesParDefaut, trouverSymbole } from '../symboles/index.ts'
import type { Contenu, ReponseImport, Zone } from './format.ts'

/** En dessous, un élément est signalé comme douteux. */
export const SEUIL_DOUTE = 0.7

export interface Bout {
  composant: string
  broche: string
}

export interface BrouillonComposant {
  cle: string
  /** Type demandé par Claude, tel quel. */
  typeDemande: string
  /** Type du catalogue retenu ; null tant qu'il est inconnu. */
  type: string | null
  repere: string
  proprietes: Record<string, string>
  confiance: number
  zone?: Zone
  remarque?: string
  /** Retiré par la personne : ne sera pas importé. */
  retire: boolean
  problemes: string[]
}

export interface BrouillonLiaison {
  cle: string
  de: Bout
  vers: Bout
  nature: Nature
  confiance: number
  retire: boolean
  problemes: string[]
}

export interface Defaut {
  description: string
  emplacement?: string
  zone?: Zone
}

export interface Brouillon {
  contenu: Contenu
  domaine: Domaine
  titre: string
  composants: BrouillonComposant[]
  liaisons: BrouillonLiaison[]
  defauts: Defaut[]
  remarques: string[]
  programme: Programme | null
  /** Ce qui empêche d'importer le programme, ou ce qui est à surveiller. */
  problemesProgramme: string[]
}

/** Points de raccordement valables pour ce composant (selon ses propriétés). */
export function brochesDe(c: Pick<BrouillonComposant, 'type' | 'proprietes'>): string[] {
  const s = c.type ? trouverSymbole(c.type) : undefined
  if (!s) return []
  try {
    return s.broches({ ...proprietesParDefaut(s), ...c.proprietes }).map((b) => b.id)
  } catch {
    return s.broches(proprietesParDefaut(s)).map((b) => b.id)
  }
}

export const estDouteux = (e: { confiance: number; problemes: string[] }) => e.confiance < SEUIL_DOUTE || e.problemes.length > 0

export function analyser(rep: ReponseImport): Brouillon {
  const domaine: Domaine = rep.contenu === 'programme' ? 'automate' : rep.domaine
  const composants: BrouillonComposant[] = rep.composants.map((c) => {
    const type = trouverSymbole(c.type)?.type ?? null
    return {
      cle: c.id,
      typeDemande: c.type,
      type,
      repere: c.repere,
      proprietes: c.proprietes,
      confiance: c.confiance,
      zone: c.zone,
      remarque: c.remarque,
      retire: false,
      problemes: [],
    }
  })
  const liaisons: BrouillonLiaison[] = rep.liaisons.map((l, i) => ({
    cle: `l${i + 1}`,
    de: l.de,
    vers: l.vers,
    nature: l.nature ?? natureParDefaut(schemaVide(domaine)),
    confiance: l.confiance,
    retire: false,
    problemes: [],
  }))

  let programme: Programme | null = null
  const problemesProg: string[] = []
  if (rep.contenu === 'programme') {
    if (rep.programme === undefined || rep.programme === null) problemesProg.push('La réponse ne contient pas de programme.')
    else {
      const lu = programmeZod.safeParse(rep.programme)
      if (lu.success) {
        programme = lu.data
        problemesProg.push(...problemesProgramme(lu.data))
        if (lu.data.entreesSorties.length === 0) problemesProg.push('La table des entrées/sorties est vide.')
      } else {
        problemesProg.push(
          ...lu.error.issues.slice(0, 8).map((i) => `${i.path.map((p) => (typeof p === 'number' ? `[${p + 1}]` : String(p))).join(' › ') || 'programme'} : ${i.message}`),
        )
      }
    }
  }

  return reevaluer({
    contenu: rep.contenu,
    domaine,
    titre: rep.titre ?? '',
    composants,
    liaisons,
    defauts: rep.defauts,
    remarques: rep.remarques,
    programme,
    problemesProgramme: problemesProg,
  })
}

/** Recalcule les problèmes de chaque élément après une correction. */
export function reevaluer(b: Brouillon): Brouillon {
  const actifs = new Map(b.composants.filter((c) => !c.retire).map((c) => [c.cle, c]))
  const composants = b.composants.map((c) => {
    const problemes: string[] = []
    const s = c.type ? trouverSymbole(c.type) : undefined
    if (!s) problemes.push(`Type inconnu « ${c.typeDemande} » : choisissez un symbole.`)
    else if (s.domaine !== b.domaine && b.contenu !== 'programme') problemes.push(`Le symbole « ${s.nom} » n’est pas un symbole ${b.domaine}.`)
    return { ...c, problemes }
  })
  const liaisons = b.liaisons.map((l) => {
    const problemes: string[] = []
    for (const [nom, bout] of [['de', l.de], ['vers', l.vers]] as const) {
      const c = actifs.get(bout.composant)
      if (!c) problemes.push(`Le composant « ${bout.composant} » (${nom}) n’existe pas ou a été retiré.`)
      else if (c.type && !brochesDe(c).includes(bout.broche))
        problemes.push(`« ${c.repere || c.typeDemande} » n’a pas de broche « ${bout.broche} » (broches : ${brochesDe(c).join(', ')}).`)
    }
    if (l.de.composant === l.vers.composant && l.de.broche === l.vers.broche) problemes.push('Cette liaison relie une broche à elle-même.')
    return { ...l, problemes }
  })
  return { ...b, composants, liaisons }
}

/** Ce qui sera réellement importé, et ce qui sera laissé de côté. */
export function construire(b: Brouillon): { doc: SchemaDoc; ignores: string[] } {
  if (b.contenu === 'programme') {
    if (!b.programme) throw new Error('Le programme ne peut pas être importé : ' + (b.problemesProgramme[0] ?? 'il est illisible.'))
    return { doc: { ...schemaVide('automate'), programme: b.programme }, ignores: [] }
  }
  const ignores: string[] = []
  let doc = schemaVide(b.domaine)
  const ids = new Map<string, string>()
  const poses: { x: number; y: number; l: number; h: number }[] = []

  b.composants.forEach((c, i) => {
    if (c.retire) return
    if (!c.type) return void ignores.push(`Composant « ${c.typeDemande} » (${c.repere || 'sans repère'}) : type inconnu.`)
    const s = trouverSymbole(c.type)!
    const base = creerComposant(doc, c.type, 0, 0)
    const proprietes = { ...base.proprietes, ...c.proprietes }
    let broches = base.broches
    try {
      broches = s.broches(proprietes).map((br) => ({ id: br.id, nom: br.id }))
    } catch {
      /* propriétés illisibles : on garde celles par défaut */
    }
    const { l, h } = geometrie(s, proprietes, 0)
    const { x, y } = placer(c.zone, i, l, h, poses)
    poses.push({ x, y, l, h })
    const repere = c.repere.trim() || prochainRepere(doc, s.prefixe)
    ids.set(c.cle, base.id)
    doc = { ...doc, composants: [...doc.composants, { ...base, repere, x, y, proprietes, broches, confiance: c.confiance }] }
  })

  b.liaisons.forEach((l) => {
    if (l.retire) return
    const de = ids.get(l.de.composant)
    const vers = ids.get(l.vers.composant)
    const ok = de && vers && l.problemes.length === 0
    if (!ok) return void ignores.push(`Liaison ${l.de.composant}.${l.de.broche} → ${l.vers.composant}.${l.vers.broche} : ${l.problemes[0] ?? 'extrémité absente'}`)
    doc = {
      ...doc,
      liaisons: [...doc.liaisons, { id: crypto.randomUUID(), de: { composant: de, broche: l.de.broche }, vers: { composant: vers, broche: l.vers.broche }, nature: l.nature, confiance: l.confiance }],
    }
  })
  // Les défauts visibles sont gardés comme notes sous le schéma, toujours marqués « indicatif ».
  const bas = poses.reduce((m, p) => Math.max(m, p.y + p.h), 0)
  const notes = b.defauts.slice(0, 100).map((d, i) => ({
    id: crypto.randomUUID(),
    texte: `Défaut visible (indicatif) : ${d.description}${d.emplacement ? ` — près de ${d.emplacement}` : ''}`.slice(0, 1000),
    x: 40,
    y: Math.round((bas + 80 + i * 40) / 10) * 10,
    confiance: 0.5,
  }))
  return { doc: schemaDoc.parse({ ...doc, annotations: [...doc.annotations, ...notes] }), ignores }
}

const LARGEUR_PAGE = 1600
const HAUTEUR_PAGE = 1100
const MARGE = 20

/** Place un composant là où Claude l'a vu ; sans zone, dans une grille. Évite de superposer deux composants. */
function placer(zone: Zone | undefined, i: number, l: number, h: number, poses: { x: number; y: number; l: number; h: number }[]) {
  let x = zone ? zone.x * LARGEUR_PAGE + (zone.l * LARGEUR_PAGE) / 2 - l / 2 : 40 + (i % 6) * 200
  let y = zone ? zone.y * HAUTEUR_PAGE + (zone.h * HAUTEUR_PAGE) / 2 - h / 2 : 40 + Math.floor(i / 6) * 160
  const libre = () => poses.every((p) => x + l + MARGE <= p.x || p.x + p.l + MARGE <= x || y + h + MARGE <= p.y || p.y + p.h + MARGE <= y)
  for (let essai = 0; essai < 200 && !libre(); essai++) {
    x += 40
    if (essai % 10 === 9) {
      x -= 400
      y += 40
    }
  }
  return { x: Math.round(x / 10) * 10, y: Math.round(y / 10) * 10 }
}

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { GLOSSAIRE, REGLES_SECURITE, RUBRIQUES } from '../src/aide/contenu.ts'
import { GUIDE, adresseAppli, messageInvitation } from '../src/aide/guide.ts'
import { exemples } from '../src/exemples/index.ts'
import { appliquerReglages, choisirTexte, choisirTheme, lireTexte, lireTheme } from '../src/lib/reglages.ts'
import { creerSim, avancer } from '../src/simulation/index.ts'
import { phraseDangereuse } from '../src/depannage/securite.ts'
import { planifier, symptomes } from '../src/depannage/diagnostic.ts'
import { verifier } from '../src/verification/regles.ts'
import { disposer, ecarterEtiquettes, type Piece } from '../src/vue3d/disposition.ts'
import type { SchemaDoc } from '../src/model/schemaDoc.ts'

function fausseRacine() {
  const attrs = new Map<string, string>()
  return { attrs, setAttribute: (k: string, v: string) => void attrs.set(k, v), removeAttribute: (k: string) => void attrs.delete(k) }
}

describe('réglages d’affichage', () => {
  const stockage = new Map<string, string>()
  const racine = fausseRacine()
  Object.assign(globalThis, {
    localStorage: { getItem: (k: string) => stockage.get(k) ?? null, setItem: (k: string, v: string) => void stockage.set(k, v) },
    document: { documentElement: racine },
  })

  it('par défaut : thème bleu nuit et texte normal', () => {
    appliquerReglages(racine as unknown as HTMLElement)
    expect(lireTheme()).toBe('sombre')
    expect(lireTexte()).toBe('normal')
    expect(racine.attrs.get('data-theme')).toBe('sombre')
    expect(racine.attrs.has('data-texte')).toBe(false)
  })

  it('le thème et la taille du texte se choisissent et se retrouvent', () => {
    choisirTheme('sombre')
    choisirTexte('grand')
    expect(racine.attrs.get('data-theme')).toBe('sombre')
    expect(racine.attrs.get('data-texte')).toBe('grand')
    expect(lireTheme()).toBe('sombre')
    choisirTheme('auto')
    choisirTexte('normal')
    expect(racine.attrs.size).toBe(0)
  })

  it('une valeur inconnue est ignorée', () => {
    stockage.set('schemalab.theme', 'rose')
    stockage.set('schemalab.texte', 'énorme')
    expect(lireTheme()).toBe('sombre')
    expect(lireTexte()).toBe('normal')
  })
})

describe('aide intégrée', () => {
  it('chaque rubrique est complète et les identifiants sont uniques', () => {
    expect(new Set(RUBRIQUES.map((r) => r.id)).size).toBe(RUBRIQUES.length)
    for (const r of RUBRIQUES) {
      expect(r.titre.length, r.id).toBeGreaterThan(3)
      expect(r.etapes.length, r.id).toBeGreaterThanOrEqual(3)
    }
    const titres = RUBRIQUES.map((r) => r.titre).join(' ')
    for (const sujet of ['Dessiner', 'Animer', 'automate', 'Vérifier', 'Dépanner', 'Importer', '3D', 'Partager', 'sans réseau']) expect(titres).toContain(sujet)
  })

  it('le glossaire explique les mots de la sécurité', () => {
    const termes = GLOSSAIRE.map((t) => t.terme).join(' | ')
    for (const mot of ['Consignation', 'VAT', 'Habilitation', 'EPI', 'Grafcet', 'Ladder', 'Arrêt d’urgence']) expect(termes).toContain(mot)
    expect(new Set(GLOSSAIRE.map((t) => t.terme)).size).toBe(GLOSSAIRE.length)
  })

  it('les règles de sécurité de l’appli y sont toutes', () => {
    const t = REGLES_SECURITE.join(' ')
    expect(t).toContain('consignation')
    expect(t).toContain('habilitation')
    expect(t).toContain('Ne shuntez, ne forcez et ne contournez jamais')
    expect(t).toContain('ne remplacent ni un calcul ni la vérification par un professionnel')
    expect(t).toContain('n’envoie jamais vos projets à une intelligence artificielle')
  })

  it('aucun texte d’aide ne conseille de shunter, forcer ou contourner une sécurité', () => {
    const textes = [
      ...RUBRIQUES.flatMap((r) => [r.titre, r.resume, ...r.etapes]),
      ...GLOSSAIRE.flatMap((t) => [t.terme, t.definition]),
      ...REGLES_SECURITE,
      ...GUIDE.flatMap((g) => [g.titre, ...g.etapes]),
    ]
    for (const t of textes) expect(phraseDangereuse(t), t.slice(0, 80)).toBeNull()
  })
})

describe('guide d’installation des invités', () => {
  const lien = 'https://exemple.github.io/schemalab/#invitation=abc123'
  it('le message contient le lien, le guide et les étapes d’installation', () => {
    const m = messageInvitation('https://exemple.github.io/schemalab/#projet=1', lien)
    expect(m).toContain(lien)
    expect(m).toContain('https://exemple.github.io/schemalab/#guide')
    expect(m).not.toContain('#projet=1')
    for (const g of GUIDE) expect(m).toContain(g.titre.toUpperCase())
    expect(m).toContain('Installer l’application')
    expect(m).toContain('Mettre à jour')
    expect(m).toContain('7 jours')
  })
  it('le guide dit qu’aucun compte Google ni Claude n’est nécessaire, et ne contient aucun secret', () => {
    const t = GUIDE.flatMap((g) => g.etapes).join(' ')
    expect(t).toContain('Aucun compte Google ni Claude')
    expect(t).not.toMatch(/service_role|eyJ|password=/i)
    expect(adresseAppli('https://a.b/c/#aide')).toBe('https://a.b/c/')
  })
})

describe('étiquettes 3D', () => {
  const piece = (x: number): Piece => ({ id: String(x), type: 'x', nom: 'x', forme: { genre: 'boite', t: [1, 1, 1], couleur: '#000' }, pos: [x, 0, 0], tourne: 0, zone: 'plan', niveauEtiquette: 0 })
  it('deux pièces voisines n’ont pas leur étiquette à la même hauteur, deux pièces éloignées oui', () => {
    const p = [piece(0), piece(0.5), piece(1), piece(20)]
    ecarterEtiquettes(p)
    expect(p.map((x) => x.niveauEtiquette)).toEqual([0, 1, 2, 0])
  })
  it('les niveaux sont limités', () => {
    const p = Array.from({ length: 12 }, (_, i) => piece(i * 0.1))
    ecarterEtiquettes(p)
    expect(Math.max(...p.map((x) => x.niveauEtiquette))).toBeLessThanOrEqual(3)
  })
  it('chaque exemple a ses étiquettes écartées', () => {
    for (const e of exemples) for (const p of disposer(e.creer().doc)?.pieces ?? []) expect(p.niveauEtiquette).toBeGreaterThanOrEqual(0)
  })
})

/** Un très gros schéma : l'étoile-triangle recopiée plusieurs fois. */
function grosSchema(copies: number): SchemaDoc {
  const base = exemples.find((e) => e.nom.startsWith('Démarrage étoile-triangle'))!.creer().doc
  const composants = []
  const liaisons = []
  for (let n = 0; n < copies; n++) {
    for (const c of base.composants) composants.push({ ...c, id: `${n}-${c.id}`, x: c.x + (n % 5) * 900, y: c.y + Math.floor(n / 5) * 1100 })
    for (const l of base.liaisons) liaisons.push({ ...l, id: `${n}-${l.id}`, de: { ...l.de, composant: `${n}-${l.de.composant}` }, vers: { ...l.vers, composant: `${n}-${l.vers.composant}` } })
  }
  return { ...base, composants, liaisons, annotations: [] }
}

describe('gros schémas (plusieurs centaines de composants)', () => {
  const doc = grosSchema(25)
  const temps = <T>(f: () => T): [T, number] => {
    const t = performance.now()
    const r = f()
    return [r, performance.now() - t]
  }

  it('le schéma de test est bien gros', () => {
    expect(doc.composants.length).toBeGreaterThan(400)
    expect(doc.liaisons.length).toBeGreaterThan(400)
  })

  it('la vérification, la simulation, la 3D et le diagnostic restent rapides', () => {
    const [problemes, tVerif] = temps(() => verifier(doc))
    expect(Array.isArray(problemes)).toBe(true)
    const [, tSim] = temps(() => avancer(creerSim(doc), doc, 1000))
    const [dispo, t3d] = temps(() => disposer(doc))
    expect(dispo!.pieces.length).toBeGreaterThan(300)
    const [, tDiag] = temps(() => planifier(doc, symptomes(doc)[0]!))
    // Larges marges : on veut seulement détecter un calcul qui explose, pas mesurer finement.
    for (const [nom, t] of [['vérification', tVerif], ['simulation', tSim], ['3D', t3d], ['diagnostic', tDiag]] as const) expect(t, nom).toBeLessThan(3000)
  })
})

describe('confidentialité du code de l’appli', () => {
  const fichiers: string[] = []
  const parcourir = (dossier: string) => {
    for (const nom of readdirSync(dossier)) {
      const chemin = join(dossier, nom)
      if (statSync(chemin).isDirectory()) parcourir(chemin)
      else if (/\.(ts|tsx)$/.test(nom)) fichiers.push(chemin)
    }
  }
  parcourir('src')
  const sources = fichiers.map((f) => [f, readFileSync(f, 'utf8')] as const)

  it('aucune adresse d’IA dans le code : seule la personne envoie un texte à claude.ai', () => {
    for (const [f, texte] of sources) {
      expect(texte, f).not.toMatch(/api\.anthropic\.com|api\.openai\.com|generativelanguage|openrouter|huggingface/i)
    }
  })

  it('les seules adresses web du code sont connues', () => {
    const permises = /^(claude\.ai|www\.w3\.org|vite\.dev|rolldown\.rs|schemalab|localhost)$/
    for (const [f, texte] of sources) {
      for (const m of texte.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)) {
        const hote = m[1]!.toLowerCase()
        if (/\.supabase\.co$/.test(hote) || /^[a-z0-9-]+\.github\.io$/.test(hote) || /^exemple\./.test(hote)) continue
        expect(hote, `${f} : ${m[0]}`).toMatch(permises)
      }
    }
  })

  it('aucune clé secrète dans le code de l’appli', () => {
    for (const [f, texte] of sources) {
      expect(texte, f).not.toMatch(/service_role\s*[:=]\s*['"`]|eyJhbGciOi[A-Za-z0-9_-]{20,}|sk-ant-/)
    }
  })
})

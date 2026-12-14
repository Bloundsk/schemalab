// Transforme un schéma créé ou importé en « planche »,
// pour l'afficher avec exactement les mêmes éléments que les dessins faits à la main.
// Couvert : commande entre une phase et le neutre (branches en série et en parallèle), et un départ moteur à un sens.
// Tout le reste renvoie null : l'écran habituel est gardé plutôt qu'un dessin faux.
import type { Composant, SchemaDoc } from '../model/schemaDoc.ts'
import { fuse, T } from './donnees.ts'
import type { Contact, Entree, Planche, Point } from './types.ts'

const COIL = 'bobine-contacteur'
const CHARGES = [COIL, 'voyant']
const POLES = ['sectionneur', 'disjoncteur-moteur', 'contacts-puissance', 'relais-thermique']
const BORNES: Record<string, [string, string]> = {
  'bp-no': ['13', '14'], 'bp-nf': ['11', '12'], 'arret-urgence': ['11', '12'], 'contact-no': ['13', '14'], 'contact-nf': ['21', '22'],
  'contact-thermique': ['95', '96'], 'contact-thermique-no': ['97', '98'], fusible: ['1', '2'], 'bobine-contacteur': ['A1', 'A2'], voyant: ['X1', 'X2'],
}
const PHASES = [{ b: 'L1', color: '#ef4444' }, { b: 'L2', color: '#a0522d' }, { b: 'L3', color: '#d4d4d8' }]

/** « -KM1 » devient « KM1 », utilisable dans les conditions. */
const nom = (c: Composant) => c.repere.replace(/^-/, '').replace(/\W/g, '_')

// Un montage série / parallèle : la forme de presque toutes les commandes à contacts.
type Arbre = { sorte: 'un'; c: Composant; haut: string } | { sorte: 'serie'; fils: Arbre[] } | { sorte: 'parallele'; fils: Arbre[] }
interface Branche { a: string; b: string; arbre: Arbre; points: string[] }

/** Réduit le réseau entre « haut » et « bas » à un seul arbre, chaque série dans le sens haut → bas. */
function reduire(branches: Branche[], haut: string, bas: string): Branche | null {
  const liste = [...branches]
  const retourner = (x: Branche): Branche => ({
    a: x.b, b: x.a, points: [...x.points].reverse(),
    arbre: x.arbre.sorte === 'serie' ? { sorte: 'serie', fils: [...x.arbre.fils].reverse() } : x.arbre,
  })
  for (;;) {
    let change = false
    for (let i = 0; i < liste.length && !change; i++) {
      for (let j = i + 1; j < liste.length && !change; j++) {
        const [x, y] = [liste[i]!, liste[j]!]
        if ((x.a === y.a && x.b === y.b) || (x.a === y.b && x.b === y.a)) {
          const z = x.a === y.a ? y : retourner(y)
          const fils = [x, z].flatMap((u) => (u.arbre.sorte === 'parallele' ? u.arbre.fils : [u.arbre]))
          liste.splice(j, 1)
          liste[i] = { a: x.a, b: x.b, points: [x.a, x.b], arbre: { sorte: 'parallele', fils } }
          change = true
        }
      }
    }
    if (change) continue
    for (const n of new Set(liste.flatMap((x) => [x.a, x.b]))) {
      if (n === haut || n === bas) continue
      const voisines = liste.filter((x) => x.a === n || x.b === n)
      if (voisines.length !== 2) continue
      let [x, y] = voisines as [Branche, Branche]
      if (x.b !== n) x = retourner(x)
      if (y.a !== n) y = retourner(y)
      if (x.a === bas || y.b === haut) [x, y] = [retourner(y), retourner(x)]
      liste.splice(liste.indexOf(voisines[0]!), 1)
      liste.splice(liste.indexOf(voisines[1]!), 1)
      const fils = [x, y].flatMap((u) => (u.arbre.sorte === 'serie' ? u.arbre.fils : [u.arbre]))
      liste.push({ a: x.a, b: y.b, points: [x.a, y.b], arbre: { sorte: 'serie', fils } })
      change = true
      break
    }
    if (!change) break
  }
  const seule = liste[0]
  if (liste.length !== 1 || !seule) return null
  if (seule.a === haut && seule.b === bas) return seule
  return seule.a === bas && seule.b === haut ? retourner(seule) : null
}

const LARGEUR = 110
const ETAGE = 62
const hauteur = (t: Arbre): number => (t.sorte === 'un' ? 1 : t.sorte === 'serie' ? t.fils.reduce((s, f) => s + hauteur(f), 0) : Math.max(...t.fils.map(hauteur)))
const largeur = (t: Arbre): number => (t.sorte === 'un' ? 1 : t.sorte === 'parallele' ? t.fils.reduce((s, f) => s + largeur(f), 0) : Math.max(...t.fils.map(largeur)))

/** Au-delà, le dessin automatique ne serait plus lisible. */
const MAXI = 60

/** Ce qu'un repère désigne : deux appareils de familles différentes ne peuvent pas le partager. */
function famille(type: string): string {
  if (type === 'bp-no' || type === 'bp-nf') return 'bouton'
  if (['bobine-contacteur', 'contacts-puissance', 'contact-no', 'contact-nf'].includes(type)) return 'contacteur'
  if (['relais-thermique', 'contact-thermique', 'contact-thermique-no'].includes(type)) return 'thermique'
  return type
}

export function plancheAuto(doc: SchemaDoc, titre = 'Mon schéma'): Planche | null {
  if (doc.domaine !== 'electrique') return null
  const reseau = doc.composants.filter((c) => c.type === 'reseau')
  if (reseau.length !== 1) return null
  const autres = doc.composants.filter((c) => c !== reseau[0] && c.type !== 'terre')
  const puissance = autres.filter((c) => POLES.includes(c.type) || c.type === 'moteur')
  const commande = autres.filter((c) => !puissance.includes(c))
  if (!commande.length || commande.length > MAXI || commande.some((c) => !BORNES[c.type])) return null

  // Repères : lisibles, sans ambiguïté, et une seule bobine ou un seul voyant par repère.
  const familles = new Map<string, string>()
  for (const c of autres) {
    const id = nom(c)
    let f = famille(c.type)
    // Le contact auxiliaire d'un sectionneur ou d'un disjoncteur porte le même repère que lui.
    if ((c.type === 'contact-no' || c.type === 'contact-nf') && autres.some((x) => nom(x) === id && (x.type === 'sectionneur' || x.type === 'disjoncteur-moteur'))) f = 'appareil'
    if (c.type === 'sectionneur' || c.type === 'disjoncteur-moteur') f = 'appareil'
    if (c.type !== 'fusible' && (!/^[A-Za-z]\w*$/.test(id) || (familles.get(id) ?? f) !== f)) return null
    familles.set(id, f)
  }
  for (const type of [...CHARGES, ...POLES]) {
    const reperes = autres.filter((c) => c.type === type).map(nom)
    if (new Set(reperes).size !== reperes.length) return null
  }

  // Les équipotentielles : toutes les bornes reliées entre elles.
  const parent = new Map<string, string>()
  const racine = (x: string): string => {
    const p = parent.get(x) ?? x
    return p === x ? x : racine(p)
  }
  for (const l of doc.liaisons) {
    const [a, b] = [racine(`${l.de.composant}.${l.de.broche}`), racine(`${l.vers.composant}.${l.vers.broche}`)]
    if (a !== b) parent.set(a, b)
  }
  const net = (c: Composant, broche: string) => racine(`${c.id}.${broche}`)

  const neutre = net(reseau[0]!, 'N')
  const phases = PHASES.map((p) => net(reseau[0]!, p.b))
  const branches: Branche[] = commande.map((c) => {
    const [h, b] = BORNES[c.type]!
    return { a: net(c, h), b: net(c, b), points: [net(c, h), net(c, b)], arbre: { sorte: 'un', c, haut: net(c, h) } }
  })
  const utilisees = phases.filter((p) => branches.some((x) => x.a === p || x.b === p))
  if (utilisees.length !== 1) return null
  const phase = utilisees[0]!
  const numeroPhase = phases.indexOf(phase)
  if (phases.includes(neutre) || new Set(phases).size !== 3 || branches.some((x) => x.a === x.b)) return null
  const tout = reduire(branches, phase, neutre)
  if (!tout) return null

  // Puissance : une seule chaîne d'appareils tripolaires, du réseau au moteur.
  const moteurs = puissance.filter((c) => c.type === 'moteur')
  if (puissance.length && (moteurs.length !== 1 || puissance.length === 1)) return null
  const chaine: Composant[] = []
  if (puissance.length) {
    let courant = phases
    for (;;) {
      const suivant = puissance.find((c) => c.type !== 'moteur' && !chaine.includes(c) && ['1', '3', '5'].every((b, i) => net(c, b) === courant[i]))
      if (!suivant) break
      chaine.push(suivant)
      courant = ['2', '4', '6'].map((b) => net(suivant, b))
    }
    if (chaine.length !== puissance.length - 1) return null
    if (!['U1', 'V1', 'W1'].every((b, i) => net(moteurs[0]!, b) === courant[i])) return null
    // La commande ne doit toucher aucun fil de puissance en aval du réseau : ce dessin ne le montrerait pas.
    const internes = chaine.flatMap((c) => ['2', '4', '6'].map((b) => net(c, b)))
    if (new Set([...phases, neutre, ...internes]).size !== 4 + internes.length) return null
    if (branches.some((x) => internes.includes(x.a) || internes.includes(x.b))) return null
  }

  const bobines = new Map(commande.filter((c) => c.type === COIL).map((c) => [nom(c), c]))
  const appareils = new Map(chaine.map((c) => [nom(c), c]))
  const wires: Planche['wires'] = []
  const W = (n: string, ...pts: Point[]) => { wires.push({ net: n, pts }) }
  const dots: Point[] = []
  const contacts: Contact[] = []
  const loads: Planche['loads'] = []
  const inputs: Entree[] = []
  const shapes: Planche['shapes'] = []
  const sansCondition: string[] = []
  /** Numéro du prochain fil intermédiaire d'une série. */
  let fil = 0

  const entree = (e: Entree, zone: [number, number, number, number]) => {
    const deja = inputs.find((i) => i.id === e.id)
    if (deja) deja.hits!.push(zone)
    else inputs.push({ ...e, hits: [zone] })
  }
  /** Le bouton, l'appareil ou la bobine qui actionne ce contact ; null si rien ne le commande. */
  function condition(c: Composant): string | null {
    const id = nom(c)
    if (bobines.has(id)) return id
    const appareil = appareils.get(id)
    if (appareil && (appareil.type === 'sectionneur' || appareil.type === 'disjoncteur-moteur')) return id
    return null
  }

  // --- Puissance, à gauche ---
  let basPuissance = 0
  if (chaine.length) {
    const X = [100, 150, 200]
    let y = 110
    let nets = ['up1', 'up2', 'up3']
    X.forEach((x, i) => W(nets[i]!, [x, 60], [x, y]))
    for (const [rang, c] of chaine.entries()) {
      const id = nom(c)
      const suite = [1, 2, 3].map((i) => `p${rang}_${i}`)
      shapes.push(T(70, y + 25, id, c.type === 'contacts-puissance' ? '#38bdf8' : c.type === 'relais-thermique' ? '#fb923c' : '#e2e8f0', 13, 'end', 700))
      if (c.type === 'relais-thermique') {
        shapes.push({ type: 'rect', x: 85, y, width: 130, height: 50, rx: 5, style: { fill: 'none', stroke: '#64748b', strokeWidth: 1.5, dash: '5 3' }, when: id, whenStyle: { stroke: '#f97316', dash: 'none', fill: 'rgba(249,115,22,0.14)' } })
        X.forEach((x, i) => {
          shapes.push({ type: 'rect', x: x - 7, y: y + 12, width: 14, height: 26, style: { fill: 'none', stroke: '#cbd5e1', strokeWidth: 1.8 } })
          W(nets[i]!, [x, y], [x, y + 25])
          W(suite[i]!, [x, y + 25], [x, y + 50])
          contacts.push({ x: 0, y1: 0, y2: 0, a: nets[i]!, b: suite[i]!, closed: '!_', cache: true })
        })
        entree({ id, kind: 'toggle', tone: 'fault', place: 'toolbar', label: `Défaut ${id}`, logOn: `${id} déclenché.`, logOff: `${id} réarmé.` }, [85, y, 130, 50])
      } else {
        const isole = c.type !== 'contacts-puissance'
        const ferme = isole ? id : bobines.has(id) ? id : null
        if (!ferme) return null
        const h = isole ? 30 : 60
        X.forEach((x, i) => contacts.push({ x, y1: y + 10, y2: y + 10 + h, a: nets[i]!, b: suite[i]!, closed: ferme }))
        X.forEach((x, i) => { W(nets[i]!, [x, y], [x, y + 10]); W(suite[i]!, [x, y + 10 + h], [x, y + h + 20]) })
        shapes.push({ type: 'line', x1: 80, y1: y + 10 + h / 2, x2: 200, y2: y + 10 + h / 2, style: { stroke: '#64748b', strokeWidth: 1.4, dash: '5 4' } })
        if (isole) entree({ id, kind: 'toggle', default: true, tone: 'main', place: 'header', label: id, onLabel: `${id} fermé`, offLabel: `${id} ouvert`, logOn: `${id} fermé.`, logOff: `${id} ouvert.` }, [60, y, 170, h + 20])
      }
      y += c.type === 'relais-thermique' ? 50 : c.type === 'contacts-puissance' ? 80 : 50
      X.forEach((x, i) => W(suite[i]!, [x, y], [x, y + 30]))
      y += 30
      nets = suite
    }
    const cy = y + 45
    W(nets[0]!, [100, y], [100, y + 6], [132, cy - 26])
    W(nets[1]!, [150, y], [150, cy - 32])
    W(nets[2]!, [200, y], [200, y + 6], [168, cy - 26])
    basPuissance = cy + 70
  }

  // --- Commande, à droite ---
  const gauche = chaine.length ? 420 : 140
  const haut = 105
  const bas = haut + Math.max(hauteur(tout.arbre), 2) * ETAGE

  /** Dessine un montage entre « y0 » et « y1 », à partir de la colonne « x ». Renvoie les nets d'arrivée et de départ. */
  function tracer(t: Arbre, x: number, y0: number, y1: number, entrant: string, sortant: string): boolean {
    if (t.sorte === 'parallele') {
      let colonne = x
      for (const f of t.fils) {
        if (!tracer(f, colonne, y0, y1, entrant, sortant)) return false
        colonne += largeur(f) * LARGEUR
      }
      const dernier = colonne - largeur(t.fils.at(-1)!) * LARGEUR
      W(entrant, [x, y0], [dernier, y0])
      W(sortant, [x, y1], [dernier, y1])
      return true
    }
    if (t.sorte === 'serie') {
      // La place en trop va au-dessus de la bobine ou du voyant : ils restent alignés en bas.
      const libre = y1 - y0 - hauteur(t) * ETAGE
      let y = y0
      let avant = entrant
      for (const [i, f] of t.fils.entries()) {
        const dernier = i === t.fils.length - 1
        const fin = y + hauteur(f) * ETAGE + (dernier ? libre : 0)
        const apres = dernier ? sortant : `j${fil++}`
        if (!tracer(f, x, y, fin, avant, apres)) return false
        y = fin
        avant = apres
      }
      return true
    }
    const c = t.c
    const id = nom(c)
    if (CHARGES.includes(c.type)) {
      const yc = y1 - ETAGE + 16
      W(entrant, [x, y0], [x, yc])
      W(sortant, [x, yc + 28], [x, y1])
      if (c.type === COIL) {
        loads.push({ id, a: entrant, b: sortant, draw: { kind: 'coil', x: x - 18, y: yc, w: 36, h: 26, color: '#38bdf8', onFill: '#065f46', onStroke: '#4ade80', label: id }, logOn: `${id} enclenché.`, logOff: `${id} déclenché.` })
      } else {
        loads.push({ id, a: entrant, b: sortant, draw: { kind: 'lamp', cx: x, cy: yc + 14, color: /d[ée]faut/i.test(c.proprietes.valeur ?? '') ? '#f97316' : '#22c55e' } })
        shapes.push(T(x + 22, yc + 18, id, '#e2e8f0', 13, 'start', 700), T(x + 22, yc + 32, c.proprietes.valeur ?? '', '#64748b', 10, 'start', 500))
      }
      return true
    }
    const [y2, y3] = [y0 + 16, y0 + 46]
    const sensDirect = t.haut === racineDe(c)
    const [n1, n2] = BORNES[c.type]!
    W(entrant, [x, y0], [x, y2])
    W(sortant, [x, y3], [x, y1])
    shapes.push(T(x + 14, y2 + 19, id, '#e2e8f0', 13, 'start', 700), T(x - 8, y2 + 2, sensDirect ? n1 : n2, '#94a3b8', 10, 'end'), T(x - 8, y3 + 4, sensDirect ? n2 : n1, '#94a3b8', 10, 'end'))
    const base = { x, y1: y2, y2: y3, a: entrant, b: sortant }
    const zone: [number, number, number, number] = [x - 36, y2 - 6, 76, 42]
    if (c.type === 'bp-no' || c.type === 'bp-nf' || c.type === 'arret-urgence') {
      const nc = c.type !== 'bp-no'
      const urgence = c.type === 'arret-urgence'
      contacts.push({ ...base, closed: nc ? `!${id}` : id, nc, push: nc ? '#f87171' : '#4ade80' })
      entree({ id, kind: 'hold', verrouille: urgence, tone: nc ? 'stop' : 'start', label: urgence ? `Arrêt d’urgence ${id}` : `${c.proprietes.valeur || (nc ? 'Arrêt' : 'Marche')} ${id}`, logOn: urgence ? `Arrêt d’urgence ${id} enfoncé.` : `${id} actionné.`, logOff: urgence ? `${id} déverrouillé.` : undefined }, zone)
    } else if (c.type === 'contact-thermique' || c.type === 'contact-thermique-no') {
      if (appareils.get(id)?.type !== 'relais-thermique') sansCondition.push(id)
      const nc = c.type === 'contact-thermique'
      contacts.push({ ...base, closed: nc ? `!${id}` : id, nc, push: undefined })
      entree({ id, kind: 'toggle', tone: 'fault', place: 'toolbar', label: `Défaut ${id}`, logOn: `${id} déclenché.`, logOff: `${id} réarmé.` }, zone)
    } else if (c.type === 'fusible') {
      shapes.push(...fuse(x, y2, 30))
      contacts.push({ ...base, x: 0, y1: 0, y2: 0, closed: '!_', cache: true })
    } else {
      const quoi = condition(c)
      if (!quoi) return false
      const nc = c.type === 'contact-nf'
      contacts.push({ ...base, closed: nc ? `!${quoi}` : quoi, nc })
    }
    return true
  }
  const racineDe = (c: Composant) => net(c, BORNES[c.type]![0])

  if (!tracer(tout.arbre, gauche, haut, bas, 'ctrl', 'n0') || sansCondition.length) return null
  const droite = gauche + (largeur(tout.arbre) - 1) * LARGEUR
  // Rails d'alimentation.
  if (chaine.length) {
    const xp = [100, 150, 200][numeroPhase]!
    W(`up${numeroPhase + 1}`, [xp, 85], [gauche, 85])
    dots.push([xp, 85])
  } else {
    W(`up${numeroPhase + 1}`, [gauche, 60], [gauche, 85])
    shapes.push(T(gauche, 52, PHASES[numeroPhase]!.b, PHASES[numeroPhase]!.color, 12, 'middle', 700))
  }
  contacts.push({ x: 0, y1: 0, y2: 0, a: `up${numeroPhase + 1}`, b: 'ctrl', closed: '!_', cache: true })
  W('ctrl', [gauche, 85], [gauche, haut])
  W('n0', [gauche, bas], [gauche, bas + 20], [droite + 40, bas + 20])
  shapes.push(T(droite + 48, bas + 24, 'N', '#a78bfa', 12, 'start', 700))
  // Un point à chaque dérivation : une extrémité de fil posée sur un troisième.
  const bouts = new Map<string, number>()
  for (const w of wires) for (const p of [w.pts[0]!, w.pts.at(-1)!]) bouts.set(p.join(), (bouts.get(p.join()) ?? 0) + 1)
  for (const [p, n] of bouts) if (n >= 3) dots.push(p.split(',').map(Number) as Point)

  const fond = Math.max(bas + 70, basPuissance)
  const large = Math.max(droite + 110, 520)
  if (chaine.length) {
    PHASES.forEach((p, i) => shapes.push(T(100 + 50 * i, 54, p.b, p.color, 12, 'middle', 700)))
    shapes.push({ ...T(150, 36, `PUISSANCE ${reseau[0]!.proprietes.valeur || '3 × 400 V'}`, '#64748b', 11, 'middle', 700), layer: 'under' })
    shapes.push({ type: 'line', x1: 300, y1: 62, x2: 300, y2: fond - 20, style: { stroke: '#1e293b', dash: '4 4' }, layer: 'under' })
  }
  shapes.push({ ...T((gauche + droite) / 2 + 20, 36, 'COMMANDE & SIGNALISATION', '#64748b', 11, 'middle', 700), layer: 'under' })

  const moteur = moteurs[0]
  const idMoteur = moteur ? nom(moteur) : ''
  return {
    id: 'auto',
    name: titre,
    description: 'Dessin automatique à partir de ton schéma : touche un appareil pour le manœuvrer.',
    hint: inputs.map((e) => e.label).join(' • '),
    viewBox: [40, 20, large - 40, fond - 20],
    legend: [
      ...(chaine.length ? PHASES.map((p) => ({ color: p.color, label: `Phase ${p.b}` })) : [{ color: PHASES[numeroPhase]!.color, label: `Phase ${PHASES[numeroPhase]!.b}` }]),
      { color: '#a78bfa', label: 'Neutre' }, { color: '#22c55e', label: 'Courant dans bobine / voyant' },
    ],
    notes: [
      ...doc.annotations.map((a) => a.texte),
      'Avant toute intervention : consignation et VAT (NF C 18-510) par une personne habilitée. On ne contourne jamais une sécurité.',
    ],
    sources: [
      ...PHASES.map((p, i) => ({ id: p.b, net: `up${i + 1}`, color: p.color, phase: i + 1, label: p.b })).filter((_, i) => chaine.length || i === numeroPhase),
      { id: 'N', net: 'n0', color: '#a78bfa', label: 'Neutre' },
    ],
    wires, dots, contacts, loads,
    motors: moteur ? [{ id: idMoteur, cx: 150, cy: basPuissance - 70, r: 32, u: `p${chaine.length - 1}_1`, v: `p${chaine.length - 1}_2`, w: `p${chaine.length - 1}_3`, label: 'M3~', labels: { fwd: 'EN MARCHE', rev: 'EN MARCHE (sens inverse)', stop: 'ARRÊT', short: 'COURT-CIRCUIT' } }] : [],
    etats: [...(moteur ? [{ when: idMoteur, texte: 'Moteur en marche', ton: 'marche' as const }] : []), { texte: moteur ? 'Moteur à l’arrêt' : 'Sous tension', ton: 'attente' as const }],
    voyants: [
      ...(moteur ? [{ titre: `Moteur ${idMoteur}`, when: idMoteur, oui: 'En marche', non: 'À l’arrêt' }] : []),
      ...loads.map((c) => (c.draw?.kind === 'coil' ? { titre: `Bobine ${c.id}`, when: c.id, oui: 'Enclenchée', non: 'Au repos' } : { titre: `Voyant ${c.id}`, when: c.id, oui: 'Allumé', non: 'Éteint' })),
    ],
    inputs, shapes, tips: [],
  }
}

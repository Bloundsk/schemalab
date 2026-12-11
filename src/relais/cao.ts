// Fichiers DWG / DXF : lus sur l'appareil, rendus en image (SVG) et textes extraits. Rien ne quitte l'appareil.
import type { DwgDatabase } from '@mlightcad/libredwg-web'

export interface RenduCao {
  svg: string
  /** Repères et étiquettes lus dans le dessin : ils sont joints au colis pour aider Claude. */
  textes: string[]
  /** Nombre d'éléments dessinés (0 = rien de lisible). */
  elements: number
}

interface Pt {
  x: number
  y: number
}
type Entite = { type: string } & Record<string, unknown>

const MAX_ELEMENTS = 60_000

/** Retire les codes de mise en forme d'un texte MTEXT (\P, {\fArial;…}, \C1; …). */
export function nettoyerTexte(brut: string): string {
  return brut
    .replace(/\\P/gi, ' ')
    .replace(/\\[ACFHQTWfhqtwc][^;]*;/g, '')
    .replace(/\\[LlOoKk~]/g, '')
    .replace(/[{}]/g, '')
    .replace(/\\U\+([0-9A-Fa-f]{4})/g, (_m, h: string) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\s+/g, ' ')
    .trim()
}

const nombre = (v: unknown, defaut = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : defaut)
const point = (v: unknown): Pt => ({ x: nombre((v as Pt | undefined)?.x), y: nombre((v as Pt | undefined)?.y) })
const echapper = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Transformation : échelle, rotation (radians), translation. */
interface Transfo {
  ex: number
  ey: number
  angle: number
  tx: number
  ty: number
}
const IDENTITE: Transfo = { ex: 1, ey: 1, angle: 0, tx: 0, ty: 0 }
function appliquer(t: Transfo, p: Pt): Pt {
  const x = p.x * t.ex
  const y = p.y * t.ey
  const c = Math.cos(t.angle)
  const s = Math.sin(t.angle)
  return { x: x * c - y * s + t.tx, y: x * s + y * c + t.ty }
}
function composer(parent: Transfo, enfant: Transfo): Transfo {
  const o = appliquer(parent, { x: enfant.tx, y: enfant.ty })
  return { ex: parent.ex * enfant.ex, ey: parent.ey * enfant.ey, angle: parent.angle + enfant.angle, tx: o.x, ty: o.y }
}

/** Radians, sauf si les valeurs ont l'air d'être en degrés. */
const enRadians = (a: number) => (Math.abs(a) > 2 * Math.PI + 1e-6 ? (a * Math.PI) / 180 : a)

/** Points d'un arc de cercle, de a0 à a1 (sens trigonométrique). */
function arc(c: Pt, r: number, a0: number, a1: number): Pt[] {
  let fin = a1
  while (fin <= a0) fin += 2 * Math.PI
  const n = Math.max(8, Math.ceil(((fin - a0) / (2 * Math.PI)) * 48))
  return Array.from({ length: n + 1 }, (_, i) => ({ x: c.x + r * Math.cos(a0 + ((fin - a0) * i) / n), y: c.y + r * Math.sin(a0 + ((fin - a0) * i) / n) }))
}

/** Segment avec « bulge » (arc de polyligne) : points intermédiaires. */
function segmentBulge(p: Pt, q: Pt, bulge: number): Pt[] {
  if (!bulge) return [p, q]
  const theta = 4 * Math.atan(bulge)
  const corde = Math.hypot(q.x - p.x, q.y - p.y)
  if (corde === 0) return [p, q]
  const r = corde / (2 * Math.sin(theta / 2))
  const milieu = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }
  const h = r * Math.cos(theta / 2)
  const dx = (q.x - p.x) / corde
  const dy = (q.y - p.y) / corde
  const centre = { x: milieu.x - dy * h, y: milieu.y + dx * h }
  const a0 = Math.atan2(p.y - centre.y, p.x - centre.x)
  const n = Math.max(4, Math.ceil(Math.abs(theta) / (Math.PI / 12)))
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + (theta * i) / n
    return { x: centre.x + Math.abs(r) * Math.cos(a), y: centre.y + Math.abs(r) * Math.sin(a) }
  })
}

type Trace = { t: 'ligne'; pts: Pt[] } | { t: 'texte'; p: Pt; texte: string; hauteur: number; angle: number }

/** Met à plat les entités (blocs dépliés) en traits et textes. Pure : testable sans fichier. */
export function aplatir(db: Pick<DwgDatabase, 'entities' | 'tables'>): Trace[] {
  const blocs = new Map<string, Entite[]>()
  for (const b of db.tables?.BLOCK_RECORD?.entries ?? []) blocs.set(b.name, (b.entities ?? []) as unknown as Entite[])
  const traces: Trace[] = []

  function visiter(entites: Entite[], t: Transfo, profondeur: number) {
    for (const e of entites) {
      if (traces.length > MAX_ELEMENTS) return
      switch (e.type) {
        case 'LINE':
          traces.push({ t: 'ligne', pts: [appliquer(t, point(e['startPoint'])), appliquer(t, point(e['endPoint']))] })
          break
        case 'LWPOLYLINE':
        case 'POLYLINE': {
          const sommets = ((e['vertices'] as (Pt & { bulge?: number })[] | undefined) ?? []).map((v) => ({ ...point(v), bulge: nombre(v.bulge) }))
          const ferme = (nombre(e['flag']) & 1) === 1
          const pts: Pt[] = []
          const n = ferme ? sommets.length : sommets.length - 1
          for (let i = 0; i < n; i++) {
            const a = sommets[i]!
            const b = sommets[(i + 1) % sommets.length]!
            pts.push(...segmentBulge(a, b, a.bulge).map((p) => appliquer(t, p)))
          }
          if (pts.length > 1) traces.push({ t: 'ligne', pts })
          break
        }
        case 'CIRCLE':
          traces.push({ t: 'ligne', pts: arc(point(e['center']), nombre(e['radius']), 0, 2 * Math.PI).map((p) => appliquer(t, p)) })
          break
        case 'ARC':
          traces.push({
            t: 'ligne',
            pts: arc(point(e['center']), nombre(e['radius']), enRadians(nombre(e['startAngle'])), enRadians(nombre(e['endAngle']))).map((p) => appliquer(t, p)),
          })
          break
        case 'TEXT':
        case 'MTEXT':
        case 'ATTRIB':
        case 'ATTDEF': {
          const texte = nettoyerTexte(String(e['text'] ?? ''))
          if (!texte) break
          const origine = point(e['insertionPoint'] ?? e['startPoint'])
          traces.push({ t: 'texte', p: appliquer(t, origine), texte, hauteur: Math.max(nombre(e['textHeight'], 2.5) * Math.abs(t.ex), 0.01), angle: t.angle + enRadians(nombre(e['rotation'])) })
          break
        }
        case 'INSERT': {
          const contenu = blocs.get(String(e['name']))
          if (contenu && profondeur < 5)
            visiter(contenu, composer(t, { ex: nombre(e['xScale'], 1), ey: nombre(e['yScale'], 1), angle: enRadians(nombre(e['rotation'])), ...(() => { const p = point(e['insertionPoint']); return { tx: p.x, ty: p.y } })() }), profondeur + 1)
          for (const a of (e['attribs'] as Entite[] | undefined) ?? []) visiter([{ ...a, type: 'ATTRIB' }], t, profondeur + 1)
          break
        }
        default:
          break
      }
    }
  }
  visiter(db.entities as unknown as Entite[], IDENTITE, 0)
  return traces
}

/** Dessin en SVG (axe Y vers le haut comme en CAO), fond blanc, traits noirs. */
export function rendre(db: Pick<DwgDatabase, 'entities' | 'tables'>): RenduCao {
  const traces = aplatir(db)
  const textes: string[] = []
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  const voir = (p: Pt) => {
    minX = Math.min(minX, p.x)
    minY = Math.min(minY, p.y)
    maxX = Math.max(maxX, p.x)
    maxY = Math.max(maxY, p.y)
  }
  for (const t of traces) {
    if (t.t === 'ligne') t.pts.forEach(voir)
    else {
      voir(t.p)
      voir({ x: t.p.x + t.texte.length * t.hauteur * 0.6, y: t.p.y + t.hauteur })
      if (!textes.includes(t.texte)) textes.push(t.texte)
    }
  }
  if (!traces.length || !Number.isFinite(minX)) return { svg: '', textes: [], elements: 0 }
  const largeur = Math.max(maxX - minX, 1e-6)
  const hauteur = Math.max(maxY - minY, 1e-6)
  const marge = Math.max(largeur, hauteur) * 0.03
  const epaisseur = Math.max(largeur, hauteur) / 900
  const corps = traces
    .map((t) => {
      if (t.t === 'ligne') return `<polyline points="${t.pts.map((p) => `${p.x.toFixed(3)},${(-p.y).toFixed(3)}`).join(' ')}"/>`
      const rot = t.angle ? ` transform="rotate(${((-t.angle * 180) / Math.PI).toFixed(2)} ${t.p.x.toFixed(3)} ${(-t.p.y).toFixed(3)})"` : ''
      return `<text x="${t.p.x.toFixed(3)}" y="${(-t.p.y).toFixed(3)}" font-size="${t.hauteur.toFixed(3)}"${rot} fill="#000" stroke="none">${echapper(t.texte)}</text>`
    })
    .join('')
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${(minX - marge).toFixed(3)} ${(-maxY - marge).toFixed(3)} ${(largeur + 2 * marge).toFixed(3)} ${(hauteur + 2 * marge).toFixed(3)}">` +
    `<rect x="${(minX - marge).toFixed(3)}" y="${(-maxY - marge).toFixed(3)}" width="${(largeur + 2 * marge).toFixed(3)}" height="${(hauteur + 2 * marge).toFixed(3)}" fill="#fff"/>` +
    `<g fill="none" stroke="#000" stroke-width="${epaisseur.toFixed(4)}" font-family="sans-serif">${corps}</g></svg>`
  return { svg, textes, elements: traces.length }
}

/** Lit un fichier .dwg ou .dxf. Le moteur de lecture (WebAssembly) n'est chargé qu'à la première utilisation. */
export async function lireCao(fichier: File): Promise<RenduCao> {
  const { createModule, Dwg_File_Type, LibreDwg } = await import('@mlightcad/libredwg-web')
  const { default: adresseWasm } = await import('../../node_modules/@mlightcad/libredwg-web/wasm/libredwg-web.wasm?url')
  const libredwg = LibreDwg.createByWasmInstance(await createModule({ locateFile: () => adresseWasm }))
  const type = /\.dxf$/i.test(fichier.name) ? Dwg_File_Type.DXF : Dwg_File_Type.DWG
  const contenu = type === Dwg_File_Type.DXF ? await fichier.text() : await fichier.arrayBuffer()
  const donnees = libredwg.dwg_read_data(contenu, type)
  if (donnees === undefined) throw new Error('Ce fichier de CAO ne peut pas être lu. Essayez de l’enregistrer en DXF, ou d’en faire un PDF.')
  try {
    const rendu = rendre(libredwg.convert(donnees))
    if (!rendu.elements) throw new Error('Ce fichier de CAO ne contient rien de lisible dans son espace principal.')
    return rendu
  } finally {
    libredwg.dwg_free(donnees)
  }
}

// Prépare les images du colis, sur l'appareil : photo, capture, PDF (une image par page) ou fichier de CAO.
import { lireCao } from './cao.ts'

export interface ImageColis {
  nom: string
  blob: Blob
  largeur: number
  hauteur: number
  /** Adresse locale pour l'afficher ; à libérer avec URL.revokeObjectURL. */
  url: string
}

export interface Preparation {
  images: ImageColis[]
  /** Textes lus dans un fichier de CAO. */
  textes: string[]
  /** Avertissements à montrer (pages ignorées, image réduite…). */
  avis: string[]
}

export const COTE_MAX = 2000
export const PAGES_MAX = 8
const PDF_COTE = 1800

const sansExtension = (nom: string) => nom.replace(/\.[^.]+$/, '') || 'image'

export function genre(f: File): 'pdf' | 'cao' | 'image' | 'inconnu' {
  if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) return 'pdf'
  if (/\.(dwg|dxf)$/i.test(f.name)) return 'cao'
  if (f.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(f.name)) return 'image'
  return 'inconnu'
}

function canevas(l: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(l))
  c.height = Math.max(1, Math.round(h))
  return c
}

function versBlob(c: HTMLCanvasElement, type: 'image/jpeg' | 'image/png'): Promise<Blob> {
  return new Promise((ok, ko) => c.toBlob((b) => (b ? ok(b) : ko(new Error('Impossible de préparer l’image.'))), type, 0.88))
}

async function image(c: HTMLCanvasElement, nom: string, type: 'image/jpeg' | 'image/png' = 'image/jpeg'): Promise<ImageColis> {
  const blob = await versBlob(c, type)
  return { nom: `${nom}.${type === 'image/png' ? 'png' : 'jpg'}`, blob, largeur: c.width, hauteur: c.height, url: URL.createObjectURL(blob) }
}

/** Réduit une photo à COTE_MAX pixels et la remet à l'endroit (l'orientation de l'appareil photo est appliquée). */
async function depuisImage(f: File, avis: string[]): Promise<ImageColis> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(f, { imageOrientation: 'from-image' })
  } catch {
    throw new Error(`« ${f.name} » n’a pas pu être lue. Essayez une photo ou une capture au format JPEG ou PNG.`)
  }
  const echelle = Math.min(1, COTE_MAX / Math.max(bitmap.width, bitmap.height))
  const c = canevas(bitmap.width * echelle, bitmap.height * echelle)
  const g = c.getContext('2d')!
  g.fillStyle = '#fff'
  g.fillRect(0, 0, c.width, c.height)
  g.drawImage(bitmap, 0, 0, c.width, c.height)
  bitmap.close()
  if (echelle < 1) avis.push(`« ${f.name} » a été réduite à ${c.width}×${c.height} pixels pour l’envoi.`)
  return image(c, sansExtension(f.name))
}

async function depuisPdf(f: File, avis: string[]): Promise<ImageColis[]> {
  const pdfjs = await import('pdfjs-dist')
  const { default: travailleur } = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = travailleur
  let pdf
  try {
    pdf = await pdfjs.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise
  } catch (e) {
    if (e instanceof pdfjs.PasswordException) throw new Error(`« ${f.name} » est protégé par un mot de passe.`)
    throw new Error(`« ${f.name} » n’est pas un PDF lisible.`)
  }
  const n = Math.min(pdf.numPages, PAGES_MAX)
  if (pdf.numPages > n) avis.push(`« ${f.name} » a ${pdf.numPages} pages : seules les ${n} premières sont préparées. Envoyez les suivantes dans un second import.`)
  const sortie: ImageColis[] = []
  for (let i = 1; i <= n; i++) {
    const page = await pdf.getPage(i)
    const base = page.getViewport({ scale: 1 })
    const vue = page.getViewport({ scale: PDF_COTE / Math.max(base.width, base.height) })
    const c = canevas(vue.width, vue.height)
    await page.render({ canvas: c, viewport: vue, background: '#ffffff' }).promise
    sortie.push(await image(c, `${sansExtension(f.name)}-page${i}`))
  }
  await pdf.cleanup()
  return sortie
}

async function depuisCao(f: File): Promise<{ image: ImageColis; textes: string[] }> {
  const rendu = await lireCao(f)
  const url = URL.createObjectURL(new Blob([rendu.svg], { type: 'image/svg+xml' }))
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const ratio = img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 1.4
    const l = ratio >= 1 ? COTE_MAX : COTE_MAX * ratio
    const c = canevas(l, l / ratio)
    const g = c.getContext('2d')!
    g.fillStyle = '#fff'
    g.fillRect(0, 0, c.width, c.height)
    g.drawImage(img, 0, 0, c.width, c.height)
    return { image: await image(c, sansExtension(f.name), 'image/png'), textes: rendu.textes }
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Prépare tous les fichiers choisis. Une erreur sur un fichier est expliquée en français et n'empêche pas les autres. */
export async function preparer(fichiers: File[]): Promise<Preparation & { erreurs: string[] }> {
  const prep: Preparation & { erreurs: string[] } = { images: [], textes: [], avis: [], erreurs: [] }
  for (const f of fichiers) {
    try {
      switch (genre(f)) {
        case 'pdf':
          prep.images.push(...(await depuisPdf(f, prep.avis)))
          break
        case 'cao': {
          const r = await depuisCao(f)
          prep.images.push(r.image)
          prep.textes.push(...r.textes.filter((t) => !prep.textes.includes(t)))
          break
        }
        case 'image':
          prep.images.push(await depuisImage(f, prep.avis))
          break
        default:
          prep.erreurs.push(`« ${f.name} » : format non pris en charge. Choisissez une photo, une capture, un PDF, un fichier DWG ou DXF.`)
      }
    } catch (e) {
      prep.erreurs.push(e instanceof Error ? e.message : `« ${f.name} » n’a pas pu être préparé.`)
    }
  }
  if (prep.images.length > PAGES_MAX) {
    for (const i of prep.images.splice(PAGES_MAX)) URL.revokeObjectURL(i.url)
    prep.avis.push(`Seules les ${PAGES_MAX} premières images sont gardées.`)
  }
  return prep
}

export const liberer = (images: ImageColis[]) => images.forEach((i) => URL.revokeObjectURL(i.url))

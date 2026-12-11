import { expect, test, type Page } from '@playwright/test'

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
const PDF = Buffer.from(
  '%PDF-1.1\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 100]>>endobj\ntrailer<</Root 1 0 R>>\n',
)
const DXF = ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1015', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES', '0', 'LINE', '5', 'A0', '100', 'AcDbEntity', '8', '0', '100', 'AcDbLine', '10', '0.0', '20', '0.0', '30', '0.0', '11', '100.0', '21', '50.0', '31', '0.0', '0', 'TEXT', '5', 'A1', '100', 'AcDbEntity', '8', '0', '100', 'AcDbText', '10', '10.0', '20', '10.0', '30', '0.0', '40', '5.0', '1', '-Q1', '100', 'AcDbText', '0', 'ENDSEC', '0', 'EOF', ''].join('\n')

const REPONSE = {
  format: 'schemalab-import',
  contenu: 'schema',
  domaine: 'electrique',
  titre: 'Départ moteur',
  composants: [
    { id: 'c1', type: 'fusible', repere: '-F1', confiance: 0.95, zone: { page: 1, x: 0.1, y: 0.2, l: 0.2, h: 0.2 } },
    { id: 'c2', type: 'moteur', repere: '-M1', confiance: 0.4 },
  ],
  liaisons: [{ de: { composant: 'c1', broche: '2' }, vers: { composant: 'c2', broche: 'U1' }, confiance: 0.9 }],
}
const enBloc = (o: unknown) => 'Voici le résultat :\n```json\n' + JSON.stringify(o, null, 2) + '\n```'

async function connecter(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Connexion' })).toBeVisible()
  await page.evaluate(
    () =>
      new Promise<void>((fin, echec) => {
        const ouverture = indexedDB.open('schemalab')
        ouverture.onerror = () => echec(ouverture.error)
        ouverture.onsuccess = () => {
          const base = ouverture.result
          const t = base.transaction('moi', 'readwrite')
          t.objectStore('moi').put({ cle: 'moi', id: 'u1', email: 'test@exemple.fr', role: 'membre' })
          t.oncomplete = () => {
            base.close()
            fin()
          }
        }
      }),
  )
  await page.reload()
}

async function ouvrirImport(page: Page) {
  await connecter(page)
  await page.getByRole('button', { name: 'Importer une photo ou un PDF' }).click()
  await expect(page.getByRole('heading', { name: 'Importer avec Claude' })).toBeVisible()
}

const choisir = (page: Page, nom: string, mimeType: string, buffer: Buffer) =>
  page.getByLabel('Choisir un fichier').setInputFiles({ name: nom, mimeType, buffer })

test('une photo, la réponse de Claude, la vérification puis l’enregistrement', async ({ page }) => {
  await ouvrirImport(page)
  await choisir(page, 'plan.png', 'image/png', PNG)
  await expect(page.getByAltText('Image 1')).toBeVisible()

  await page.getByLabel('Réponse de Claude').fill(enBloc(REPONSE))
  await page.getByRole('button', { name: 'Vérifier la réponse' }).click()
  await expect(page.getByRole('heading', { name: 'Vérifier l’import' })).toBeVisible()
  await expect(page.getByText('Rien n’est enregistré tant que vous n’avez pas validé')).toBeVisible()

  // Le composant peu sûr est signalé, l'autre non.
  const elements = page.locator('.element[data-douteux]')
  await expect(elements.nth(0)).toHaveAttribute('data-douteux', 'false')
  await expect(elements.nth(1)).toHaveAttribute('data-douteux', 'true')
  // Voir l'élément sur l'image d'origine.
  await page.getByRole('button', { name: 'Voir sur l’image' }).click()
  await expect(page.getByLabel('Zone sur l’image d’origine')).toBeVisible()

  // Une correction fait disparaître le problème : on change le type d'un composant en type inconnu puis on le corrige.
  await page.getByLabel('Type de c2').selectOption('')
  await expect(page.getByText('Type inconnu « moteur »')).toBeVisible()
  await page.getByLabel('Type de c2').selectOption('moteur')
  await expect(page.getByText('Type inconnu')).toHaveCount(0)

  // Rien n'est enregistré avant validation.
  await page.getByLabel('Nom du projet').fill('Départ moteur importé')
  await page.getByRole('button', { name: 'Valider et enregistrer le projet' }).click()
  await expect(page.locator('.titre strong')).toHaveText('Départ moteur importé')
  await expect(page.locator('.composant')).toHaveCount(2)
})

test('rien n’est enregistré si on quitte avant de valider', async ({ page }) => {
  await ouvrirImport(page)
  await page.getByLabel('Réponse de Claude').fill(enBloc(REPONSE))
  await page.getByRole('button', { name: 'Vérifier la réponse' }).click()
  await expect(page.getByRole('heading', { name: 'Vérifier l’import' })).toBeVisible()
  await page.goto('/')
  await expect(page.getByText('Aucun projet pour l’instant')).toBeVisible()
})

test('une mauvaise réponse est expliquée en français', async ({ page }) => {
  await ouvrirImport(page)
  const zone = page.getByLabel('Réponse de Claude')
  await zone.fill('Désolé, je ne peux pas lire cette image.')
  await page.getByRole('button', { name: 'Vérifier la réponse' }).click()
  await expect(page.getByRole('alert')).toContainText('Je ne trouve pas de bloc de données')
  await zone.fill('```json\n{"domaine": "electrique", "composants": [{"id": "c1"\n')
  await page.getByRole('button', { name: 'Vérifier la réponse' }).click()
  await expect(page.getByRole('alert')).toContainText('coupé')
  await zone.fill(enBloc({ domaine: 'mecanique' }))
  await page.getByRole('button', { name: 'Vérifier la réponse' }).click()
  await expect(page.getByRole('alert')).toContainText('ne suit pas le format demandé')
})

test('un programme d’automate importé devient un projet Automate', async ({ page }) => {
  await ouvrirImport(page)
  await page.getByLabel('Que contient l’image ?').selectOption('programme')
  const reponse = {
    format: 'schemalab-import',
    contenu: 'programme',
    domaine: 'automate',
    titre: 'Marche/arrêt',
    programme: {
      langage: 'ladder',
      modele: 'siemens',
      entreesSorties: [
        { adresse: 'I0.0', sens: 'entree', commentaire: 'Marche' },
        { adresse: 'Q0.0', sens: 'sortie', commentaire: 'Moteur' },
      ],
      reseaux: [{ id: 'r1', logique: [{ id: 'k1', t: 'contact', variable: 'I0.0' }], sorties: [{ id: 's1', t: 'bobine', variable: 'Q0.0' }] }],
    },
  }
  await page.getByLabel('Réponse de Claude').fill(enBloc(reponse))
  await page.getByRole('button', { name: 'Vérifier la réponse' }).click()
  await expect(page.getByText('Ladder (schéma à contacts) — 2 entrée(s)/sortie(s), 1 réseau(x)')).toBeVisible()
  await page.getByRole('button', { name: 'Valider et enregistrer le projet' }).click()
  await expect(page.locator('.titre strong')).toHaveText('Marche/arrêt')
  await expect(page.getByText('I0.0').first()).toBeVisible()
})

test('les consignes contiennent les règles de sécurité et l’aide est lisible', async ({ page }) => {
  await ouvrirImport(page)
  await page.getByText('Voir les consignes envoyées').click()
  const consignes = await page.getByLabel('Consignes pour Claude').inputValue()
  expect(consignes).toContain('Ne propose jamais de shunter, forcer ou contourner une sécurité')
  expect(consignes).toContain('seulement indicatif')
  expect(consignes).toContain('UNIQUEMENT par un seul bloc de code')
  await page.getByText('Sur un téléphone Android').click()
  await expect(page.getByText('Touchez Prendre une photo')).toBeVisible()
  await page.getByText('Sur un ordinateur').click()
  await expect(page.getByText('claude.ai dans un nouvel onglet')).toBeVisible()
})

test('un PDF est converti en images sur l’appareil', async ({ page }) => {
  await ouvrirImport(page)
  await choisir(page, 'plan.pdf', 'application/pdf', PDF)
  await expect(page.getByAltText('Image 1')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText('plan-page1.jpg')).toBeVisible()
})

test('un fichier DXF est lu localement : image et textes', async ({ page }) => {
  await ouvrirImport(page)
  await choisir(page, 'plan.dxf', 'application/octet-stream', Buffer.from(DXF))
  await expect(page.getByAltText('Image 1')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText('1 texte(s) lus dans le fichier de CAO')).toBeVisible()
  await page.getByText('Voir les consignes envoyées').click()
  expect(await page.getByLabel('Consignes pour Claude').inputValue()).toContain('-Q1')
})

test('un format inconnu est refusé avec un message clair', async ({ page }) => {
  await ouvrirImport(page)
  await choisir(page, 'notes.txt', 'text/plain', Buffer.from('bonjour'))
  await expect(page.getByRole('alert')).toContainText('format non pris en charge')
})

test('l’import ne contacte aucun service d’IA', async ({ page }) => {
  const hotes = new Set<string>()
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) hotes.add(new URL(r.url()).hostname)
  })
  await ouvrirImport(page)
  await choisir(page, 'plan.png', 'image/png', PNG)
  await page.getByLabel('Réponse de Claude').fill(enBloc(REPONSE))
  await page.getByRole('button', { name: 'Vérifier la réponse' }).click()
  await expect(page.getByRole('heading', { name: 'Vérifier l’import' })).toBeVisible()
  expect([...hotes].filter((h) => h !== 'localhost')).toEqual([])
})

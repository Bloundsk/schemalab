import { expect, test, type Page } from '@playwright/test'
import { horsPlanche } from './horsPlanche.ts'

/** Ouvre l'appli déjà connectée, sans réseau ni serveur : tout reste sur l'appareil. */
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
  await expect(page.getByRole('heading', { name: 'Mes projets' })).toBeVisible()
}

async function ouvrir(page: Page, exemple: RegExp) {
  await connecter(page)
  await page.getByRole('button', { name: exemple }).click()
  await expect(page.getByRole('note')).toContainText('Simulation simplifiée — ne remplace pas un calcul ni la vérification par un professionnel')
}
const etat = (page: Page, adresse: string, vrai: boolean) => page.getByRole('img', { name: `${adresse} : ${vrai ? 'vrai' : 'faux'}` })

test('Ladder : toucher Marche allume la sortie, Arrêt la coupe, le journal raconte', async ({ page }) => {
  await ouvrir(page, /^Marche\/arrêt en Ladder/)
  await expect(page.getByRole('note')).toContainText('ne le contourne, ne le force et ne le shunte jamais')
  await expect(page.locator('[data-element]').first()).toBeVisible()
  await page.getByRole('button', { name: 'Entrée I0.1' }).click() // l'arrêt NF est vrai au repos
  await page.getByRole('button', { name: 'Entrée I0.0' }).click()
  await expect(etat(page, 'Q0.0', true)).toBeVisible()
  await expect(page.getByText('L’automate active la sortie Q0.0')).toBeAttached()
  await page.getByRole('button', { name: 'Entrée I0.0' }).click()
  await expect(etat(page, 'Q0.0', true)).toBeVisible() // le maintien garde le moteur
  await page.getByRole('button', { name: '+ 1 s' }).click()
  await page.getByRole('button', { name: 'Pause' }).click()
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: '+ 1 s' }).click()
  await expect(etat(page, 'Q0.1', true)).toBeVisible()
  await page.getByRole('button', { name: 'Entrée I0.1' }).click()
  await page.getByRole('button', { name: 'Un cycle' }).click()
  await expect(etat(page, 'Q0.0', false)).toBeVisible()
  await page.screenshot({ path: 'test-results/automate-ladder.png' })
})

test('Ladder : modifier un contact et ajouter un réseau', async ({ page }) => {
  await ouvrir(page, /^Marche\/arrêt en Ladder/)
  await page.getByRole('button', { name: 'Pause' }).click()
  await page.locator('[data-element="c2"]').click()
  await expect(page.getByLabel('Variable du contact')).toHaveValue('I0.0')
  await page.getByLabel('Type de contact').selectOption('nf')
  await page.getByRole('button', { name: 'Fermer' }).first().click()
  await page.getByRole('button', { name: '+ Réseau' }).click()
  await expect(page.getByRole('region', { name: 'Réseau 4' })).toBeVisible()
  await page.getByRole('button', { name: 'Annuler' }).click()
  await expect(page.getByRole('region', { name: 'Réseau 4' })).toHaveCount(0)
})

test('FBD : les blocs s’exécutent comme le Ladder', async ({ page }) => {
  await ouvrir(page, /^Marche\/arrêt en FBD/)
  await expect(page.locator('[data-bloc]').first()).toBeVisible()
  await page.getByRole('button', { name: 'Entrée I2' }).click()
  await page.getByRole('button', { name: 'Entrée I1' }).click()
  await expect(etat(page, 'Q1', true)).toBeVisible()
  await page.getByRole('button', { name: 'Pause' }).click()
  await page.locator('[data-bloc="ou"]').click()
  await expect(page.getByLabel('Nombre d’entrées')).toBeVisible()
})

test('Grafcet : le cycle du vérin passe d’étape en étape', async ({ page }) => {
  await ouvrir(page, /^Aller-retour d’un vérin en Grafcet/)
  await page.getByRole('button', { name: 'Entrée I3' }).click()
  await page.getByRole('button', { name: 'Entrée I1' }).click()
  await expect(etat(page, 'Q1', true)).toBeVisible()
  await page.getByRole('button', { name: 'Entrée I1' }).click()
  await page.getByRole('button', { name: 'Entrée I3' }).click()
  await page.getByRole('button', { name: 'Entrée I2' }).click()
  await page.getByRole('button', { name: 'Pause' }).click()
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: '+ 1 s' }).click()
  await expect(etat(page, 'Q2', true)).toBeVisible()
  await page.screenshot({ path: 'test-results/automate-grafcet.png' })
  await page.locator('[data-etape="e1"]').click()
  await page.getByLabel('Nom (facultatif)').fill('Descente')
  await page.getByLabel('Nom (facultatif)').blur()
  await expect(page.locator('svg[aria-label="Grafcet"]')).toContainText('Descente')
})

test('schéma électrique relié à l’automate : Marche allume le contacteur, l’arrêt d’urgence le coupe', async ({ page }) => {
  await connecter(page)
  await page.getByRole('button', { name: /^Commande 24 V avec automate/ }).click()
  await horsPlanche(page, 'Commande 24 V avec automate')
  await page.getByRole('button', { name: 'Animer' }).click()
  // Le dessin se recadre quand les panneaux apparaissent : on vise l'élément au moment du geste, jamais d'après une position mesurée avant.
  const cible = (repere: string) => page.locator('.react-flow__node', { hasText: repere }).locator('.composant').first()
  // Le dessin se recadre quand les panneaux apparaissent : si le geste tombe pendant ce recadrage, on le refait.
  await expect(async () => {
    await cible('-S3').hover()
    await page.mouse.down()
    // Une impulsion plus courte qu'un cycle d'automate serait ratée : on garde le bouton appuyé assez longtemps.
    await page.waitForTimeout(1000)
    await page.mouse.up()
    await expect(page.getByText('L’automate active la sortie Q1')).toBeAttached({ timeout: 1500 })
  }).toPass({ timeout: 25_000 })
  await page.getByRole('button', { name: 'Programme' }).click()
  await expect(etat(page, 'Q1', true)).toBeVisible()
  await expect(page.locator('[data-element]').first()).toBeVisible()
  await page.screenshot({ path: 'test-results/automate-relie.png' })
  await page.getByRole('button', { name: 'Schéma' }).click()
  await expect(async () => {
    // La fiche de -S3 peut couvrir le bas du dessin : on la ferme avant de viser l'arrêt d'urgence.
    const fermer = page.getByRole('button', { name: 'Fermer' })
    if (await fermer.count()) await fermer.click({ timeout: 2000 })
    await cible('-S1').click({ timeout: 3000 })
    await expect(page.getByText('Vous enfoncez l’arrêt d’urgence')).toBeAttached({ timeout: 1500 })
  }).toPass({ timeout: 25_000 })
  await expect(page.locator('.react-flow__node', { hasText: '-K2' }).locator('.composant.actif')).toHaveCount(0)
})

test('créer un projet Automate FBD depuis la bibliothèque, y ajouter un bloc', async ({ page }) => {
  await connecter(page)
  await page.getByRole('button', { name: '+ Nouveau schéma' }).click()
  await page.getByLabel('Nom du schéma').fill('Mon automate')
  await page.getByLabel('Domaine').selectOption('automate')
  await page.getByLabel('Langage').selectOption('fbd')
  await page.getByRole('button', { name: 'Créer' }).click()
  await expect(page.getByText('Aucun bloc pour l’instant')).toBeVisible()
  await page.getByRole('button', { name: '+ Bloc' }).click()
  await expect(page.locator('[data-bloc]')).toHaveCount(1)
})

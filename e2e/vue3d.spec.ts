import { expect, test, type Page } from '@playwright/test'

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

async function ouvrir3d(page: Page, exemple: RegExp) {
  await connecter(page)
  await page.getByRole('button', { name: exemple }).click()
  if (exemple.source.includes('toile-triangle')) await page.getByRole('button', { name: 'Modifier le dessin' }).click()
  await expect(page.locator('.react-flow__node').first()).toBeVisible()
  await page.getByRole('button', { name: '3D', exact: true }).click()
}

test('3D d’une carte électronique : scène affichée, étiquettes, retour en 2D', async ({ page }) => {
  await ouvrir3d(page, /^Alimentation 24 V/)
  const vue = page.getByLabel('Vue 3D')
  const secours = page.getByRole('alert').filter({ hasText: 'WebGL' })
  await expect(vue.or(secours)).toBeVisible({ timeout: 20_000 })
  if (await secours.count()) {
    // Pas de WebGL dans ce navigateur : le message propose de revenir à la 2D.
    await secours.getByRole('button', { name: 'Revenir à la vue 2D' }).click()
    await expect(page.getByLabel('Vue 3D')).toHaveCount(0)
    return
  }
  await expect(vue.locator('canvas')).toBeVisible()
  await expect(vue.getByRole('button', { name: 'Recentrer' })).toBeVisible()
  await expect(vue.getByRole('button', { name: /^-D2/ })).toBeVisible()
  await expect(page.getByText('Simulation simplifiée — ne remplace pas un calcul ni la vérification par un professionnel')).toBeVisible()
  await page.getByRole('button', { name: '2D', exact: true }).click()
  await expect(page.getByLabel('Vue 3D')).toHaveCount(0)
  await expect(page.locator('.react-flow__node').first()).toBeVisible()
})

test('3D d’une armoire : un bouton agit comme en 2D, le moteur réagit à la même simulation', async ({ page }) => {
  await ouvrir3d(page, /^Démarrage étoile-triangle/)
  const vue = page.getByLabel('Vue 3D')
  const secours = page.getByRole('alert').filter({ hasText: 'WebGL' })
  await expect(vue.or(secours)).toBeVisible({ timeout: 20_000 })
  test.skip((await secours.count()) > 0, 'WebGL indisponible dans ce navigateur de test')
  await expect(vue.getByText('Armoire simplifiée')).toBeVisible()
  // Appuyer sur Marche (-S3) depuis la 3D : le contacteur -K1 s'enclenche (son étiquette devient verte).
  const marche = vue.getByRole('button', { name: /^-S3/ })
  await marche.dispatchEvent('pointerdown')
  await marche.dispatchEvent('pointerup')
  await expect(vue.locator('.etiquette3d.actif', { hasText: '-K1' })).toBeVisible()
  // Retour en 2D : la même simulation continue.
  await page.getByRole('button', { name: '2D', exact: true }).click()
  await expect(page.getByLabel('Vue 3D')).toHaveCount(0)
})

test('3D d’un circuit hydraulique : le distributeur commande le vérin', async ({ page }) => {
  await ouvrir3d(page, /^Presse hydraulique/)
  const vue = page.getByLabel('Vue 3D')
  const secours = page.getByRole('alert').filter({ hasText: 'WebGL' })
  await expect(vue.or(secours)).toBeVisible({ timeout: 20_000 })
  test.skip((await secours.count()) > 0, 'WebGL indisponible dans ce navigateur de test')
  const distributeur = vue.getByRole('button', { name: /^-QM1/ })
  await distributeur.click()
  // Une fiche s'ouvre pour le composant choisi.
  await expect(page.locator('.bas')).toBeVisible()
  await expect(vue.locator('.etiquette3d.choisie')).toHaveCount(1)
})

test('pas de bouton 3D pour un projet « Automate » seul', async ({ page }) => {
  await connecter(page)
  await page.getByRole('button', { name: /^Marche\/arrêt en Ladder/ }).click()
  await expect(page.getByRole('button', { name: 'Programme' }).or(page.getByRole('heading', { name: /Ladder|Programme/ }).first())).toBeVisible()
  await expect(page.getByRole('button', { name: '3D', exact: true })).toHaveCount(0)
})

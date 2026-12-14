import { expect, test, type Page } from '@playwright/test'

async function ouvrir(page: Page, exemple: RegExp) {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Connexion' })).toBeVisible()
  await page.evaluate(() => new Promise<void>((fin) => {
    const o = indexedDB.open('schemalab')
    o.onsuccess = () => {
      const b = o.result
      const t = b.transaction('moi', 'readwrite')
      t.objectStore('moi').put({ cle: 'moi', id: 'u1', email: 'a@exemple.fr', role: 'membre' })
      t.oncomplete = () => { b.close(); fin() }
    }
  }))
  await page.reload()
  await page.getByRole('button', { name: exemple }).click()
  await expect(page.getByRole('group', { name: 'Schéma interactif' })).toBeVisible()
}

const debordement = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

test('inverseur : sens de rotation, verrouillage, arrêt d’urgence et défaut', async ({ page }) => {
  await ouvrir(page, /^Inverseur de sens/)
  const etat = page.getByRole('status', { name: 'État général' })
  const plan = page.locator('.sim-plan-tete')
  const appui = (nom: string) => plan.getByRole('button', { name: nom }).click({ delay: 400 })
  await expect(etat).toHaveText('Sous tension — moteur à l’arrêt')
  await appui('Marche S3 (KM1)')
  await expect(etat).toHaveText('M3~ — SENS HORAIRE (KM1)')
  await appui('Marche S4 (KM2)')
  await expect(etat).toHaveText('M3~ — SENS HORAIRE (KM1)')
  await expect(page.getByRole('region', { name: 'Journal d’événements' })).toContainText('S4 sans effet')
  await appui('Arrêt S2')
  await appui('Marche S4 (KM2)')
  await expect(etat).toHaveText('M3~ — SENS ANTI-HORAIRE (KM2)')
  // Le verrouillage est affiché, mais ce n'est pas un bouton.
  await expect(page.getByText('Verrouillage KM1/KM2 actif')).toBeVisible()
  await expect(page.getByRole('button', { name: /Verrouillage/ })).toHaveCount(0)
  // S1 reste enfoncé jusqu'au clic suivant.
  const urgence = plan.getByRole('button', { name: 'Arrêt S1' })
  await urgence.click()
  await expect(etat).toHaveText('Arrêt S1 enfoncé')
  await appui('Marche S3 (KM1)')
  await expect(etat).toHaveText('Arrêt S1 enfoncé')
  await urgence.click()
  await expect(etat).toHaveText('Sous tension — moteur à l’arrêt')
  // Une zone du schéma agit comme le bouton.
  await page.getByRole('group', { name: 'Schéma interactif' }).getByRole('button', { name: 'Défaut F1' }).first().click()
  await expect(etat).toHaveText('Défaut F1 actif')
  await expect(page.locator('[data-charge="H1"]')).toHaveAttribute('data-actif', 'true')
  await page.getByRole('button', { name: 'Réinitialiser' }).click()
  await expect(etat).toHaveText('Sous tension — moteur à l’arrêt')
  await expect(page.getByText('Simulation simplifiée')).toBeVisible()
  expect(await debordement(page)).toBeLessThanOrEqual(1)
})

test('démarrage direct, puis passage aux outils et retour', async ({ page }) => {
  await ouvrir(page, /^Démarrage direct/)
  const etat = page.getByRole('status', { name: 'État général' })
  await page.locator('.sim-plan-tete').getByRole('button', { name: 'Marche S2' }).click({ delay: 400 })
  await expect(etat).toHaveText('M3~ — EN MARCHE (sens horaire)')
  await page.getByRole('button', { name: 'Vérifier' }).click()
  await expect(page.getByRole('heading', { name: 'Vérification' })).toBeVisible()
  await page.getByRole('button', { name: 'Animer' }).click()
  await expect(etat).toHaveText('Sous tension — moteur à l’arrêt')
  await page.getByLabel('Schéma :').selectOption({ label: 'Inverseur de sens KM1/KM2 (T1, F1, H1/H2)' })
  await expect(page.getByText('TRANSFO T1')).toBeVisible()
})

test('hydraulique : pompe, vérin, curseurs, puis moteur', async ({ page }) => {
  await ouvrir(page, /^Hydraulique — vérin/)
  const etat = page.getByRole('status', { name: 'État général' })
  const plan = page.locator('.sim-plan-tete')
  await expect(etat).toHaveText('Circuit au repos')
  await plan.getByRole('button', { name: 'Pompe : ARRÊT' }).click()
  await expect(etat).toHaveText('Limiteur ouvert')
  // Une zone du dessin agit comme le bouton.
  await page.getByRole('group', { name: 'Schéma interactif' }).getByRole('button', { name: 'Y1' }).click()
  await expect(etat).toHaveText('Mouvement en cours')
  await expect(page.getByRole('region', { name: 'Journal d’événements' })).toContainText('tige sortie en butée', { timeout: 15_000 })
  await page.getByLabel('Tarage').fill('200')
  await expect(page.getByRole('region', { name: 'État des composants' })).toContainText('200 bar')
  await page.getByLabel('Schéma :').selectOption({ label: 'Hydraulique — moteur et centre ouvert' })
  await plan.getByRole('button', { name: 'Pompe : ARRÊT' }).click()
  await plan.getByRole('button', { name: 'Y2 : repos' }).click()
  await expect(page.getByRole('region', { name: 'État des composants' })).toContainText('750 tr/min · sens B→A')
  await expect(page.getByText('Simulation simplifiée — ne remplace pas')).toBeVisible()
  expect(await debordement(page)).toBeLessThanOrEqual(1)
})

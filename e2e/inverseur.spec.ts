import { expect, test, type Page } from '@playwright/test'

async function ouvrir(page: Page) {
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
  await page.getByRole('button', { name: /^Inversion de sens/ }).click()
  await expect(page.locator('.react-flow__node').first()).toBeVisible()
  await page.getByRole('button', { name: 'Animer' }).click()
}

test('inverseur : pupitre, sens de rotation, verrouillage, arrêt d’urgence et défaut', async ({ page }) => {
  await ouvrir(page)
  const pupitre = page.getByRole('group', { name: 'Pupitre de commande' })
  const etat = page.getByRole('status', { name: 'État général' })
  const appui = (nom: string) => pupitre.getByRole('button', { name: nom }).click({ delay: 500 })
  await expect(etat).toHaveText('À l’arrêt')
  await appui('-S3 · Marche avant')
  await expect(etat).toContainText('sens horaire')
  await appui('-S4 · Marche arrière')
  await expect(etat).toContainText('sens horaire')
  await appui('-S2 · Arrêt')
  await appui('-S4 · Marche arrière')
  await expect(etat).toContainText('sens inverse')
  const urgence = pupitre.getByRole('button', { name: '-S1 · Urgence' })
  await urgence.click()
  await expect(urgence).toHaveAttribute('aria-pressed', 'true')
  await expect(etat).toHaveText('Arrêt d’urgence enfoncé')
  await urgence.click()
  await expect(etat).toHaveText('À l’arrêt')
  await pupitre.getByRole('button', { name: '-F1 · Défaut' }).click()
  await expect(etat).toHaveText('Défaut thermique -F1')
  const cartes = page.getByRole('region', { name: 'État des composants' })
  await expect(cartes.getByRole('button', { name: '-H1 Allumé' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Journal d’événements' })).toContainText('-F1')
  // La page ne déborde pas en largeur.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1)
})

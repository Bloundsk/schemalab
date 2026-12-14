import { expect, test, type Page } from '@playwright/test'
import { horsPlanche } from './horsPlanche.ts'

async function connecter(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Connexion' })).toBeVisible()
  await page.evaluate(
    () =>
      new Promise<void>((fin, echec) => {
        const o = indexedDB.open('schemalab')
        o.onerror = () => echec(o.error)
        o.onsuccess = () => {
          const b = o.result
          const t = b.transaction('moi', 'readwrite')
          t.objectStore('moi').put({ cle: 'moi', id: 'u1', email: 'test@exemple.fr', role: 'membre' })
          t.oncomplete = () => {
            b.close()
            fin()
          }
        }
      }),
  )
  await page.reload()
}

test('le guide d’installation se lit sans compte, avec ses captures', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Guide d’installation' }).click()
  await expect(page.getByRole('heading', { name: 'Guide d’installation' })).toBeVisible()
  await expect(page.getByText('Installer l’appli sur un téléphone Android')).toBeVisible()
  await expect(page.getByText('Aucun compte Google ni Claude')).toBeVisible()
  const image = page.getByAltText('Écran de connexion de SchémaLab')
  await image.scrollIntoViewIfNeeded()
  await expect.poll(() => image.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true)
  await page.getByRole('button', { name: '← Retour' }).click()
  await expect(page.getByRole('heading', { name: 'Connexion' })).toBeVisible()
})

test('les réglages : thème sombre et grand texte restent après rechargement', async ({ page }) => {
  await connecter(page)
  await page.getByRole('button', { name: 'Réglages', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Réglages' })).toBeVisible()
  await page.getByLabel('Sombre').check()
  await page.getByLabel(/Grande/).check()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'sombre')
  await expect(page.locator('html')).toHaveAttribute('data-texte', 'grand')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'sombre')
  await expect(page.locator('html')).toHaveAttribute('data-texte', 'grand')
  await page.getByLabel('Automatique (comme l’appareil)').check()
  await page.getByLabel('Normale').check()
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.+/)
  await expect(page.locator('html')).not.toHaveAttribute('data-texte', /.+/)
})

test('le niveau Pro se choisit dans les réglages et se retrouve à la réouverture', async ({ page }) => {
  await connecter(page)
  await page.getByRole('button', { name: 'Réglages', exact: true }).click()
  await page.getByLabel(/^Pro :/).click()
  await expect(page.getByLabel(/^Pro :/)).toBeChecked()
  await page.reload()
  await expect(page.getByLabel(/^Pro :/)).toBeChecked()
  await page.getByLabel(/^Découverte :/).click()
  await expect(page.getByLabel(/^Découverte :/)).toBeChecked()
})

test('l’aide : recherche, rubriques, glossaire et règles de sécurité', async ({ page }) => {
  await connecter(page)
  await page.getByRole('button', { name: 'Aide', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Aide' })).toBeVisible()
  await expect(page.getByLabel('Règles de sécurité')).toContainText('Ne shuntez, ne forcez et ne contournez jamais')
  await page.getByLabel('Chercher dans l’aide').fill('consignation')
  await expect(page.getByLabel('Glossaire').getByText('Consignation', { exact: true })).toBeVisible()
  await page.getByLabel('Chercher dans l’aide').fill('zzzz')
  await expect(page.getByText('Aucune rubrique ne correspond.')).toBeVisible()
  await page.getByLabel('Chercher dans l’aide').fill('')
  await page.getByText('Dessiner un schéma').click()
  await expect(page.getByText('Touchez « + Symbole »')).toBeVisible()
  await page.getByRole('button', { name: '← Retour' }).click()
  await expect(page.getByRole('heading', { name: 'Mes projets' })).toBeVisible()
})

test('le bouton « ? » de l’éditeur ouvre l’aide, et « retour » revient au schéma', async ({ page }) => {
  await connecter(page)
  await page.getByRole('button', { name: /^Alimentation 24 V/ }).click()
  await horsPlanche(page, 'Alimentation 24 V')
  await expect(page.locator('.react-flow__node').first()).toBeVisible()
  await page.getByRole('button', { name: 'Aide', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Aide' })).toBeVisible()
  await page.goBack()
  await expect(page.locator('.react-flow__node').first()).toBeVisible()
})

test('en mode sombre, les écrans restent lisibles et les boutons assez grands', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await connecter(page)
  const bouton = page.getByRole('button', { name: '+ Nouveau schéma' })
  const boite = await bouton.boundingBox()
  expect(boite!.height).toBeGreaterThanOrEqual(40)
  const fond = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  expect(fond).not.toBe('rgb(255, 255, 255)')
})

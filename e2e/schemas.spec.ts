import { expect, test, type Page } from '@playwright/test'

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

test('créer un schéma, poser deux symboles, les relier, tout retrouver après rechargement', async ({ page }) => {
  await connecter(page)
  await page.getByRole('button', { name: '+ Nouveau schéma' }).click()
  await page.getByLabel('Nom du schéma').fill('Mon essai')
  await page.getByLabel(/Machine/).fill('Presse 2')
  await page.getByRole('button', { name: 'Créer' }).click()
  await expect(page.getByText('Touchez « + Symbole » pour commencer.')).toBeVisible()

  const zone = page.locator('.react-flow__pane')
  const boite = (await zone.boundingBox())!
  async function poser(nom: string, dx: number, dy: number) {
    await page.getByRole('button', { name: '+ Symbole' }).click()
    await page.getByRole('button', { name: nom, exact: true }).click()
    await page.mouse.click(boite.x + dx, boite.y + dy)
  }
  await poser('Fusible', 150, 150)
  await poser('Bobine de contacteur', 150, 300)
  await expect(page.locator('.react-flow__node')).toHaveCount(2)
  await expect(page.getByText('-F1')).toBeVisible()
  await expect(page.getByText('-K1')).toBeVisible()

  await page.getByLabel('-F1 borne 2').click({ force: true })
  await page.getByLabel('-K1 borne A1').click({ force: true })
  await expect(page.locator('.react-flow__edge')).toHaveCount(1)
  await page.screenshot({ path: 'test-results/editeur.png' })

  await page.getByRole('button', { name: 'Annuler', exact: true }).click()
  await expect(page.locator('.react-flow__edge')).toHaveCount(0)
  await page.getByRole('button', { name: 'Rétablir' }).click()
  await expect(page.locator('.react-flow__edge')).toHaveCount(1)

  await page.waitForTimeout(500)
  await page.reload()
  await expect(page.locator('.react-flow__node')).toHaveCount(2)
  await expect(page.locator('.react-flow__edge')).toHaveCount(1)

  await page.getByRole('button', { name: 'Retour aux projets' }).click()
  await expect(page.getByRole('heading', { name: 'Presse 2' })).toBeVisible()
  await page.getByLabel('Rechercher un projet').fill('PRESSE')
  await expect(page.getByRole('button', { name: /^Mon essai/ })).toBeVisible()
  await page.getByLabel('Rechercher un projet').fill('zzz')
  await expect(page.getByText('Aucun projet ne correspond.')).toBeVisible()
})

test('changer le repère et tourner un symbole', async ({ page }) => {
  await connecter(page)
  await page.getByRole('button', { name: /Alimentation 24 V/ }).click()
  await page.getByRole('button', { name: 'Modifier le dessin' }).click()
  await expect(page.locator('.react-flow__node').first()).toBeVisible()
  await page.locator('.react-flow__node', { hasText: '-U1' }).locator('svg').click()
  await page.getByLabel('Repère').fill('-U9')
  await page.getByLabel('Repère').press('Enter')
  await expect(page.locator('.etiquette', { hasText: '-U9' })).toBeVisible()
})

for (const exemple of ['Démarrage étoile-triangle', 'Commande 24 V avec automate', 'Presse hydraulique', 'Alimentation 24 V']) {
  test(`l’exemple « ${exemple} » s’ouvre`, async ({ page }, info) => {
    await connecter(page)
    await page.getByRole('button', { name: new RegExp(exemple) }).click()
    await page.getByRole('button', { name: 'Modifier le dessin' }).click()
    await expect(page.locator('.react-flow__node').first()).toBeVisible()
    expect(await page.locator('.react-flow__edge').count()).toBeGreaterThan(5)
    await page.waitForTimeout(500)
    await page.screenshot({ path: `test-results/exemple-${info.project.name}-${exemple.replace(/\W+/g, '-')}.png` })
  })
}

test('exporter puis importer un projet', async ({ page }) => {
  await connecter(page)
  await page.getByRole('button', { name: /^Presse hydraulique/ }).click()
  await page.getByRole('button', { name: 'Modifier le dessin' }).click()
  await expect(page.locator('.react-flow__node').first()).toBeVisible()
  await page.getByRole('button', { name: 'Retour aux projets' }).click()
  await page.getByRole('button', { name: /Actions pour Presse hydraulique/ }).click()
  const telechargement = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Exporter' }).click()
  const fichier = await (await telechargement).path()
  await page.getByLabel('Importer un fichier').setInputFiles(fichier)
  await page.getByRole('button', { name: 'Modifier le dessin' }).click()
  await expect(page.locator('.react-flow__node').first()).toBeVisible()
  await page.getByRole('button', { name: 'Retour aux projets' }).click()
  await expect(page.locator('.projet', { hasText: 'Presse hydraulique' })).toHaveCount(2)
})

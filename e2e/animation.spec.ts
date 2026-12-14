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
  if (exemple.source.includes('toile-triangle')) await page.getByRole('button', { name: 'Modifier le dessin' }).click()
  else await horsPlanche(page, exemple.source.includes('Presse') ? 'Presse hydraulique' : 'Alimentation 24 V')
  await expect(page.locator('.react-flow__node').first()).toBeVisible()
  await page.getByRole('button', { name: 'Animer' }).click()
  await expect(page.getByRole('note')).toContainText('Simulation simplifiée — ne remplace pas un calcul ni la vérification par un professionnel')
  // Les fils restent tracés en mode animation.
  await expect.poll(() => page.locator('.react-flow__edge').count()).toBeGreaterThan(5)
  await expect(page.locator('.react-flow__edge-path').first()).toBeAttached()
}


test('presse hydraulique : le distributeur fait sortir le vérin', async ({ page }) => {
  await ouvrir(page, /^Presse hydraulique/)
  await page.getByRole('button', { name: 'Pause' }).click()
  const distributeur = page.locator('.react-flow__node', { hasText: '-QM1' }).locator('.composant')
  // Le clic attend que le nœud ait fini de bouger (cadrage du schéma) avant de se produire.
  await distributeur.click()
  await expect(page.getByText('Le vérin -MM1 sort.')).toBeAttached()
  await page.getByRole('button', { name: 'Étape suivante' }).click()
  await expect(page.getByText(/Le vérin -MM1 est arrivé en bout de course/)).toBeAttached()
  await page.screenshot({ path: `test-results/animation-presse.png` })
})

test('visite guidée : parcourt le schéma, sans voix si elle est indisponible', async ({ page }) => {
  await page.addInitScript(() => {
    // Simule un appareil sans synthèse vocale : le texte doit rester affiché.
    delete (window as unknown as Record<string, unknown>).speechSynthesis
  })
  await ouvrir(page, /^Alimentation 24 V/)
  await page.getByRole('button', { name: 'Visite guidée' }).click()
  const visite = page.getByLabel('Visite guidée').last()
  await expect(visite).toContainText('Étape 1 sur')
  await expect(visite).toContainText('consignation')
  await expect(visite).toContainText('Lecture à voix haute indisponible')
  await visite.getByRole('button', { name: 'Suivant' }).click()
  await expect(visite).toContainText('Étape 2 sur')
  await expect(page.locator('.react-flow__node.visite')).toHaveCount(1)
  await page.screenshot({ path: `test-results/animation-visite.png` })
  await visite.getByRole('button', { name: 'Quitter la visite' }).click()
  await expect(page.locator('.react-flow__node.visite')).toHaveCount(0)
})

test('revenir au dessin garde le schéma intact', async ({ page }) => {
  await ouvrir(page, /^Alimentation 24 V/)
  await page.getByRole('button', { name: 'Dessiner' }).click()
  await expect(page.getByRole('button', { name: '+ Symbole' })).toBeVisible()
  await expect(page.getByRole('note')).toHaveCount(0)
})

test('étoile-triangle : sur sa planche, départ en étoile puis passage en triangle', async ({ page }) => {
  await connecter(page)
  await page.getByRole('button', { name: /^Démarrage étoile-triangle/ }).click()
  await expect(page.getByText('Simulation simplifiée — ne remplace pas un calcul ni la vérification par un professionnel')).toBeVisible()
  await expect(page.getByRole('status', { name: 'État général' })).toContainText('à l’arrêt')
  await page.locator('.sim-plan-tete').getByRole('button', { name: 'Marche S3' }).click({ delay: 500 })
  await expect(page.getByText('K2 enclenché : moteur couplé en étoile.')).toBeVisible()
  // La temporisation de 8 s passe le moteur en triangle.
  await expect(page.getByRole('status', { name: 'État général' })).toContainText('TRIANGLE', { timeout: 15_000 })
  await page.screenshot({ path: 'test-results/animation-etoile-triangle.png' })
  // Les zones entourées du dessin se touchent aussi : l'arrêt d'urgence coupe tout.
  await page.locator('.sim g.hotspot[aria-label^="Arrêt d’urgence"]').click()
  await expect(page.getByRole('status', { name: 'État général' })).toContainText('enfoncé')
})

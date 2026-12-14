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

/** Crée un schéma hydraulique avec une seule pompe : il lui manque un limiteur de pression. */
async function schemaAvecPompe(page: Page) {
  await connecter(page)
  await page.getByRole('button', { name: '+ Nouveau schéma' }).click()
  await page.getByLabel('Nom du schéma').fill('Groupe hydraulique')
  await page.getByLabel('Domaine').selectOption('hydraulique')
  await page.getByRole('button', { name: 'Créer' }).click()
  const boite = (await page.locator('.react-flow__pane').boundingBox())!
  await page.getByRole('button', { name: '+ Symbole' }).click()
  await page.getByRole('button', { name: 'Pompe', exact: true }).click()
  await page.mouse.click(boite.x + 150, boite.y + 150)
  await expect(page.locator('.react-flow__node')).toHaveCount(1)
}

test('un exemple correct : aucun problème trouvé', async ({ page }) => {
  await connecter(page)
  await page.getByRole('button', { name: /^Démarrage étoile-triangle/ }).click()
  // L'étoile-triangle s'ouvre sur l'écran simulateur : on passe au dessin.
  await page.getByRole('button', { name: 'Modifier le dessin' }).click()
  await expect(page.locator('.react-flow__node').first()).toBeVisible()
  await expect(page.locator('.pastille')).toHaveCount(0)
  await page.getByRole('button', { name: 'Vérifier' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Aucun problème trouvé' })).toBeVisible()
  await expect(page.getByText('ne remplacent ni un calcul ni la vérification par un professionnel')).toBeVisible()
})

test('un problème critique : surlignage, correction acceptée puis annulée', async ({ page }) => {
  await schemaAvecPompe(page)
  await expect(page.locator('.pastille')).toBeVisible()
  await page.getByRole('button', { name: 'Vérifier' }).click()
  const probleme = page.getByRole('button', { name: /Aucun limiteur de pression/ })
  await expect(probleme).toBeVisible()
  await expect(page.locator('.probleme.critique')).toHaveCount(1)

  await probleme.click()
  await expect(page.locator('.react-flow__node.surligne')).toHaveCount(1)
  await expect(page.getByText('peut faire monter la pression sans limite')).toBeVisible()
  await page.screenshot({ path: 'test-results/verification.png' })

  // La correction est proposée, pas appliquée d'office.
  await expect(page.locator('.react-flow__node')).toHaveCount(1)
  await page.getByRole('button', { name: /Appliquer : Poser un limiteur de pression/ }).click()
  await expect(page.locator('.react-flow__node')).toHaveCount(2)
  await expect(page.getByRole('button', { name: /Aucun limiteur de pression/ })).toHaveCount(0)

  // Elle s'annule comme toute modification.
  await page.getByRole('button', { name: 'Annuler', exact: true }).click()
  await expect(page.locator('.react-flow__node')).toHaveCount(1)
  await expect(page.getByRole('button', { name: /Aucun limiteur de pression/ })).toBeVisible()
})

test('ignorer un avis, puis le réafficher', async ({ page }) => {
  await schemaAvecPompe(page)
  await page.getByRole('button', { name: 'Vérifier' }).click()
  await page.getByRole('button', { name: /Aucun limiteur de pression/ }).click()
  await page.getByRole('button', { name: 'Ignorer', exact: true }).click()
  await expect(page.getByRole('button', { name: /Aucun limiteur de pression/ })).toHaveCount(0)
  await page.getByRole('button', { name: /avis ignoré.* réafficher/ }).click()
  await expect(page.getByRole('button', { name: /Aucun limiteur de pression/ })).toBeVisible()
})

test('revue approfondie par Claude : texte préparé, réponse validée avis par avis', async ({ page }) => {
  const hotes = new Set<string>()
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) hotes.add(new URL(r.url()).hostname)
  })
  await schemaAvecPompe(page)
  await page.getByRole('button', { name: 'Vérifier' }).click()
  await page.getByRole('button', { name: 'Revue approfondie par Claude…' }).click()
  await page.getByText('Voir le texte envoyé').click()
  const texte = await page.getByLabel('Texte de la revue').inputValue()
  expect(texte).toContain('Ne propose jamais de neutraliser, shunter ou contourner')
  expect(texte).toContain('c1 : pompe')
  expect(texte).toContain('Aucun limiteur de pression') // déjà signalé : Claude ne doit pas le répéter

  const zone = page.getByLabel('Réponse de Claude à la revue')
  await zone.fill('Voici :\n```json\n{"remarques": [{"gravite": "avertissement", "titre": "Pompe sans manomètre", "detail": "Rien ne permet de lire la pression.", "elements": ["c1", "inconnu"]}]}\n```')
  await page.getByRole('button', { name: 'Lire la réponse' }).click()
  await expect(page.getByText('Remarques de Claude à valider')).toBeVisible()
  await page.getByRole('button', { name: 'Garder cet avis' }).click()
  await expect(page.locator('.probleme', { hasText: 'Pompe sans manomètre' }).getByText('Avis de Claude')).toBeVisible()
  // L'avis de Claude surligne la pompe.
  await page.getByRole('button', { name: /Pompe sans manomètre/ }).click()
  await expect(page.locator('.react-flow__node.surligne')).toHaveCount(1)

  // Une réponse illisible est expliquée.
  await zone.fill('je ne sais pas')
  await page.getByRole('button', { name: 'Lire la réponse' }).click()
  await expect(page.getByRole('alert')).toContainText('Je ne trouve pas de bloc de données')

  expect([...hotes].filter((h) => h !== 'localhost')).toEqual([])
})

test('cliquer sur un symbole ferme la vérification et ouvre ses réglages', async ({ page }) => {
  await schemaAvecPompe(page)
  await page.getByRole('button', { name: 'Vérifier' }).click()
  await expect(page.getByLabel('Vérification du schéma')).toBeVisible()
  await page.locator('.react-flow__node').first().locator('svg').click()
  await expect(page.getByLabel('Vérification du schéma')).toHaveCount(0)
  await expect(page.getByLabel('Réglages')).toBeVisible()
})

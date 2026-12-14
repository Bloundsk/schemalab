import { expect, test, type Page } from '@playwright/test'

async function connecter(page: Page, niveau: 'pro' | 'decouverte') {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Connexion' })).toBeVisible()
  await page.evaluate(
    (n) =>
      new Promise<void>((fin, echec) => {
        const ouverture = indexedDB.open('schemalab')
        ouverture.onerror = () => echec(ouverture.error)
        ouverture.onsuccess = () => {
          const base = ouverture.result
          const t = base.transaction('moi', 'readwrite')
          t.objectStore('moi').put({ cle: 'moi', id: 'u1', email: 'test@exemple.fr', role: 'membre', niveau: n })
          t.oncomplete = () => {
            base.close()
            fin()
          }
        }
      }),
    niveau,
  )
  await page.reload()
}

async function ouvrirEtoileTriangle(page: Page, niveau: 'pro' | 'decouverte') {
  await connecter(page, niveau)
  await page.getByRole('button', { name: /^Démarrage étoile-triangle/ }).click()
  // L'étoile-triangle s'ouvre sur l'écran simulateur : on passe au dessin.
  await page.getByRole('button', { name: 'Modifier le dessin' }).click()
  await expect(page.locator('.react-flow__node').first()).toBeVisible()
  await page.getByRole('button', { name: 'Dépanner' }).click()
  await expect(page.getByLabel('Dépannage')).toBeVisible()
}

async function commencer(page: Page, panne: string) {
  await page.getByLabel('Quelle est la panne ?').selectOption({ label: panne })
  await page.getByRole('button', { name: 'Commencer le dépannage' }).click()
  await expect(page.getByRole('heading', { name: /Consignation de toutes les énergies/ })).toBeVisible()
}

async function consigner(page: Page) {
  const continuer = page.getByRole('button', { name: /La consignation est faite/ })
  await expect(continuer).toBeDisabled()
  const cases = page.locator('.consignation input[type=checkbox]')
  const n = await cases.count()
  expect(n).toBeGreaterThanOrEqual(5)
  for (let i = 0; i < n; i++) await cases.nth(i).check()
  await expect(continuer).toBeEnabled()
  await continuer.click()
}

test('niveau Pro : consignation, un test à la fois, cause trouvée, intervention enregistrée et rapport PDF', async ({ page }) => {
  const hotes = new Set<string>()
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) hotes.add(new URL(r.url()).hostname)
  })
  await ouvrirEtoileTriangle(page, 'pro')
  await expect(page.getByLabel('Dépannage').getByText('Ne shuntez, ne forcez et ne contournez jamais')).toBeVisible()
  await commencer(page, 'Le moteur -M1 ne démarre pas')
  await expect(page.getByLabel('Dépannage').getByText('NF C 18-510')).toBeVisible()
  await consigner(page)

  // Test 1 : mesure sous tension → rappel d'habilitation, et pas de réponse tant que la personne ne s'est pas engagée.
  const test = page.getByLabel('Test à faire')
  await expect(test).toContainText('Test 1')
  await expect(test).toContainText('Cette mesure se fait sous tension')
  const conforme = test.getByRole('button', { name: 'Conforme', exact: true })
  await expect(conforme).toBeDisabled()
  await expect(test.getByRole('button', { name: 'Je ne peux pas le faire' })).toBeEnabled()
  await expect(page.locator('.react-flow__node.surligne')).toHaveCount(1)
  await test.getByLabel(/Je suis habilité/).check()
  await test.getByLabel('Valeur lue (facultatif)').fill('398 V')
  await conforme.click()

  // Test 2 : la mesure suivante est en sortie du contacteur -K1 ; elle est mauvaise.
  await expect(test).toContainText('Test 2')
  await expect(test).toContainText('-K1')
  await test.getByLabel(/Je suis habilité/).check()
  await test.getByRole('button', { name: 'Pas conforme' }).click()

  const resultat = page.getByRole('status').filter({ hasText: 'Cause la plus probable' })
  await expect(resultat).toContainText('Contact -K1 ouvert')
  await expect(page.getByRole('button', { name: /Poursuivre : -K1 ne s’enclenche pas/ })).toBeVisible()

  // Revenir en arrière puis refaire la mesure.
  await page.getByRole('button', { name: 'Annuler la dernière réponse' }).click()
  await expect(test).toContainText('Test 2')
  await test.getByLabel(/Je suis habilité/).check()
  await test.getByRole('button', { name: 'Pas conforme' }).click()
  await expect(resultat).toContainText('Contact -K1 ouvert')

  // Conclusion, enregistrement, rapport PDF.
  await page.getByRole('button', { name: 'Conclure l’intervention' }).click()
  await expect(page.getByLabel('Cause retenue')).toHaveValue('Contact -K1 ouvert')
  await page.getByLabel('Action réalisée').fill('Contacteur -K1 remplacé')
  await page.getByRole('button', { name: 'Enregistrer l’intervention' }).click()
  await expect(page.getByRole('heading', { name: 'Intervention enregistrée' })).toBeVisible()
  const [telechargement] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Rapport PDF' }).click()])
  expect(telechargement.suggestedFilename()).toMatch(/^intervention-.*\.pdf$/)
  const chemin = (await telechargement.path())!
  const octets = await (await import('node:fs/promises')).readFile(chemin)
  expect(octets.subarray(0, 8).toString('latin1')).toBe('%PDF-1.4')
  expect(octets.toString('latin1')).toContain('Contacteur -K1 remplac')

  // L'intervention est dans l'historique du projet, et elle y reste après rechargement.
  await page.getByRole('button', { name: 'Retour aux interventions' }).click()
  await expect(page.getByText(/terminée · Contact -K1 ouvert/)).toBeVisible()
  await page.reload()
  // Le projet reste ouvert après rechargement (il est noté dans l'adresse).
  await page.getByRole('button', { name: 'Dépanner' }).click()
  await expect(page.getByText(/terminée · Contact -K1 ouvert/)).toBeVisible()

  expect([...hotes].filter((h) => h !== 'localhost')).toEqual([])
})

test('une intervention interrompue se reprend là où elle en était', async ({ page }) => {
  await ouvrirEtoileTriangle(page, 'pro')
  await commencer(page, 'Le contacteur -K1 ne s’enclenche pas')
  await page.locator('.consignation input[type=checkbox]').first().check()
  await page.getByRole('button', { name: 'Fermer' }).click()
  await page.getByRole('button', { name: 'Dépanner' }).click()
  await expect(page.getByText(/en cours/)).toBeVisible()
  await page.getByRole('button', { name: 'Reprendre' }).click()
  await expect(page.locator('.consignation input[type=checkbox]').first()).toBeChecked()
  await expect(page.getByRole('button', { name: /La consignation est faite/ })).toBeDisabled()
})

test('niveau Découverte : pas de mesure guidée, orientation vers une personne habilitée, pas de PDF', async ({ page }) => {
  await ouvrirEtoileTriangle(page, 'decouverte')
  await expect(page.getByLabel('Dépannage').getByText('l’appli ne vous guide pas dans l’intervention')).toBeVisible()
  await commencer(page, 'Le contacteur -K1 ne s’enclenche pas')
  await consigner(page)
  await expect(page.getByLabel('Dépannage').getByText(/^Ne mesurez rien et n’ouvrez aucune armoire\. Prévenez/)).toBeVisible()
  await expect(page.getByLabel('Test à faire')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Conforme' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Arrêt d’urgence -S1 enfoncé/ })).toBeVisible()
  await page.getByLabel(/arrêt d’urgence -S1 est-il enfoncé/).check()
  await page.getByRole('button', { name: 'Noter l’intervention' }).click()
  await expect(page.getByRole('button', { name: 'Rapport PDF' })).toHaveCount(0)
  await expect(page.getByText('disponible au niveau Pro')).toBeVisible()
})

test('continuer avec Claude : contexte et règles de sécurité, conclusion collée puis validée', async ({ page }) => {
  await ouvrirEtoileTriangle(page, 'pro')
  await commencer(page, 'Le moteur -M1 ne démarre pas')
  await consigner(page)
  await page.getByRole('button', { name: 'Conclure l’intervention' }).click()
  await page.getByRole('button', { name: 'Continuer avec Claude…' }).click()
  await page.getByText('Voir le texte envoyé').click()
  const texte = await page.getByLabel('Texte du dépannage').inputValue()
  expect(texte).toContain('Commence TOUJOURS par rappeler la consignation')
  expect(texte).toContain('Ne shuntez, ne forcez et ne contournez jamais')
  expect(texte).toContain('Le moteur -M1 ne démarre pas')
  expect(texte).toContain('moteur-6-bornes')

  const zone = page.getByLabel('Conclusion de Claude')
  await zone.fill('je ne sais pas')
  await page.getByRole('button', { name: 'Lire la conclusion' }).click()
  await expect(page.getByRole('alert')).toContainText('Je ne trouve pas de bloc de données')

  await zone.fill('```json\n{"format": "schemalab-depannage", "conclusion": {"cause": "Relais thermique -F1 déclenché", "action": "Cause cherchée puis relais réarmé", "notes": "Moteur chaud"}}\n```')
  await page.getByRole('button', { name: 'Lire la conclusion' }).click()
  const carte = page.getByLabel('Conclusion proposée par Claude')
  await expect(carte).toContainText('Relais thermique -F1 déclenché')
  // Rien n'est repris sans accord.
  await expect(page.getByLabel('Cause retenue')).toHaveValue('')
  await carte.getByRole('button', { name: 'Reprendre dans l’intervention' }).click()
  await expect(page.getByLabel('Cause retenue')).toHaveValue('Relais thermique -F1 déclenché')
  await expect(page.getByLabel('Notes')).toHaveValue('Moteur chaud')
})

test('hydraulique : tests de pression avec rappel des risques', async ({ page }) => {
  await connecter(page, 'pro')
  await page.getByRole('button', { name: /^Presse hydraulique/ }).click()
  await expect(page.locator('.react-flow__node').first()).toBeVisible()
  await page.getByRole('button', { name: 'Dépanner' }).click()
  await commencer(page, 'Le vérin -MM1 ne sort pas')
  await expect(page.getByLabel('Dépannage').getByText(/accumulateurs/)).toBeVisible()
  await consigner(page)
  await expect(page.getByLabel('Test à faire')).toContainText('Ne cherchez jamais une fuite à la main')
  await expect(page.getByLabel('Test à faire')).toContainText('pression')
})

test('cliquer sur un symbole ferme le dépannage', async ({ page }) => {
  await ouvrirEtoileTriangle(page, 'pro')
  await page.locator('.react-flow__node').first().locator('svg').click()
  await expect(page.getByLabel('Dépannage')).toHaveCount(0)
})

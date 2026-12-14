import { expect, test } from '@playwright/test'
import { execSync } from 'node:child_process'

test('l’appli s’ouvre sans réseau', async ({ page, context }) => {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Simulateur de schémas électriques et hydrauliques' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Connexion' })).toBeVisible()
})

test('un lien d’invitation ouvre la création de compte', async ({ page }) => {
  await page.goto('/#invitation=' + 'a'.repeat(64))
  await expect(page.getByRole('heading', { name: /Créez votre compte/ })).toBeVisible()
})

test('un bandeau annonce la nouvelle version', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  // Simule une publication : on reconstruit avec un contenu différent.
  execSync('npx vite build', { env: { ...process.env, BASE_PATH: '/', VITE_ESSAI: String(Date.now()), VITE_SUPABASE_URL: '', VITE_SUPABASE_PUBLISHABLE_KEY: '' } })
  await page.waitForTimeout(500)
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.update())
  await expect(page.getByText('Nouvelle version disponible')).toBeVisible()
  await page.getByRole('button', { name: 'Mettre à jour' }).click()
  await expect(page.getByText('Nouvelle version disponible')).toBeHidden()
})

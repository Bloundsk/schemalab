import { expect, test, type Page } from '@playwright/test'

/** Ouvre l'appli déjà connectée, sans réseau ni serveur. `moi` complète l'identité mémorisée. */
async function connecter(page: Page, moi: Record<string, unknown> = {}) {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Connexion' })).toBeVisible()
  await page.evaluate(
    (extra) =>
      new Promise<void>((fin, echec) => {
        const ouverture = indexedDB.open('schemalab')
        ouverture.onerror = () => echec(ouverture.error)
        ouverture.onsuccess = () => {
          const base = ouverture.result
          const t = base.transaction('moi', 'readwrite')
          t.objectStore('moi').put({ cle: 'moi', id: 'u1', email: 'test@exemple.fr', role: 'membre', ...extra })
          t.oncomplete = () => {
            base.close()
            fin()
          }
        }
      }),
    moi,
  )
  await page.reload()
}

/** Fait passer le premier projet de l'appareil pour un projet partagé par un autre membre. */
async function partagerAvecMoi(page: Page, droit: 'lecture' | 'ecriture') {
  await page.evaluate(
    (d) =>
      new Promise<void>((fin, echec) => {
        const ouverture = indexedDB.open('schemalab')
        ouverture.onerror = () => echec(ouverture.error)
        ouverture.onsuccess = () => {
          const base = ouverture.result
          const t = base.transaction('projets', 'readwrite')
          const magasin = t.objectStore('projets')
          magasin.getAll().onsuccess = (e) => {
            const [projet] = (e.target as IDBRequest<Record<string, unknown>[]>).result
            magasin.put({ ...projet, proprietaire: 'u2', droit: d, revision: 3, enAttente: 0 })
          }
          t.oncomplete = () => {
            base.close()
            fin()
          }
        }
      }),
    droit,
  )
  await page.reload()
}

async function ouvrirExemple(page: Page) {
  await page.getByRole('button', { name: /^Presse hydraulique/ }).click()
  await page.getByRole('button', { name: 'Modifier le dessin' }).click()
  await expect(page.locator('.react-flow__node').first()).toBeVisible()
  await page.getByRole('button', { name: 'Retour aux projets' }).click()
}

test('un projet partagé en lecture seule se voit et s’anime, mais ne se modifie pas', async ({ page }) => {
  await connecter(page)
  await expect(page.getByRole('heading', { name: 'Mes projets' })).toBeVisible()
  await ouvrirExemple(page)
  await partagerAvecMoi(page, 'lecture')
  await expect(page.getByRole('heading', { name: 'Partagés avec moi' })).toBeVisible()
  await expect(page.getByText(/de un autre membre · lecture seule/)).toBeVisible()
  await page.locator('.projet').getByRole('button', { name: /^Presse hydraulique/ }).click()
  await expect(page.getByText('Lecture seule : ce projet est partagé avec vous')).toBeVisible()
  await expect(page.getByRole('button', { name: '+ Symbole' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Dessiner' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Modifier le dessin' })).toHaveCount(0)
  // Toujours animable : le dessin fait à la main reste manœuvrable.
  await expect(page.getByText(/Simulation simplifiée — ne remplace pas/)).toBeVisible()
  await page.locator('.sim-plan-tete').getByRole('button', { name: 'Pompe : ARRÊT' }).click()
  await expect(page.getByText('Pompe démarrée.')).toBeVisible()
})

test('un projet partagé en modification se modifie, mais ne se supprime ni ne se repartage', async ({ page }) => {
  await connecter(page)
  await expect(page.getByRole('heading', { name: 'Mes projets' })).toBeVisible()
  await ouvrirExemple(page)
  await partagerAvecMoi(page, 'ecriture')
  await expect(page.getByText(/de un autre membre · modification/)).toBeVisible()
  await page.getByRole('button', { name: /^Actions pour Presse hydraulique/ }).click()
  await expect(page.getByRole('button', { name: 'Renommer' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Historique' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Ne plus voir ce projet' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Supprimer' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Partager' })).toHaveCount(0)
  await page.locator('.projet').getByRole('button', { name: /^Presse hydraulique/ }).first().click()
  await page.getByRole('button', { name: 'Modifier le dessin' }).click()
  await expect(page.getByRole('button', { name: '+ Symbole' })).toBeVisible()
  await expect(page.getByText('Lecture seule')).toHaveCount(0)
})

test('mon projet : partager et historique sont proposés, et disent qu’il faut le réseau', async ({ page }) => {
  await connecter(page)
  await expect(page.getByRole('heading', { name: 'Mes projets' })).toBeVisible()
  await ouvrirExemple(page)
  await page.getByRole('button', { name: /^Actions pour Presse hydraulique/ }).click()
  await page.getByRole('button', { name: 'Partager' }).click()
  await expect(page.getByRole('region', { name: /Partage de Presse hydraulique/ })).toContainText('demande le réseau')
  await page.getByRole('button', { name: 'Historique' }).click()
  await expect(page.getByRole('region', { name: /Historique de Presse hydraulique/ })).toContainText('demande le réseau')
  await expect(page.getByRole('heading', { name: 'Partagés avec moi' })).toHaveCount(0)
})

test('le niveau Découverte / Pro est mémorisé', async ({ page }) => {
  await connecter(page)
  await page.getByRole('button', { name: 'Réglages', exact: true }).click()
  await expect(page.getByRole('radio', { name: /Découverte/ })).toBeChecked()
  await page.getByRole('radio', { name: /^Pro/ }).click()
  await expect(page.getByRole('radio', { name: /^Pro/ })).toBeChecked()
  await page.waitForTimeout(300)
  await page.reload()
  await expect(page.getByRole('radio', { name: /^Pro/ })).toBeChecked()
})

test('l’administration des membres n’est pas proposée à un simple membre', async ({ page }) => {
  await connecter(page)
  await expect(page.getByRole('heading', { name: 'Mes projets' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Membres' })).toHaveCount(0)
})

test('l’administrateur voit les membres, et on lui dit quand il faut le réseau', async ({ page }) => {
  await connecter(page, { role: 'admin' })
  await expect(page.getByRole('heading', { name: 'Membres' })).toBeVisible()
  await page.getByRole('button', { name: 'Voir les membres' }).click()
  await expect(page.getByRole('alert')).toContainText('demande le réseau')
})

test('un mot de passe provisoire oblige à en choisir un autre avant de continuer', async ({ page }) => {
  await connecter(page, { doitChangerMdp: true })
  await expect(page.getByRole('heading', { name: 'Choisissez votre mot de passe' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Mes projets' })).toHaveCount(0)
  await page.getByLabel('Nouveau mot de passe').fill('un-bon-mot-de-passe')
  await page.getByLabel('Encore une fois').fill('un-autre-mot-de-passe')
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(page.getByRole('alert')).toContainText('pas identiques')
})

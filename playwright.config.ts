import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  // Edge est déjà installé sur Windows : rien à télécharger.
  use: { baseURL: 'http://localhost:4173', channel: 'msedge' },
  projects: [
    { name: 'pc', use: { ...devices['Desktop Edge'] } },
    { name: 'telephone', use: { ...devices['Pixel 7'] } },
  ],
  // Les tests tournent sans serveur Supabase : tout reste sur l'appareil.
  webServer: { env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_PUBLISHABLE_KEY: '' }, command: 'npm run build && npm run preview -- --port 4173 --strictPort', url: 'http://localhost:4173', timeout: 120_000 },
})

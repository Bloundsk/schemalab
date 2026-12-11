import { useRegisterSW } from 'virtual:pwa-register/react'

export function BandeauMiseAJour() {
  const {
    needRefresh: [nouvelleVersion],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_adresse, enregistrement) {
      if (!enregistrement) return
      const verifier = () => {
        if (navigator.onLine) enregistrement.update().catch(() => {})
      }
      setInterval(verifier, 60 * 60 * 1000)
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') verifier()
      })
    },
  })

  if (!nouvelleVersion) return null
  return (
    <div className="bandeau" role="status">
      <span>Nouvelle version disponible</span>
      <button onClick={() => void updateServiceWorker(true)}>Mettre à jour</button>
    </div>
  )
}

// Lecture à voix haute avec la synthèse vocale du navigateur (API Web Speech, SpeechSynthesis).
// Elle peut manquer sur certains appareils : le texte reste alors affiché, sans erreur.

export const voixDisponible = () => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'

/** Adapte un texte pour qu'une voix de synthèse le lise naturellement (« -K1 » → « K 1 »). */
export function pourLaVoix(texte: string): string {
  return texte
    .replace(/-([A-Z]{1,2})(\d+)/g, '$1 $2')
    .replace(/(\d+)\s*kΩ/g, '$1 kilo-ohms')
    .replace(/(\d+)\s*Ω/g, '$1 ohms')
    .replace(/(\d+)\s*µF/g, '$1 microfarads')
    .replace(/(\d+)\s*nF/g, '$1 nanofarads')
    .replace(/(\d+)\s*kW/g, '$1 kilowatts')
    .replace(/(\d+)\s*mA/g, '$1 milliampères')
    .replace(/(\d+)\s*A\b/g, '$1 ampères')
    .replace(/(\d+)\s*V\b/g, '$1 volts')
    .replace(/(\d+)\s*s\b/g, '$1 secondes')
    .replace(/\bDC\b/g, 'continu')
    .replace(/\s+/g, ' ')
}

function voixFrancaise(): SpeechSynthesisVoice | undefined {
  return window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith('fr'))
}

/** Lit le texte (en coupant ce qui était en cours). `fin` est appelé quand la lecture se termine ou échoue. */
export function lire(texte: string, fin?: () => void): void {
  if (!voixDisponible()) return void fin?.()
  window.speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(pourLaVoix(texte))
  u.lang = 'fr-FR'
  const voix = voixFrancaise()
  if (voix) u.voice = voix
  u.onend = () => fin?.()
  u.onerror = () => fin?.()
  window.speechSynthesis.speak(u)
}

export function arreter(): void {
  if (voixDisponible()) window.speechSynthesis.cancel()
}

const CLE = 'schemalab.voix'
export const voixChoisie = () => localStorage.getItem(CLE) !== '0'
export const choisirVoix = (active: boolean) => localStorage.setItem(CLE, active ? '1' : '0')

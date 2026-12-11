export const CONSIGNES_TEST =
  'Ceci est un test de SchémaLab. Décris en une phrase l’image jointe. ' +
  'Rappel : toute intervention sur une machine commence par la consignation de toutes les énergies.'

/** Dessine une petite image de démonstration. */
export function imageDeTest(): Promise<File> {
  const toile = document.createElement('canvas')
  toile.width = 600
  toile.height = 400
  const c = toile.getContext('2d')!
  c.fillStyle = '#ffffff'
  c.fillRect(0, 0, 600, 400)
  c.strokeStyle = '#111827'
  c.lineWidth = 4
  c.strokeRect(100, 100, 400, 200)
  c.beginPath()
  c.arc(500, 200, 40, 0, Math.PI * 2)
  c.fillStyle = '#ffffff'
  c.fill()
  c.stroke()
  c.fillStyle = '#111827'
  c.font = 'bold 36px sans-serif'
  c.fillText('M', 485, 213)
  c.fillText('SchémaLab : image de test', 70, 60)
  return new Promise((ok, echec) =>
    toile.toBlob((b) => (b ? ok(new File([b], 'schemalab-test.png', { type: 'image/png' })) : echec()), 'image/png'),
  )
}

/** À appeler directement dans un clic (exigence du navigateur). Renvoie le message à afficher. */
export async function envoyerAClaude(image: File): Promise<string> {
  const copie = navigator.clipboard?.writeText(CONSIGNES_TEST).then(
    () => true,
    () => false,
  ) ?? Promise.resolve(false)

  if (/Android/i.test(navigator.userAgent) && navigator.canShare?.({ files: [image] })) {
    try {
      await navigator.share({ files: [image], text: CONSIGNES_TEST })
      return 'Image partagée. Si le texte manque dans Claude, collez-le (appui long → Coller).'
    } catch (erreur) {
      if ((erreur as DOMException).name === 'AbortError') return 'Partage annulé.'
    }
  }

  // Solution de repli (PC, ou partage indisponible)
  window.open('https://claude.ai/new', '_blank', 'noopener')
  const lien = document.createElement('a')
  lien.href = URL.createObjectURL(image)
  lien.download = image.name
  lien.click()
  setTimeout(() => URL.revokeObjectURL(lien.href), 10_000)
  return (await copie)
    ? 'Image téléchargée et consignes copiées. Dans Claude : joignez l’image, puis collez (Ctrl+V).'
    : `Image téléchargée. Dans Claude : joignez l’image et écrivez : « ${CONSIGNES_TEST} »`
}

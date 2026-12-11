export function nouveauJeton(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (o) => o.toString(16).padStart(2, '0')).join('')
}

// Le jeton est placé après « # » : il n'est jamais envoyé à l'hébergeur du site.
export function lienInvitation(adresseAppli: string, jeton: string): string {
  return `${adresseAppli.split('#')[0]}#invitation=${jeton}`
}

export function lireJeton(fragment: string): string | null {
  return /^#invitation=([0-9a-f]{64})$/.exec(fragment)?.[1] ?? null
}

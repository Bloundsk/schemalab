import { useState } from 'react'
import { hacher } from '../../supabase/functions/accepter-invitation/logique.ts'
import { messageInvitation } from '../aide/guide.ts'
import { lienInvitation, nouveauJeton } from '../lib/jeton.ts'
import { supabase } from '../lib/supabase.ts'

export function Inviter() {
  const [lien, setLien] = useState('')
  const [message, setMessage] = useState('')

  async function creer() {
    setLien('')
    setMessage('')
    if (!supabase || !navigator.onLine) return setMessage('Il faut le réseau pour créer une invitation.')
    const jeton = nouveauJeton()
    const { error } = await supabase.from('invitations').insert({ jeton_hash: await hacher(jeton), role: 'membre' })
    if (error) return setMessage('L’invitation n’a pas pu être créée.')
    setLien(lienInvitation(location.href, jeton))
  }

  return (
    <section className="carte">
      <h2>Inviter quelqu’un</h2>
      <button onClick={() => void creer()}>Créer un lien d’invitation</button>
      {lien && (
        <>
          <p className="aide">Valable 7 jours, une seule fois. Envoyez-le à une seule personne.</p>
          <input aria-label="Lien d’invitation" readOnly value={lien} onFocus={(e) => e.target.select()} />
          <button onClick={() => void navigator.clipboard.writeText(lien).then(() => setMessage('Lien copié.'))}>Copier le lien</button>
          <button className="discret" onClick={() => void navigator.clipboard.writeText(messageInvitation(location.href, lien)).then(() => setMessage('Message copié : collez-le dans un message à l’invité.'))}>
            Copier le message avec le guide d’installation
          </button>
        </>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  )
}

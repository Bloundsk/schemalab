// Aide pas à pas pour l'import par Claude. Pas de code, pas de jargon.
export function AideImport() {
  return (
    <section className="carte aide-import" aria-label="Aide pour l’import">
      <h3>Comment ça marche</h3>
      <p className="aide">
        SchémaLab ne parle jamais à Claude tout seul : c’est vous qui lui envoyez la photo, avec votre propre compte Claude (la version gratuite suffit), puis qui recopiez sa réponse ici. Rien n’est enregistré avant que vous ayez tout vérifié.
      </p>
      <details>
        <summary>Sur un téléphone Android</summary>
        <ol>
          <li>Touchez <strong>Prendre une photo</strong> (ou <strong>Choisir un fichier</strong>). Cadrez bien, sans reflet, le schéma entier bien à plat.</li>
          <li>Choisissez ce que contient l’image, puis touchez <strong>Envoyer à Claude</strong>.</li>
          <li>Dans la liste qui s’ouvre, touchez l’application <strong>Claude</strong>. Les consignes sont aussi copiées : si elles n’apparaissent pas dans le message, collez-les (appui long dans la zone de texte, puis « Coller »).</li>
          <li>Envoyez le message. Attendez la réponse de Claude (un grand bloc de texte).</li>
          <li>Dans la réponse de Claude, touchez <strong>Copier</strong> (ou appuyez longuement sur le bloc, puis « Copier »).</li>
          <li>Revenez dans SchémaLab et touchez <strong>Coller la réponse</strong>, puis <strong>Vérifier la réponse</strong>.</li>
        </ol>
      </details>
      <details>
        <summary>Sur un ordinateur</summary>
        <ol>
          <li>Cliquez sur <strong>Choisir un fichier</strong> (photo, capture, PDF, DWG ou DXF).</li>
          <li>Choisissez ce que contient l’image, puis cliquez sur <strong>Envoyer à Claude</strong>.</li>
          <li>L’appli copie les consignes, télécharge l’image dans votre dossier Téléchargements et ouvre claude.ai dans un nouvel onglet. Connectez-vous à votre compte Claude si besoin.</li>
          <li>Dans claude.ai : glissez l’image téléchargée dans la zone de message, puis collez les consignes (Ctrl + V) et envoyez.</li>
          <li>Dans la réponse de Claude, cliquez sur <strong>Copier</strong> au-dessus du bloc de texte.</li>
          <li>Revenez dans SchémaLab, cliquez sur <strong>Coller la réponse</strong> (ou collez avec Ctrl + V dans la zone), puis sur <strong>Vérifier la réponse</strong>.</li>
        </ol>
      </details>
      <details>
        <summary>Conseils pour une bonne lecture</summary>
        <ul>
          <li>Une photo nette, bien éclairée, sans ombre ni reflet. Pour un grand plan, une image par feuille.</li>
          <li>Les petits repères (-Q1, -K2…) doivent rester lisibles. Au besoin, rapprochez-vous.</li>
          <li>Pour un fichier DWG ou DXF : il est lu sur votre appareil, rien ne part. S’il ne s’ouvre pas, enregistrez-le en DXF, ou faites-en un PDF.</li>
          <li>Claude peut se tromper. C’est pour cela que chaque élément douteux est signalé : corrigez-le avant d’enregistrer.</li>
        </ul>
      </details>
      <details>
        <summary>Sécurité</summary>
        <ul>
          <li>Un schéma importé n’est qu’une aide à la lecture : il ne remplace pas le schéma officiel de la machine.</li>
          <li>Les défauts repérés sur une carte électronique sont seulement indicatifs. Ils ne remplacent pas la vérification par un professionnel.</li>
          <li>Avant toute intervention : consignation de toutes les énergies. Ne contournez, ne shuntez et ne forcez jamais une sécurité.</li>
        </ul>
      </details>
    </section>
  )
}

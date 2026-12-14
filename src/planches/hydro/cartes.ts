// Pastille d'état et cartes d'un circuit hydraulique.
import { positionRepos, type Calcul, type EtatH } from './moteur.ts'
import type { Piece, PlancheHydro } from './types.ts'

const STATUTS: Record<Calcul['statut'], { texte: string; ton: string }> = {
  idle: { texte: 'Circuit au repos', ton: 'attente' },
  load: { texte: 'Pompe en charge', ton: 'marche' },
  move: { texte: 'Mouvement en cours', ton: 'marche' },
  relief: { texte: 'Limiteur ouvert', ton: 'inverse' },
  fault: { texte: 'Défaut : pression non limitée', ton: 'defaut' },
}

export const pastille = (c: Calcul) => STATUTS[c.statut]

export function cartes(p: PlancheHydro, etat: EtatH, c: Calcul) {
  const r = Math.round
  const liste: { titre: string; valeur: string; teinte: string; large?: boolean }[] = []
  const de = (type: Piece['type']) => p.parts.filter((q) => q.type === type)
  const pression = (net: string) => r(c.pression[c.net(net)]!)
  for (const q of de('pump')) {
    const x = c.pompes.find((y) => y.id === q.id)!
    liste.push({ titre: `${q.id} — pompe`, valeur: x.marche ? `${r(x.debit)} L/min · ${r(x.pression)} bar` : 'Arrêtée', teinte: x.marche ? 'vert' : '' })
  }
  liste.push({ titre: 'Pression max. du circuit', valeur: `${r(c.pmaxVue)} bar`, teinte: c.pmaxVue > 0.8 * p.pmax ? 'orange' : 'ciel' })
  for (const q of de('relief')) {
    const ouvert = c.limiteurs[q.id]
    liste.push({ titre: `${q.id} — limiteur`, valeur: ouvert ? `OUVERT · ${r(ouvert)} L/min` : `Fermé · ${r(q.tare ?? +(etat[q.setting ?? ''] ?? 0))} bar`, teinte: ouvert ? 'ambre' : '' })
  }
  for (const q of de('accu')) {
    const stock = r((etat[`acc_${q.id}`] as number) || 0)
    liste.push({ titre: `${q.id} — accumulateur`, valeur: stock > 5 ? `${stock} bar en réserve` : 'Vide', teinte: stock > 5 ? 'orange' : '' })
  }
  for (const q of de('dcv')) liste.push({ titre: `${q.id} — distributeur`, valeur: q.positions![c.cases[q.id] ?? positionRepos(q)]!.name, teinte: '', large: true })
  for (const q of de('cyl')) {
    const v = c.vitesse[q.id]
    liste.push({ titre: `${q.id} — vérin`, valeur: `${r((etat[`pos_${q.id}`] as number) || 0)} / ${q.stroke} mm${v ? ` · ${r(Math.abs(v))} mm/s ${v > 0 ? '→' : '←'}` : ''}`, teinte: v ? 'vert' : '' })
    liste.push({ titre: `${q.id} — pressions`, valeur: `piston ${pression(q.a!)} · tige ${pression(q.b!)} bar`, teinte: 'ciel' })
  }
  for (const q of de('hmotor')) {
    const v = c.regime[q.id]
    liste.push({ titre: `${q.id} — moteur`, valeur: v ? `${r(Math.abs(v))} tr/min · ${v > 0 ? 'sens A→B' : 'sens B→A'}` : 'À l’arrêt', teinte: v ? 'vert' : '' })
  }
  return liste
}

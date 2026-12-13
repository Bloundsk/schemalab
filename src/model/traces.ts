// Tracé des fils : points de passage, et points de dérivation (les « ronds » du plan).
export type Point = [number, number]

/** Coude où deux fils partis du même point se séparent ; null s'ils se séparent dès le départ. */
export function derivation(a: Point[], b: Point[]): Point | null {
  if (a.length < 2 || b.length < 2 || a[0]![0] !== b[0]![0] || a[0]![1] !== b[0]![1]) return null
  let commun = a[0]!
  for (let i = 1; i < a.length && i < b.length; i++) {
    const [p, q] = [a[i]!, b[i]!]
    const sens = (pt: Point) => [Math.sign(pt[0] - commun[0]), Math.sign(pt[1] - commun[1])].join()
    if (sens(p) !== sens(q)) break
    if (p[0] === q[0] && p[1] === q[1]) {
      commun = p
      continue
    }
    // Même direction, longueurs différentes : la séparation est au point le plus proche.
    const d = (pt: Point) => Math.abs(pt[0] - commun[0]) + Math.abs(pt[1] - commun[1])
    commun = d(p) < d(q) ? p : q
    break
  }
  return commun === a[0] ? null : commun
}

/** Tous les points de dérivation d'un ensemble de fils. */
export function derivations(chemins: Point[][]): Point[] {
  const trouves = new Map<string, Point>()
  for (let i = 0; i < chemins.length; i++)
    for (let j = i + 1; j < chemins.length; j++) {
      const p = derivation(chemins[i]!, chemins[j]!)
      if (p) trouves.set(p.join(), p)
    }
  return [...trouves.values()]
}

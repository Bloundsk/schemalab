import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { aplatir, nettoyerTexte, rendre } from '../src/relais/cao.ts'

const db = (entities: unknown[], blocs: { name: string; entities: unknown[] }[] = []) =>
  ({ entities, tables: { BLOCK_RECORD: { entries: blocs } } }) as never

describe('rendu des fichiers de CAO', () => {
  it('nettoie les codes de mise en forme des textes', () => {
    expect(nettoyerTexte('{\\fArial|b0;-Q1}\\PContacteur\\U+00E9')).toBe('-Q1 Contacteuré')
    expect(nettoyerTexte('  a   b ')).toBe('a b')
  })
  it('dessine lignes, cercles, arcs, polylignes et textes, et relève les textes', () => {
    const r = rendre(
      db([
        { type: 'LINE', startPoint: { x: 0, y: 0 }, endPoint: { x: 100, y: 0 } },
        { type: 'CIRCLE', center: { x: 50, y: 50 }, radius: 10 },
        { type: 'ARC', center: { x: 0, y: 0 }, radius: 5, startAngle: 0, endAngle: Math.PI },
        { type: 'LWPOLYLINE', flag: 1, vertices: [{ x: 0, y: 0, bulge: 0 }, { x: 10, y: 0, bulge: 0.5 }, { x: 10, y: 10, bulge: 0 }] },
        { type: 'TEXT', text: '-K1', startPoint: { x: 5, y: 5 }, textHeight: 3, rotation: 0 },
        { type: 'MTEXT', text: '\\PCommande', insertionPoint: { x: 5, y: 20 }, textHeight: 3, rotation: 0 },
      ]),
    )
    expect(r.elements).toBe(6)
    expect(r.textes).toEqual(['-K1', 'Commande'])
    expect(r.svg).toMatch(/^<svg [^>]*viewBox="[-\d. ]+"/)
    expect(r.svg).toContain('<polyline')
    expect(r.svg).toContain('>-K1</text>')
    expect(r.svg).not.toMatch(/NaN|Infinity/)
  })
  it('déplie les blocs (INSERT) avec échelle et rotation', () => {
    const traces = aplatir(
      db(
        [{ type: 'INSERT', name: 'FUSIBLE', insertionPoint: { x: 100, y: 0 }, xScale: 2, yScale: 2, rotation: Math.PI / 2, attribs: [] }],
        [{ name: 'FUSIBLE', entities: [{ type: 'LINE', startPoint: { x: 0, y: 0 }, endPoint: { x: 10, y: 0 } }] }],
      ),
    )
    expect(traces).toHaveLength(1)
    const [t] = traces
    if (t?.t !== 'ligne') throw new Error('ligne attendue')
    expect(t.pts[0]).toMatchObject({ x: 100, y: 0 })
    expect(t.pts[1]?.x).toBeCloseTo(100, 6)
    expect(t.pts[1]?.y).toBeCloseTo(20, 6)
  })
  it('ne boucle pas sur un bloc qui s’appelle lui-même, et ignore ce qu’il ne connaît pas', () => {
    const r = rendre(
      db(
        [{ type: 'INSERT', name: 'A', insertionPoint: { x: 0, y: 0 }, xScale: 1, yScale: 1, rotation: 0, attribs: [] }, { type: 'SPLINE' }, { type: 'LINE', startPoint: { x: 0, y: 0 }, endPoint: { x: 1, y: 1 } }],
        [{ name: 'A', entities: [{ type: 'INSERT', name: 'A', insertionPoint: { x: 1, y: 0 }, xScale: 1, yScale: 1, rotation: 0, attribs: [] }, { type: 'LINE', startPoint: { x: 0, y: 0 }, endPoint: { x: 1, y: 0 } }] }],
      ),
    )
    expect(r.elements).toBeGreaterThan(1)
    expect(r.elements).toBeLessThan(50)
  })
  it('un dessin vide donne un rendu vide', () => {
    expect(rendre(db([]))).toEqual({ svg: '', textes: [], elements: 0 })
  })
  it('lit un vrai fichier DXF avec le moteur WebAssembly', async () => {
    const { createModule, Dwg_File_Type, LibreDwg } = await import('@mlightcad/libredwg-web')
    const wasm = readFileSync('node_modules/@mlightcad/libredwg-web/wasm/libredwg-web.wasm')
    const libredwg = LibreDwg.createByWasmInstance(await createModule({ wasmBinary: wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength) } as never))
    const dxf = ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1015', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES', '0', 'LINE', '5', 'A0', '100', 'AcDbEntity', '8', '0', '100', 'AcDbLine', '10', '0.0', '20', '0.0', '30', '0.0', '11', '100.0', '21', '50.0', '31', '0.0', '0', 'TEXT', '5', 'A1', '100', 'AcDbEntity', '8', '0', '100', 'AcDbText', '10', '10.0', '20', '10.0', '30', '0.0', '40', '5.0', '1', '-Q1', '100', 'AcDbText', '0', 'ENDSEC', '0', 'EOF', ''].join('\n')
    const donnees = libredwg.dwg_read_data(dxf, Dwg_File_Type.DXF)
    expect(donnees).toBeDefined()
    const rendu = rendre(libredwg.convert(donnees!))
    libredwg.dwg_free(donnees!)
    expect(rendu.textes).toContain('-Q1')
    expect(rendu.elements).toBeGreaterThanOrEqual(2)
  })
})

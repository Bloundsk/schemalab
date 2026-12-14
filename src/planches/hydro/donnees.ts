// Tes deux circuits hydrauliques : mêmes positions, mêmes réglages, mêmes textes.
import type { Point } from '../types.ts'
import type { Piece, PlancheHydro } from './types.ts'

const HY_LEGEND = [{ color: '#38bdf8', label: 'Basse pression / retour réservoir' }, { color: '#a3e635', label: 'Pression moyenne' }, { color: '#facc15', label: 'Pression soutenue' }, { color: '#ef4444', label: 'Pression élevée (près du tarage)' }];

function hydBase(kind: 'cyl' | 'motor') {
  const motor = kind === 'motor';
  const parts: Piece[] = [], wires: PlancheHydro['wires'] = [], dots: Point[] = [];
  const W = function (net: string, pts: Point[]) { wires.push({ net: net, pts: pts }); };
  parts.push({ id: 'T1', type: 'tank', x: 110, y: 560, net: 'T', name: 'Réservoir d\'huile', desc: 'Stocke l\'huile à la pression atmosphérique. Tout le retour d\'huile y revient.' });
  parts.push({ id: 'PU1', type: 'pump', x: 110, y: 470, in: 'T', out: 'P0', flow: 'DEB', run: 'POMPE', name: 'Pompe à cylindrée fixe', desc: 'Entraînée par un moteur électrique, elle aspire l\'huile du réservoir et fournit un débit constant. Elle crée le débit, pas la pression : la pression vient de la résistance du circuit.' });
  parts.push({ id: 'F1', type: 'filter', x: 110, y: 400, rot: 270, a: 'P0', b: 'P', name: 'Filtre de refoulement', desc: 'Retient les impuretés de l\'huile avant les composants sensibles.' });
  parts.push({ id: 'L1', type: 'relief', x: 210, y: 375, a: 'P', b: 'T', setting: 'REG', name: 'Limiteur de pression', desc: 'Soupape de sécurité : s\'ouvre quand la pression atteint son tarage et renvoie l\'excès de débit au réservoir. Sans lui, la pression monterait jusqu\'à la rupture.' });
  parts.push({ id: 'G1', type: 'gauge', x: 60, y: 320, net: 'P', max: 250, name: 'Manomètre du circuit', desc: 'Indique la pression à la sortie de la pompe.' });
  const x0 = 330;
  const d: Piece = { id: 'D1', type: 'dcv', x: x0, y: 120, s: 60, ports: { P: motor ? 'P2' : 'P', T: 'T', A: 'A', B: 'B' }, name: 'Distributeur 4/3 à commande électrique',
    desc: motor ? 'Centre ouvert (« tandem ») : au repos la pompe débite directement au réservoir sans pression, et le moteur est bloqué. Y1 et Y2 choisissent le sens de rotation.'
                : 'Centre fermé : au repos tous les orifices sont bloqués, le vérin est verrouillé et la pompe passe par le limiteur. Y1 fait sortir la tige, Y2 la fait rentrer.',
    positions: [
      { name: motor ? 'Y1 actionné : sens horaire' : 'Y1 actionné : sortie de tige', when: 'Y1 && !Y2', label: 'Y1', links: [['P', 'A'], ['B', 'T']] },
      { name: motor ? 'Repos : centre ouvert (pompe en décharge)' : 'Repos : centre fermé', default: true,
        links: motor ? [['P', 'T'], ['A', null], ['B', null]] : [['P', null], ['T', null], ['A', null], ['B', null]] },
      { name: motor ? 'Y2 actionné : sens anti-horaire' : 'Y2 actionné : rentrée de tige', when: 'Y2 && !Y1', label: 'Y2', links: [['P', 'B'], ['A', 'T']] }] };
  parts.push(d);
  // lignes communes
  W('T', [[110, 490], [110, 566]]);
  W('T', [[210, 390], [210, 566], [110, 566]]);
  W('T', [[435, 180], [435, 566], [110, 566]]);
  W('P0', [[110, 450], [110, 418]]);
  W('P', [[110, 382], [110, 350]]);
  W('P', [[110, 350], [110, 330], [210, 330]]);
  W('P', [[210, 330], [210, 360]]);
  W('P', [[110, 350], [60, 350], [60, 334]]);
  dots.push([110, 566], [110, 350], [210, 330]);
  if (!motor) {
    parts.push({ id: 'R1', type: 'throttle', x: 360, y: 92, a: 'A2', b: 'A', opening: 'OUV', name: 'Étrangleur réglable', desc: 'Réduit la section de passage : il limite le débit et donc la vitesse du vérin. L\'huile en trop repart par le limiteur.' });
    parts.push({ id: 'G2', type: 'gauge', x: 270, y: 130, rot: 180, net: 'A2', max: 250, name: 'Manomètre côté piston', desc: 'Pression dans la chambre du piston (côté fond).' });
    parts.push({ id: 'V1', type: 'cyl', x: 290, y: 30, w: 240, h: 36, a: 'A2', b: 'B', bore: 63, rod: 36, stroke: 400, load: 'CHG', loadRet: 0, init: 0, name: 'Vérin double effet', desc: 'Alésage 63 mm, tige 36 mm, course 400 mm. La pression agit sur le piston : force = pression × surface. Sortie : chambre piston (côté fond) ; rentrée : chambre côté tige.' });
    W('P', [[210, 330], [405, 330], [405, 180]]);
    W('A', [[405, 120], [405, 92], [378, 92]]);
    W('A2', [[342, 92], [306, 92]]);
    W('A2', [[306, 92], [306, 66]]);
    W('A2', [[306, 92], [270, 92], [270, 116]]);
    W('B', [[435, 120], [435, 106], [514, 106], [514, 66]]);
    dots.push([306, 92]);
  } else {
    parts.push({ id: 'R1', type: 'throttle', x: 300, y: 330, a: 'P', b: 'P2', opening: 'OUV', name: 'Réducteur de débit', desc: 'Étrangleur placé sur l\'alimentation : il limite le débit envoyé au moteur et donc sa vitesse. L\'excédent passe par le limiteur.' });
    parts.push({ id: 'M1', type: 'hmotor', x: 620, y: 60, r: 30, a: 'A', b: 'B', disp: 16, load: 'CHG', name: 'Moteur hydraulique', desc: 'Cylindrée 16 cm³/tr. Vitesse = débit ÷ cylindrée ; couple = pression × cylindrée ÷ 20π. Il tourne dans un sens ou dans l\'autre selon l\'orifice alimenté.' });
    wires.push({ net: 'P', pts: [[210, 330], [282, 330]] });
    W('P2', [[318, 330], [405, 330], [405, 180]]);
    W('A', [[405, 120], [405, 86], [605, 86]]);
    W('B', [[435, 120], [435, 104], [635, 104], [635, 86]]);
  }
  return { parts: parts, wires: wires, dots: dots };
}
function hydInputs(motor: boolean): PlancheHydro['inputs'] {
  const ins: PlancheHydro['inputs'] = [
    { id: 'POMPE', kind: 'toggle', default: false, tone: 'main', place: 'toolbar', label: 'Pompe', onLabel: 'Pompe : MARCHE', offLabel: 'Pompe : ARRÊT', logOn: 'Pompe démarrée.', logOff: 'Pompe arrêtée.', name: 'Moteur de la pompe', desc: 'Démarre ou arrête la pompe.', hits: [[78, 444, 64, 52]] },
    { id: 'Y1', kind: 'toggle', default: false, tone: 'start', place: 'toolbar', label: 'Y1', onLabel: motor ? 'Y1 : horaire' : 'Y1 : sortie', offLabel: 'Y1 : repos', logOn: motor ? 'Électro Y1 excitée : sens horaire.' : 'Électro Y1 excitée : le distributeur envoie l\'huile côté piston.', logOff: 'Électro Y1 relâchée.', name: 'Électroaimant Y1', desc: motor ? 'Commande le sens horaire.' : 'Commande la sortie de tige.', hits: [[304, 128, 28, 44]] },
    { id: 'Y2', kind: 'toggle', default: false, tone: 'start2', place: 'toolbar', label: 'Y2', onLabel: motor ? 'Y2 : anti-horaire' : 'Y2 : rentrée', offLabel: 'Y2 : repos', logOn: motor ? 'Électro Y2 excitée : sens anti-horaire.' : 'Électro Y2 excitée : le distributeur envoie l\'huile côté tige.', logOff: 'Électro Y2 relâchée.', name: 'Électroaimant Y2', desc: motor ? 'Commande le sens anti-horaire.' : 'Commande la rentrée de tige.', hits: [[508, 128, 28, 44]] },
    { id: 'DEB', kind: 'range', min: 2, max: 30, step: 1, default: 12, unit: 'L/min', label: 'Débit' },
    { id: 'REG', kind: 'range', min: 40, max: 250, step: 5, default: 120, unit: 'bar', label: 'Tarage' },
    { id: 'OUV', kind: 'range', min: 0, max: 100, step: 5, default: 100, unit: '%', label: 'Étrangleur' }];
  ins.push(motor ? { id: 'CHG', kind: 'range', min: 0, max: 100, step: 1, default: 20, unit: 'N·m', label: 'Couple résistant' }
                 : { id: 'CHG', kind: 'range', min: 0, max: 60000, step: 500, default: 10000, unit: 'N', label: 'Charge' });
  return ins;
}
function hydCylSchema(): PlancheHydro {
  const b = hydBase('cyl');
  return { id: 'hydr-verin', name: 'Hydraulique — vérin et distributeur 4/3', 
    description: 'Pompe, limiteur de pression, distributeur 4/3 centre fermé, étrangleur et vérin double effet. Démarrez la pompe, actionnez Y1 / Y2 et réglez débit, tarage, étrangleur et charge.',
    hint: 'Pompe → Y1 (sortie) / Y2 (rentrée)', viewBox: [0, 0, 860, 610], pmax: 250, 
    parts: b.parts, wires: b.wires, dots: b.dots, inputs: hydInputs(false),     legend: HY_LEGEND,
    notes: ['Force du vérin = pression × surface du piston (10000 N sur 63 mm donnent environ 32 bar).',
            'Vitesse de la tige = débit ÷ surface : plus le débit est faible ou l\'étrangleur fermé, plus la tige est lente.',
            'Si la charge demande plus de pression que le tarage du limiteur, la tige ne bouge plus et tout le débit retourne au réservoir.',
            'Au repos (centre fermé) le vérin est verrouillé : l\'huile piégée maintient la charge.',
            'Simulation simplifiée à but pédagogique : pertes de charge et compressibilité de l\'huile négligées.'] };
}
function hydMotorSchema(): PlancheHydro {
  const b = hydBase('motor');
  return { id: 'hydr-moteur', name: 'Hydraulique — moteur et centre ouvert', 
    description: 'Moteur hydraulique alimenté par un distributeur 4/3 à centre ouvert (tandem) avec étrangleur sur l\'alimentation. Observez la pompe en décharge au repos et l\'inversion du sens de rotation.',
    hint: 'Pompe → Y1 (horaire) / Y2 (anti-horaire)', viewBox: [0, 0, 760, 610], pmax: 250, 
    parts: b.parts, wires: b.wires, dots: b.dots, inputs: hydInputs(true),     legend: HY_LEGEND,
    notes: ['Centre ouvert : au repos la pompe renvoie son huile directement au réservoir, sous quelques bars seulement (pas d\'énergie gaspillée en pression).',
            'Vitesse du moteur = débit ÷ cylindrée (12 L/min et 16 cm³ donnent 750 tr/min).',
            'Couple = pression × cylindrée ÷ 20π : un couple résistant plus grand demande plus de pression.',
            'Fermez l\'étrangleur : le débit vers le moteur diminue (il ralentit) et le reste passe par le limiteur.',
            'Simulation simplifiée à but pédagogique : pertes de charge et rendement négligés.'] };
}

export const verin = hydCylSchema()
export const moteurHydro = hydMotorSchema()

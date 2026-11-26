import type {
  AcMeters, ComplexPoint, DiagnosticItem, SimulationInput, Slice2Snapshot, TerminalId, WindingConnection,
} from '../contracts/types';
import { STANDARD_NMEL_PARAMS } from '../calibration/standardNmelParams';
import { solverDiagnostic, wireIdsFor, wiringDiagnostics } from '../core/diagnostics';
import { add, angleDeg, complex, divide, magnitude, scale, solveComplexMna } from '../core/mnaComplex';
import type { ComplexVoltageSource, CoupledAdmittance } from '../core/mnaComplex';
import { buildNetlist } from '../core/netlist';
import type { Netlist } from '../core/netlist';

type AcInput = Extract<SimulationInput, { sliceId: 'transformer-vector-group' }>;
type TerminalPair = readonly [TerminalId, TerminalId];
type PhaseTerminals = readonly [TerminalId, TerminalId, TerminalId];
type Windings = readonly [TerminalPair, TerminalPair, TerminalPair];

const params = STANDARD_NMEL_PARAMS.ac;
const feed = ['AC_U', 'AC_V', 'AC_W'] as const;
const primary = [['XF_1U1', 'XF_1U2'], ['XF_1V1', 'XF_1V2'], ['XF_1W1', 'XF_1W2']] as const;
const secondary = [['XF_2U1', 'XF_2U2'], ['XF_2V1', 'XF_2V2'], ['XF_2W1', 'XF_2W2']] as const;
const meter = ['AC_V_POS', 'AC_V_NEG'] as const;
const commonPair = ['XF_1U1', 'XF_2U1'] as const;
const delta11 = [['XF_2U1', 'XF_2V2'], ['XF_2V1', 'XF_2W2'], ['XF_2W1', 'XF_2U2']] as const;
const sourceNeutral = '交流电源内部中性点';

function ends(windings: Windings, side: 0 | 1): PhaseTerminals {
  return [windings[0][side], windings[1][side], windings[2][side]];
}

function inspectSide(netlist: Netlist, windings: Windings, externalTerminals: readonly TerminalId[]) {
  const heads = ends(windings, 0);
  const tails = ends(windings, 1);
  const all = windings.flat();
  const groups = new Map<TerminalId, TerminalId[]>();
  for (const terminal of all) {
    const node = netlist.node(terminal);
    const peers = groups.get(node) ?? [];
    peers.push(terminal);
    groups.set(node, peers);
  }

  const openDelta = groups.size === 4
    && [...groups.values()].filter(group => group.length === 2).length === 2
    && windings.every(pair => pair.some(terminal => groups.get(netlist.node(terminal))!.length === 2));
  let connection: WindingConnection = 'open';
  let lines = heads;
  let neutral: TerminalId | null = null;
  let ringPolarityError = false;

  if (windings.some(pair => netlist.same(...pair))) {
    connection = 'shorted';
  } else if (groups.size === 4 && [...groups.values()].some(group => group.length === 3)) {
    if (heads.every(head => netlist.same(heads[0], head))) {
      connection = 'Y';
      neutral = heads[0];
      lines = tails;
    } else if (tails.every(tail => netlist.same(tails[0], tail))) {
      connection = 'Y';
      neutral = tails[0];
    } else {
      connection = 'invalid';
    }
  } else if (groups.size === 3 && [...groups.values()].every(group => group.length === 2)) {
    connection = 'D';
    ringPolarityError = [...groups.values()].some(group => group.every(terminal => heads.includes(terminal))
      || group.every(terminal => tails.includes(terminal)));
    // 三角形节点同时包含首尾端，按电源或跨侧参考导线实际接入的端子取出线顺序。
    const hasExternalLead = (terminals: PhaseTerminals) => netlist.wires.some(({ from, to }) =>
      (terminals.includes(from) && externalTerminals.includes(to))
      || (terminals.includes(to) && externalTerminals.includes(from)));
    if (!hasExternalLead(heads) && hasExternalLead(tails)) lines = tails;
  } else if (groups.size <= 4 && !openDelta) {
    connection = 'invalid';
  }

  const joins = [...groups.values()].flatMap(group => group.slice(1).map(terminal => [group[0], terminal] as const));
  return { connection, heads, lines, neutral, ringPolarityError, joins };
}

export function simulateTransformer({ sliceId, wires, controls }: AcInput): Slice2Snapshot {
  const netlist = buildNetlist(sliceId, wires);
  const diagnosticList: DiagnosticItem[] = wiringDiagnostics(netlist);
  const primaryTerminals = [...primary.flat(), ...feed];
  const hv = inspectSide(netlist, primary, feed);
  const lv = inspectSide(netlist, secondary, primaryTerminals);
  const hvWiring = feed.map((terminal, i) => [terminal, hv.lines[i]] as const);
  const feedShorts: TerminalPair[] = [[feed[0], feed[1]], [feed[0], feed[2]], [feed[1], feed[2]]];
  const shortedFeed = feedShorts.filter(pair => netlist.same(...pair));
  const hvSupply = hvWiring.every(pair => netlist.same(...pair));
  const expectedDelta = delta11.every(([a, b]) => netlist.same(a, b));
  const lvGroup = controls.targetGroup === 'YY12' ? lv.connection === 'Y' && lv.neutral === secondary[0][1]
    : lv.connection === 'D' && lv.lines[0] === secondary[0][0] && expectedDelta;
  const referenceJoined = netlist.same(...commonPair);
  const validVoltage = Number.isFinite(controls.acLineVoltageV) && controls.acLineVoltageV >= 0;
  const configuredVoltage = validVoltage ? Math.min(controls.acLineVoltageV, params.teaching.maximumLineVoltageV) : 0;
  const requestedVoltage = controls.mainPowerOn ? configuredVoltage : 0;
  const crossTies = new Map<TerminalId, TerminalPair>();
  for (const first of primaryTerminals) {
    for (const second of secondary.flat()) {
      if (netlist.same(first, second) && !crossTies.has(netlist.node(first))) {
        crossTies.set(netlist.node(first), [first, second]);
      }
    }
  }
  const shortedWindings = [...primary, ...secondary].filter(([a, b]) => netlist.same(a, b));
  const addProtection = (code: string, title: string, message: string, pairs: readonly TerminalPair[]) => {
    diagnosticList.push({
      code, title, message, severity: controls.mainPowerOn ? 'trip' : 'error',
      terminals: [...new Set(pairs.flat())], wireIds: wireIdsFor(netlist, pairs),
    });
  };
  if (shortedFeed.length) {
    addProtection('AC_SOURCE_SHORT', '交流电源相间短路', '三相电源有两相被导线直接连在一起，请拆除相间短接。', shortedFeed);
  }
  if (crossTies.size > 1) {
    addProtection('AC_MULTIPLE_CROSS_TIES', '变压器跨侧短路', '原边和副边只允许连接一个测量公共点，请拆除额外的跨侧导线。', [...crossTies.values()]);
  }
  if (shortedWindings.length) {
    addProtection('AC_WINDING_SHORT', '变压器绕组端子被短接', '同一个绕组的首端和尾端被导线直接连通，请检查接线。', shortedWindings);
  }
  let dangerous = shortedFeed.length > 0 || crossTies.size > 1 || shortedWindings.length > 0;

  // 每相将副边漏阻抗折算到原边，按匝比回写副边电流。励磁支路只接原边。
  const ratio = params.nominal.turnsRatio;
  const referredZ = add(params.fit.primaryLeakageOhm, scale(params.fit.secondaryLeakageOhm, ratio ** 2));
  const y = divide(complex(1), referredZ);
  const crossY = scale(y, -ratio);
  const primaryPorts = primary.map(([a, b]) => netlist.pair(a, b));
  const windingAdmittances: CoupledAdmittance[] = primaryPorts.map((port, i) => ({
    ports: [port, netlist.pair(secondary[i][0], secondary[i][1])],
    matrix: [[add(y, params.fit.magnetizingAdmittanceS), crossY], [crossY, scale(y, ratio ** 2)]],
  }));
  // 零序分量等于三相绕组电压的平均值，均衡三相时此支路电流为零。
  const zeroSequenceTerm = scale(params.fit.zeroSequenceExtraAdmittanceS, 1 / 3);
  const admittances: CoupledAdmittance[] = [...windingAdmittances, {
    ports: primaryPorts,
    matrix: primaryPorts.map(() => primaryPorts.map(() => zeroSequenceTerm)),
  }];
  const solve = (lineVoltage: number) => {
    const sourcesByNode = new Map<string, ComplexVoltageSource>();
    feed.forEach((terminal, i) => {
      const angle = [0, -2 * Math.PI / 3, 2 * Math.PI / 3][i];
      const phase = lineVoltage / Math.sqrt(3);
      const node = netlist.node(terminal);
      sourcesByNode.set(node, { nodes: [node, sourceNeutral], volts: complex(phase * Math.cos(angle), phase * Math.sin(angle)) });
    });
    return solveComplexMna({
      nodes: [...netlist.nodes, sourceNeutral],
      references: [netlist.node(feed[0]), netlist.node(lv.lines[0])],
      admittances, sources: [...sourcesByNode.values()],
    });
  };

  const reversedRing = hv.ringPolarityError || lv.ringPolarityError;
  let solution: ReturnType<typeof solveComplexMna> | undefined;
  let phaseProbe: ReturnType<typeof solveComplexMna> | undefined;
  let ringTrip = false;
  try {
    if (!validVoltage) throw new Error('交流电压数值无效');
    if (!dangerous && requestedVoltage > 0) {
      solution = solve(requestedVoltage);
      const commonModeCurrents = solution.branchCurrents[windingAdmittances.length];
      const windingOvercurrent = solution.branchCurrents.slice(0, windingAdmittances.length).some(([p, s], i) =>
        magnitude(add(p, commonModeCurrents[i])) > params.teaching.primaryTripA || magnitude(s) > params.teaching.secondaryTripA);
      const sourceOvercurrent = solution.sourceCurrents.some(current => magnitude(current) > params.teaching.primaryTripA);
      dangerous = windingOvercurrent || sourceOvercurrent;
      if (dangerous) {
        ringTrip = reversedRing && windingOvercurrent;
        const ringPairs = [...(hv.ringPolarityError ? hv.joins : []), ...(lv.ringPolarityError ? lv.joins : [])];
        addProtection(ringTrip ? 'AC_DELTA_CIRCULATION' : 'AC_OVERCURRENT',
          ringTrip ? '三角形绕组严重环流' : '变压器过流',
          ringTrip ? 'Δ 接法绕组极性接反产生严重环流短路，请立即检查首末端连接！'
            : '电源或绕组电流超过教学保护阈值，已切断电源，请检查两侧接线。',
          ringTrip ? ringPairs : [...hvWiring, ...hv.joins, ...lv.joins, ...crossTies.values()]);
        solution = undefined;
      }
    }
    solution ??= solve(0);
    if (!dangerous && hvSupply && !reversedRing && hv.connection !== 'open' && lv.connection !== 'open') {
      phaseProbe = requestedVoltage > 0 ? solution : solve(1);
    }
  } catch {
    diagnosticList.push(solverDiagnostic());
  }
  if (reversedRing && !ringTrip) {
    const pairs = [...(hv.ringPolarityError ? hv.joins : []), ...(lv.ringPolarityError ? lv.joins : [])];
    diagnosticList.push({
      code: 'AC_DELTA_REVERSED_WINDING', severity: 'warning', title: '三角形绕组极性异常',
      message: '发现首端对首端或尾端对尾端的三角形连接，升压可能产生严重环流，请检查连接。',
      terminals: [...new Set(pairs.flat())], wireIds: wireIdsFor(netlist, pairs),
    });
  }
  if (hv.connection === 'open' || lv.connection === 'open') {
    diagnosticList.push({
      code: 'AC_GROUP_INCOMPLETE', severity: 'info', title: '绕组联接尚未完成',
      message: '请按目标组别接好绕组端子。开口绕组缺少闭合通路，无法按完整三相组别判读。',
    });
  }

  const voltage = (a: TerminalId, b: TerminalId, result = solution) => result?.voltage(netlist.pair(a, b)) ?? null;
  const absolute = (a: TerminalId, b: TerminalId) => {
    const value = voltage(a, b);
    return value === null ? null : magnitude(value);
  };
  let clockHour: number | null = null;
  let detectedGroup = '未成组/接线不完整';
  if (phaseProbe && (hv.connection === 'Y' || hv.connection === 'D') && (lv.connection === 'Y' || lv.connection === 'D')) {
    const input = voltage(hv.lines[0], hv.lines[1], phaseProbe);
    const output = voltage(lv.lines[0], lv.lines[1], phaseProbe);
    if (input && output && magnitude(input) > 1e-9 && magnitude(output) > 1e-9) {
      // 以原边线电动势为 12 点，副边每滞后 30° 顺时针走一格。
      const lagDeg = -angleDeg(divide(output, input));
      const steps = Math.round(lagDeg / 30);
      clockHour = ((steps % 12) + 12) % 12 || 12;
      detectedGroup = `${hv.connection === 'D' ? 'Δ' : hv.connection}/${lv.connection === 'D' ? 'Δ' : lv.connection}-${clockHour}`;
    }
  }

  const [pU, pV, pW] = hv.heads;
  const [sU, sV, sW] = lv.heads;
  const fiveVoltages = {
    u1UV: absolute(pU, pV),
    u2UV: absolute(sU, sV),
    u1V1_2V1: absolute(pV, sV),
    u1W1_2W1: absolute(pW, sW),
    u1V1_2W1: absolute(pV, sW),
  };
  const electricalPeer = (terminal: TerminalId) => netlist.peers(terminal)
    .find(peer => peer !== meter[0] && peer !== meter[1]);
  const positive = electricalPeer(meter[0]);
  const negative = electricalPeer(meter[1]);
  const bothProbesAttached = positive !== undefined && negative !== undefined;
  const reading = bothProbesAttached ? voltage(...meter) : null;
  const floating = bothProbesAttached && !!solution && reading === null;
  if (floating) {
    diagnosticList.push({
      code: 'AC_FLOATING_MEASUREMENT', severity: 'info', title: '测点之间没有公共电位',
      message: '两个表笔位于电气隔离的网络，请检查测点及实验要求的单个跨侧公共连接。',
      terminals: [positive, negative],
    });
  }

  const meterV = reading === null ? null : magnitude(reading);
  const tripped = controls.mainPowerOn && dangerous;
  const terminalVoltage = (terminal: TerminalId) => solution?.nodeVoltage(netlist.node(terminal)) ?? complex();
  const neutralVoltage = (neutral: TerminalId | null, phases: PhaseTerminals): ComplexPoint => {
    if (neutral) return terminalVoltage(neutral);
    if (!solution || !phases.every(phase => solution.sameComponent(netlist.node(phases[0]), netlist.node(phase)))) {
      return complex();
    }
    return scale(phases.reduce((sum, phase) => add(sum, terminalVoltage(phase)), complex()), 1 / 3);
  };
  const acMeters: AcMeters = {
    sourceLineVoltageV: tripped || !solution ? 0 : requestedVoltage,
    voltmeterDisplay: meterV === null ? '---' : meterV.toFixed(2),
    voltmeterV: meterV,
    voltmeterAngleDeg: reading && meterV !== null && meterV > 1e-9 ? angleDeg(reading) : null,
    floatingMeasurement: floating,
    connectedTerminals: bothProbesAttached ? [positive, negative] : null,
    detectedGroup,
    primaryConnection: hv.connection,
    secondaryConnection: lv.connection,
    clockHour,
    lineRatioKL: fiveVoltages.u1UV !== null && fiveVoltages.u2UV !== null && fiveVoltages.u2UV > 1e-9
      ? fiveVoltages.u1UV / fiveVoltages.u2UV : null,
    fiveVoltages,
    phasors: {
      p1U1: terminalVoltage(pU), p1V1: terminalVoltage(pV), p1W1: terminalVoltage(pW),
      p2U1: terminalVoltage(sU), p2V1: terminalVoltage(sV), p2W1: terminalVoltage(sW),
      neutral1: neutralVoltage(hv.neutral, hv.lines), neutral2: neutralVoltage(lv.neutral, lv.lines),
    },
  };

  return {
    sliceId, tripped, safetyReady: !dangerous && !reversedRing && !!solution
      && !diagnosticList.some(diagnostic => diagnostic.severity === 'error'),
    diagnostics: diagnosticList,
    schematicBranches: {
      hv_star_neutral: hv.connection === 'shorted' || hv.connection === 'invalid' ? 'fault'
        : hv.connection === 'Y' && hv.neutral === primary[0][1] ? 'connected' : 'open',
      hv_supply: shortedFeed.length ? 'fault' : hvSupply ? 'connected' : 'open',
      lv_group_conn: lv.ringPolarityError || lv.connection === 'shorted' || lv.connection === 'invalid' ? 'fault'
        : lvGroup ? 'connected' : 'open',
      common_ref_1u1_2u1: crossTies.size > 1 ? 'fault' : referenceJoined ? 'connected' : 'open',
      ac_voltmeter: floating ? 'fault' : reading !== null ? 'connected' : 'open',
    },
    kclResidual: solution?.kclResidual ?? 0,
    acMeters,
  };
}

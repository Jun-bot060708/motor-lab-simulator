import type { DcMeters, DiagnosticItem, SimulationInput, Slice1Snapshot, TerminalId } from '../contracts/types';
import { STANDARD_NMEL_PARAMS } from '../calibration/standardNmelParams';
import { solverDiagnostic, wireIdsFor, wiringDiagnostics } from '../core/diagnostics';
import { solveRealMna } from '../core/mnaReal';
import { buildNetlist } from '../core/netlist';
import type { Netlist } from '../core/netlist';

type DcInput = Extract<SimulationInput, { sliceId: 'dc-armature-resistance' }>;
const params = STANDARD_NMEL_PARAMS.dc;
const source = ['DC_SRC_POS', 'DC_SRC_NEG'] as const;
const ammeter = ['DC_A_POS', 'DC_A_NEG'] as const;
const rheostat = ['R1_A', 'R1_B'] as const;
const armature = ['M03_A1', 'M03_A2'] as const;
const field = ['M03_F1', 'M03_F2'] as const;
const voltmeter = ['DC_V_POS', 'DC_V_NEG'] as const;
type TerminalPair = readonly [TerminalId, TerminalId];

export function convertArmatureResistanceToRef(ra: number, tempC: number): number {
  const constant = params.nominal.copperTemperatureConstantC;
  return ra * (constant + 75) / (constant + tempC);
}

function traceLoops(netlist: Netlist) {
  const edges: TerminalPair[] = [ammeter, rheostat, armature];
  const paths: TerminalPair[][] = [];
  const end = netlist.node(source[1]);
  function walk(at: TerminalId, visited: Set<TerminalId>, path: TerminalPair[]) {
    const node = netlist.node(at);
    if (node === end) {
      paths.push(path);
      return;
    }
    for (const [first, second] of edges) {
      for (const [a, b] of [[first, second], [second, first]] as const) {
        const next = netlist.node(b);
        if (netlist.node(a) === node && !visited.has(next)) {
          walk(b, new Set([...visited, next]), [...path, [a, b]]);
        }
      }
    }
  }
  walk(source[0], new Set([netlist.node(source[0])]), []);
  const has = (path: TerminalPair[], edge: TerminalPair) => path.some(pair => pair.includes(edge[0]));
  const inSeries = (edge: TerminalPair) => paths.length > 0 && paths.every(path => has(path, edge));
  const onPath = (edge: TerminalPair) => paths.some(path => has(path, edge));
  const wirePairs = paths.flatMap(path => {
    const starts = [source[0], ...path.map(pair => pair[1])];
    const ends = [...path.map(pair => pair[0]), source[1]];
    return starts.map((from, i) => [from, ends[i]] as const);
  });
  return { inSeries, onPath, wirePairs };
}

export function simulateDcArmature({ sliceId, controls, wires }: DcInput): Slice1Snapshot {
  const netlist = buildNetlist(sliceId, wires);
  const diagnostics: DiagnosticItem[] = wiringDiagnostics(netlist);
  const fieldWires = wires.filter(({ from, to }) => field.some(terminal => terminal === from || terminal === to));
  if (fieldWires.length) {
    diagnostics.push({
      code: 'DC_FIELD_UNNEEDED_IN_COLD_TEST', severity: 'warning', title: '冷态测量无需接励磁绕组',
      message: '冷态电枢电阻测量只需连接电枢绕组 A1–A2，无需接励磁绕组 F1–F2。',
      terminals: field.filter(terminal => fieldWires.some(({ from, to }) => terminal === from || terminal === to)),
      wireIds: [...new Set(fieldWires.map(wire => wire.id))],
    });
  }
  const { mainPowerOn, dcVoltageV, r1Ohm, voltRange, rotorDeg, ambientTempC } = controls;
  const teaching = params.teaching;
  const copperConstant = params.nominal.copperTemperatureConstantC;
  const copperOhm = params.nominal.armatureOhmAt20C * (copperConstant + ambientTempC) / (copperConstant + 20);
  const brush = params.fit.brushByRotor[rotorDeg];
  const brushScale = params.fit.brushCurrentScaleA;
  const brushDrop = (current: number) => Math.sign(current)
    * (-brush.saturationV * Math.expm1(-Math.abs(current) / brushScale) + brush.contactOhm * Math.abs(current));
  const differentialOhm = (current: number) => copperOhm + brush.contactOhm
    + brush.saturationV / brushScale * Math.exp(-Math.abs(current) / brushScale);

  const characterize = (volts: number) => {
    let current = volts / (copperOhm + brush.contactOhm);
    for (let i = 0; i < 32; i++) {
      const step = (current * copperOhm + brushDrop(current) - volts) / differentialOhm(current);
      current -= step;
      if (Math.abs(step) < 1e-13 * Math.max(1, Math.abs(current))) break;
    }
    return { amperes: current, slopeS: 1 / differentialOhm(current) };
  };

  const direct = netlist.same(...source);
  const bypassedA = netlist.same(...ammeter);
  const bypassedR = netlist.same(...rheostat);
  const bypassedM = netlist.same(...armature);
  const paths = traceLoops(netlist);
  const seriesA = paths.inSeries(ammeter);
  const seriesR = paths.inSeries(rheostat);
  const seriesM = paths.inSeries(armature);
  const voltageForward = netlist.same(voltmeter[0], armature[0]) && netlist.same(voltmeter[1], armature[1]);
  const voltageReverse = netlist.same(voltmeter[0], armature[1]) && netlist.same(voltmeter[1], armature[0]);
  const voltageLeadsPresent = voltmeter.every(terminal => netlist.peers(terminal)
    .some(peer => peer !== voltmeter[0] && peer !== voltmeter[1]));
  const voltageShort = netlist.same(...voltmeter);
  const validSettings = Number.isFinite(dcVoltageV) && dcVoltageV >= 0
    && Number.isFinite(r1Ohm) && r1Ohm >= 0 && Number.isFinite(copperOhm) && copperOhm > 0;
  const activeVoltage = mainPowerOn && validSettings ? dcVoltageV : 0;

  if (!mainPowerOn && (dcVoltageV > teaching.recommendedStartVoltageV || r1Ohm < teaching.recommendedStartResistanceOhm)) {
    diagnostics.push({
      code: 'DC_UNSAFE_START_SETTINGS', severity: 'warning', title: '合闸前请退零并调大电阻',
      message: '建议先把直流电压调到零，再把可调电阻 R1 调到最大后合闸。',
    });
  }
  if (bypassedA) {
    diagnostics.push({
      code: 'DC_AMMETER_BYPASSED', severity: 'error', title: '电流表被导线旁路',
      message: '电流表两端被导线直接连在一起，表内没有测量电流。请拆除旁路。',
      terminals: [...ammeter], wireIds: netlist.wirePath(...ammeter)!,
    });
  }

  const zeroRClosesSource = r1Ohm === 0 && (
    (netlist.same(rheostat[0], source[0]) && netlist.same(rheostat[1], source[1]))
    || (netlist.same(rheostat[1], source[0]) && netlist.same(rheostat[0], source[1]))
  );
  const solve = (volts: number) => solveRealMna({
    nodes: netlist.nodes,
    references: [netlist.node(source[1])],
    resistors: [
      { nodes: netlist.pair(...ammeter), ohm: teaching.ammeterOhm },
      ...(r1Ohm > 0 ? [{ nodes: netlist.pair(...rheostat), ohm: r1Ohm }] : []),
    ],
    sources: [
      { nodes: netlist.pair(...source), volts },
      // 零欧旋钮等效为零伏电压源。跨接电源时避免重复约束。
      ...(r1Ohm === 0 && !bypassedR && !zeroRClosesSource ? [{ nodes: netlist.pair(...rheostat), volts: 0 }] : []),
    ],
    nonlinear: [{ nodes: netlist.pair(...armature), currentAt: characterize }],
  });


  let solution: ReturnType<typeof solveRealMna> | undefined;
  let trip = false;
  let dangerous = direct || zeroRClosesSource;
  try {
    if (!validSettings) throw new Error('旋钮数值无效');
    if (!dangerous) {
      const probeVoltage = activeVoltage || 0.01;
      const energized = solve(probeVoltage);
      const sourceCurrent = Math.abs(energized.sourceCurrents[0]);
      const lowResistance = sourceCurrent > 0 && probeVoltage / sourceCurrent < teaching.minimumExternalResistanceOhm;
      const overcurrent = activeVoltage > 0 && sourceCurrent > teaching.overcurrentA;
      dangerous = lowResistance || overcurrent;
      if (dangerous) {
        trip = mainPowerOn;
        diagnostics.push({
          code: lowResistance ? 'DC_LOW_RESISTANCE' : 'DC_OVERCURRENT',
          severity: trip ? 'trip' : 'error',
          title: lowResistance ? '直流外回路电阻过低' : '直流电流超过保护阈值',
          message: lowResistance ? '外回路总电阻低于 5 Ω，请检查旁路并串入足够的限流电阻。'
            : '电源输出电流超过 2.5 A，已切断电源。请检查电枢接线和限流电阻。',
          terminals: [...new Set(paths.wirePairs.flat())], wireIds: wireIdsFor(netlist, paths.wirePairs),
        });
      }
      solution = activeVoltage > 0 && !trip ? energized : solve(0);
    } else {
      trip = mainPowerOn;
      diagnostics.push({
        code: 'DC_SOURCE_SHORT', severity: trip ? 'trip' : 'error', title: '直流电源短路',
        message: '电源正负端之间形成近零电阻通路，请拆除短接并检查可调电阻。',
        terminals: [...source], wireIds: netlist.wirePath(...source) ?? wireIdsFor(netlist, paths.wirePairs),
      });
      solution = solve(0);
    }
  } catch {
    diagnostics.push(solverDiagnostic());
  }

  const armatureV = solution?.voltage(netlist.pair(...armature)) ?? 0;
  const armatureI = validSettings ? characterize(armatureV).amperes : 0;
  const ammeterA = (solution?.voltage(netlist.pair(...ammeter)) ?? 0) / teaching.ammeterOhm;
  const ammeterReverse = paths.wirePairs.some(([, terminal]) => terminal === ammeter[1]);
  const rawVolt = voltageLeadsPresent && !voltageShort && solution
    ? solution.voltage(netlist.pair(...voltmeter)) : null;
  const voltmeterV = rawVolt !== null && Math.abs(rawVolt) < 1e-10 ? 0 : rawVolt;
  const range = teaching.voltmeter[voltRange];
  const overRange = voltmeterV !== null && Math.abs(voltmeterV) > range.overRangeV;
  if (overRange) {
    diagnostics.push({
      code: 'DC_VOLTMETER_OVERRANGE', severity: 'warning', title: '直流电压表超量程',
      message: '请先断开电源，检查电压表测点并选择合适量程。', terminals: [...voltmeter],
    });
  }
  const spinning = Math.abs(armatureI) > teaching.motorSpinningCurrentA;
  if (spinning) {
    diagnostics.push({
      code: 'DC_MOTOR_SPINNING', severity: 'warning', title: '电枢电流过大，可能起转',
      message: '电枢电流超过 0.30 A，请调低电压或增大 R1。', terminals: [...armature],
    });
  }

  const meters: DcMeters = {
    sourceVoltageV: trip || !solution ? 0 : activeVoltage,
    ammeterA: trip ? 0 : Math.abs(ammeterA) < 1e-10 ? 0 : ammeterA,
    ammeterPolarity: bypassedA ? 'bypassed' : !paths.onPath(ammeter) ? 'open' : ammeterReverse ? 'reversed' : 'forward',
    voltmeterDisplay: overRange ? 'OL' : voltmeterV === null ? '---'
      : (Math.round(voltmeterV / range.resolutionV) * range.resolutionV).toFixed(range.decimals),
    voltmeterV,
    voltmeterOverRange: overRange,
    voltmeterPolarity: !voltageLeadsPresent || voltageShort ? 'open' : voltmeterV === null ? 'floating'
      : voltmeterV < 0 || (voltmeterV === 0 && voltageReverse) ? 'reversed' : 'forward',
    trueArmatureCurrentA: armatureI,
    trueArmatureVoltageV: armatureV,
    apparentResistanceOhm: Math.abs(armatureI) > 1e-10 ? armatureV / armatureI : null,
    copperResistanceAtAmbientOhm: validSettings ? copperOhm : 0,
    brushDropV: validSettings ? brushDrop(armatureI) : 0,
    motorSpinningWarning: spinning,
  };
  return {
    sliceId, tripped: trip,
    safetyReady: !dangerous && !!solution && !diagnostics.some(diagnostic => diagnostic.severity === 'error'),
    diagnostics,
    schematicBranches: {
      src_pos_to_a_pos: direct || trip ? 'fault' : seriesA && seriesR && seriesM ? 'connected' : 'open',
      branch_ammeter_series: bypassedA || (paths.onPath(ammeter) && !seriesA) ? 'fault' : seriesA ? 'connected' : 'open',
      branch_r1_series: bypassedR || (paths.onPath(rheostat) && !seriesR) ? 'fault' : seriesR ? 'connected' : 'open',
      branch_armature_loop: bypassedM ? 'fault' : paths.onPath(armature) ? 'connected' : 'open',
      branch_voltmeter_parallel: overRange || voltageShort || voltageReverse ? 'fault' : voltageForward ? 'connected' : 'open',
    },
    kclResidual: solution?.kclResidual ?? 0,
    dcMeters: meters,
  };
}

import { DEFAULT_SLICE1_CONTROLS } from './types';
import type { Slice1Snapshot, Slice2Snapshot, TerminalId, WireConnection } from './types';

function makeWires(prefix: string, pairs: readonly (readonly [TerminalId, TerminalId])[]): WireConnection[] {
  return pairs.map(([from, to], index) => ({ id: `${prefix}-${index + 1}`, from, to }));
}

export const SLICE1_STANDARD_WIRES = makeWires('dc', [
  ['DC_SRC_POS', 'R1_A'], ['R1_B', 'DC_A_POS'], ['DC_A_NEG', 'M03_A1'],
  ['M03_A2', 'DC_SRC_NEG'], ['DC_V_POS', 'M03_A1'], ['DC_V_NEG', 'M03_A2'],
]);

const transformerBase = [
  ['AC_U', 'XF_1U1'], ['AC_V', 'XF_1V1'], ['AC_W', 'XF_1W1'],
  ['XF_1U2', 'XF_1V2'], ['XF_1V2', 'XF_1W2'],
  ['XF_1U1', 'XF_2U1'], ['AC_V_POS', 'XF_1V1'], ['AC_V_NEG', 'XF_2V1'],
] as const;

export const SLICE2_YY12_STANDARD_WIRES = makeWires('yy', [
  ...transformerBase, ['XF_2U2', 'XF_2V2'], ['XF_2V2', 'XF_2W2'],
]);

export const SLICE2_YD11_STANDARD_WIRES = makeWires('yd', [
  ...transformerBase, ['XF_2U1', 'XF_2V2'], ['XF_2V1', 'XF_2W2'], ['XF_2W1', 'XF_2U2'],
]);

export const SLICE1_GOLDEN_CONTROLS = {
  ...DEFAULT_SLICE1_CONTROLS, mainPowerOn: true, dcVoltageV: 110, r1Ohm: 530, voltRange: '20V',
} as const;
export const SLICE2_YY12_GOLDEN_CONTROLS = { mainPowerOn: true, acLineVoltageV: 220, targetGroup: 'YY12' } as const;
export const SLICE2_YD11_GOLDEN_CONTROLS = { mainPowerOn: true, acLineVoltageV: 220, targetGroup: 'YD11' } as const;

// 固定参考数据用于回归对照，独立手算值另由核心测试校验。
export const SLICE1_GOLDEN_SNAPSHOT: Slice1Snapshot = {
  sliceId: 'dc-armature-resistance',
  tripped: false,
  safetyReady: true,
  diagnostics: [],
  schematicBranches: {
    src_pos_to_a_pos: 'connected',
    branch_ammeter_series: 'connected',
    branch_r1_series: 'connected',
    branch_armature_loop: 'connected',
    branch_voltmeter_parallel: 'connected'
  },
  kclResidual: 0,
  dcMeters: {
    sourceVoltageV: 110,
    ammeterA: 0.2012945802582,
    ammeterPolarity: 'forward',
    voltmeterDisplay: '3.28',
    voltmeterV: 3.283678276122,
    voltmeterOverRange: false,
    voltmeterPolarity: 'forward',
    trueArmatureCurrentA: 0.2012945802589,
    trueArmatureVoltageV: 3.283678276122,
    apparentResistanceOhm: 16.31280023485,
    copperResistanceAtAmbientOhm: 15.09019607843,
    brushDropV: 0.2461035904898,
    motorSpinningWarning: false
  }
};

export const SLICE2_YY12_GOLDEN_SNAPSHOT: Slice2Snapshot = {
  sliceId: 'transformer-vector-group',
  tripped: false,
  safetyReady: true,
  diagnostics: [],
  schematicBranches: {
    hv_star_neutral: 'connected',
    hv_supply: 'connected',
    lv_group_conn: 'connected',
    common_ref_1u1_2u1: 'connected',
    ac_voltmeter: 'connected'
  },
  kclResidual: 0,
  acMeters: {
    sourceLineVoltageV: 220,
    voltmeterDisplay: '165.00',
    voltmeterV: 165,
    voltmeterAngleDeg: -150,
    floatingMeasurement: false,
    connectedTerminals: ['AC_V', 'XF_2V1'],
    detectedGroup: 'Y/Y-12',
    primaryConnection: 'Y',
    secondaryConnection: 'Y',
    clockHour: 12,
    lineRatioKL: 4,
    fiveVoltages: {
      u1UV: 220,
      u2UV: 55,
      u1V1_2V1: 165,
      u1W1_2W1: 165,
      u1V1_2W1: 198.3053201505
    },
    phasors: {
      p1U1: { re: 0, im: 0 },
      p1V1: { re: -190.5255888326, im: -110 },
      p1W1: { re: -190.5255888326, im: 110 },
      p2U1: { re: 0, im: 0 },
      p2V1: { re: -47.63139720814, im: -27.5 },
      p2W1: { re: -47.63139720814, im: 27.5 },
      neutral1: { re: -127.0170592217, im: 0 },
      neutral2: { re: -31.75426480543, im: 0 }
    }
  }
};

export const SLICE2_YD11_GOLDEN_SNAPSHOT: Slice2Snapshot = {
  sliceId: 'transformer-vector-group',
  tripped: false,
  safetyReady: true,
  diagnostics: [],
  schematicBranches: {
    hv_star_neutral: 'connected',
    hv_supply: 'connected',
    lv_group_conn: 'connected',
    common_ref_1u1_2u1: 'connected',
    ac_voltmeter: 'connected'
  },
  kclResidual: 0,
  acMeters: {
    sourceLineVoltageV: 220,
    voltmeterDisplay: '193.15',
    voltmeterV: 193.1536521356,
    voltmeterAngleDeg: -154.7150039539,
    floatingMeasurement: false,
    connectedTerminals: ['AC_V', 'XF_2V1'],
    detectedGroup: 'Y/Δ-11',
    primaryConnection: 'Y',
    secondaryConnection: 'D',
    clockHour: 11,
    lineRatioKL: 6.928203230276,
    fiveVoltages: {
      u1UV: 220,
      u2UV: 31.75426480543,
      u1V1_2V1: 193.1536521356,
      u1W1_2W1: 193.1536521356,
      u1V1_2W1: 193.1536521356
    },
    phasors: {
      p1U1: { re: 0, im: 0 },
      p1V1: { re: -190.5255888326, im: -110 },
      p1W1: { re: -190.5255888326, im: 110 },
      p2U1: { re: 0, im: 0 },
      p2V1: { re: -15.87713240271, im: -27.5 },
      p2W1: { re: -31.75426480543, im: 0 },
      neutral1: { re: -127.0170592217, im: 0 },
      neutral2: { re: -15.87713240271, im: -9.166666666667 }
    }
  }
};

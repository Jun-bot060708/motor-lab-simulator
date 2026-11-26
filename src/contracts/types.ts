export type SliceId = 'dc-armature-resistance' | 'transformer-vector-group';

export const SLICE1_TERMINALS = [
  'DC_SRC_POS', 'DC_SRC_NEG', 'R1_A', 'R1_B', 'DC_A_POS', 'DC_A_NEG',
  'DC_V_POS', 'DC_V_NEG', 'M03_A1', 'M03_A2', 'M03_F1', 'M03_F2',
] as const;
export const SLICE2_TERMINALS = [
  'AC_U', 'AC_V', 'AC_W', 'XF_1U1', 'XF_1U2', 'XF_1V1', 'XF_1V2',
  'XF_1W1', 'XF_1W2', 'XF_2U1', 'XF_2U2', 'XF_2V1', 'XF_2V2', 'XF_2W1',
  'XF_2W2', 'AC_V_POS', 'AC_V_NEG',
] as const;

export type Slice1TerminalId = typeof SLICE1_TERMINALS[number];
export type Slice2TerminalId = typeof SLICE2_TERMINALS[number];
export type TerminalId = Slice1TerminalId | Slice2TerminalId;

export interface WireConnection {
  id: string;
  from: TerminalId;
  to: TerminalId;
  color?: string;
}

export interface Slice1Controls {
  mainPowerOn: boolean;
  dcVoltageV: number;
  r1Ohm: number;
  voltRange: '300V' | '20V';
  rotorDeg: 0 | 120 | 240;
  ambientTempC: number;
}

export interface Slice2Controls {
  mainPowerOn: boolean;
  acLineVoltageV: number;
  targetGroup: 'YY12' | 'YD11';
}

export type BenchControls = Slice1Controls | Slice2Controls;

export const DEFAULT_SLICE1_CONTROLS: Readonly<Slice1Controls> = {
  mainPowerOn: false, dcVoltageV: 0, r1Ohm: 1800, voltRange: '300V', rotorDeg: 0, ambientTempC: 25,
};

export const DEFAULT_SLICE2_CONTROLS: Readonly<Slice2Controls> = {
  mainPowerOn: false, acLineVoltageV: 0, targetGroup: 'YY12',
};

export type SimulationInput =
  | { sliceId: 'dc-armature-resistance'; wires: WireConnection[]; controls: Slice1Controls }
  | { sliceId: 'transformer-vector-group'; wires: WireConnection[]; controls: Slice2Controls };

export interface DiagnosticItem {
  code: string;
  severity: 'info' | 'warning' | 'error' | 'trip';
  title: string;
  message: string;
  terminals?: TerminalId[];
  wireIds?: string[];
}

export type SchematicBranchStatus = Record<string, 'open' | 'connected' | 'fault'>;

export interface ComplexPoint {
  re: number;
  im: number;
}

export interface DcMeters {
  sourceVoltageV: number;
  ammeterA: number | null;
  ammeterPolarity: 'forward' | 'reversed' | 'open' | 'bypassed';
  voltmeterDisplay: string;
  voltmeterV: number | null;
  voltmeterOverRange: boolean;
  voltmeterPolarity: 'forward' | 'reversed' | 'open' | 'floating';
  trueArmatureCurrentA: number;
  trueArmatureVoltageV: number;
  apparentResistanceOhm: number | null;
  copperResistanceAtAmbientOhm: number;
  brushDropV: number;
  motorSpinningWarning: boolean;
}

export type WindingConnection = 'Y' | 'D' | 'open' | 'shorted' | 'invalid';

export interface AcMeters {
  sourceLineVoltageV: number;
  voltmeterDisplay: string;
  voltmeterV: number | null;
  voltmeterAngleDeg: number | null;
  floatingMeasurement: boolean;
  connectedTerminals: [TerminalId, TerminalId] | null;
  detectedGroup: string;
  primaryConnection: WindingConnection;
  secondaryConnection: WindingConnection;
  clockHour: number | null;
  lineRatioKL: number | null;
  fiveVoltages: {
    u1UV: number | null;
    u2UV: number | null;
    u1V1_2V1: number | null;
    u1W1_2W1: number | null;
    u1V1_2W1: number | null;
  };
  phasors: {
    p1U1: ComplexPoint;
    p1V1: ComplexPoint;
    p1W1: ComplexPoint;
    p2U1: ComplexPoint;
    p2V1: ComplexPoint;
    p2W1: ComplexPoint;
    neutral1: ComplexPoint;
    neutral2: ComplexPoint;
  };
}

interface SnapshotBase {
  tripped: boolean;
  safetyReady: boolean;
  diagnostics: DiagnosticItem[];
  schematicBranches: SchematicBranchStatus;
  kclResidual: number;
}

export interface Slice1Snapshot extends SnapshotBase {
  sliceId: 'dc-armature-resistance';
  dcMeters: DcMeters;
  acMeters?: never;
}

export interface Slice2Snapshot extends SnapshotBase {
  sliceId: 'transformer-vector-group';
  acMeters: AcMeters;
  dcMeters?: never;
}

export type SimulationSnapshot = Slice1Snapshot | Slice2Snapshot;

import type { Slice1Controls, Slice1Snapshot, TerminalId, WireConnection } from '../contracts';

export interface GuideStepRule {
  id: string;
  title: string;
  detail: string;
  focusBranchId?: string;
  highlightTerminals?: [TerminalId, TerminalId];
  checkDone: (snapshot: Slice1Snapshot, controls: Slice1Controls, wires: WireConnection[], recordedCount: number) => boolean;
}

export interface PredictionQuiz {
  question: string;
  options: { id: string; label: string }[];
  correctId: string;
  explanation: string;
}

export interface SchematicWireHint {
  branchId: string;
  label: string;
  description: string;
  pairs: [TerminalId, TerminalId][];
}

export const SLICE1_META = {
  id: 'dc-armature-resistance' as const,
  title: '实验一：伏安法测直流电动机电枢冷态电阻',
  subtitle: '对照指导书 图 1-1 / 表 1-1 · 挂件：MEL-002I + NMEL-03/4 + NMEL-06/1 + M03',
  previewCard: {
    goal: '用直流电源、滑线变阻器 R1、直流安培表和双量程电压表测出静止状态下电枢绕组的真实电阻，并换算到 75°C 基准工作温度。',
    physicsEssence: '电流不能太大（>0.3A 会因剩磁让转子偷偷转起来产生反电动势，测不准！）也不能太小（电刷和换向器接触压降占比变大）。所以把转子每转 1/3 周测一次、取三档电流平均，再用 20V 小量程提升电压读数精度。',
    safetyRedlines: [
      '合闸前务必：电枢电源旋钮归零（0 V），可调电阻 R1 调到最大（1800 Ω）。',
      '测量电压时先用 300V 量程试探，确认压降远小于 20V 后再切到 20V 档精读，切忌把 20V 档直接跨到 110V 电源两端！',
      '本实验只接电枢绕组 A1–A2，不要接励磁绕组 F1–F2。',
    ],
  },
  predictionQuiz: {
    question: '在 110V 电源、电枢压降仅约 3.3V 时，为什么指导书要求先用 300V 档试测，再把电压表切换到 20V 档读数？',
    options: [
      { id: 'a', label: 'A. 300V 档内阻太小，会把电枢短路烧坏' },
      { id: 'b', label: 'B. 300V 档测 3.3V 指针偏转极小（分辨率仅 0.5V），切到 20V 档分辨率可达 0.01V，读数误差大幅减小' },
      { id: 'c', label: 'C. 20V 档能把电刷接触电阻自动清零' },
    ],
    correctId: 'b',
    explanation: '答对了！300V 档下 3.3V 读数只能估读到 3.5V 或 3.0V（相对误差超过 6%~9%）；确认安全后换用 20V 档可精确到 0.01V（3.28V），这就是“先大量程探路、再小量程精读”的电工测量铁律。',
  } satisfies PredictionQuiz,
};

export const SLICE1_SCHEMATIC_HINTS: readonly SchematicWireHint[] = [
  {
    branchId: 'branch_r1_series',
    label: '限流电阻 R1 串联',
    description: '将直流电枢源正极与可调电阻 R1 串入主回路，防止电枢直接承受 110V 过流。',
    pairs: [['DC_SRC_POS', 'R1_A'], ['R1_B', 'DC_A_POS']],
  },
  {
    branchId: 'branch_ammeter_series',
    label: '直流安培表 A 串联（2A 档）',
    description: '安培表必须串联在电枢支路中，“+”接高电位端，“−”接电枢 A1。',
    pairs: [['R1_B', 'DC_A_POS'], ['DC_A_NEG', 'M03_A1']],
  },
  {
    branchId: 'branch_armature_loop',
    label: '直流电枢 A1–A2 接入回流',
    description: '电枢绕组 A1 接来流，A2 回到直流电枢电源负极“−”，构成闭合主回路。',
    pairs: [['DC_A_NEG', 'M03_A1'], ['M03_A2', 'DC_SRC_NEG']],
  },
  {
    branchId: 'branch_voltmeter_parallel',
    label: '直流电压表 V 并联电枢两端',
    description: '电压表“+”接 A1、“−”接 A2（外接法只测电枢两端压降，避免计入安培表内阻）。',
    pairs: [['DC_V_POS', 'M03_A1'], ['DC_V_NEG', 'M03_A2']],
  },
];

export const SLICE1_WIRING_GUIDE_STEPS: readonly { pair: [TerminalId, TerminalId]; tip: string }[] = [
  { pair: ['DC_SRC_POS', 'R1_A'], tip: '第 1 根：直流源正极 (+) → 可调电阻 R1 上端 (R1_A)' },
  { pair: ['R1_B', 'DC_A_POS'], tip: '第 2 根：可调电阻 R1 下端 (R1_B) → 直流安培表正极 (+)' },
  { pair: ['DC_A_NEG', 'M03_A1'], tip: '第 3 根：直流安培表负极 (−) → 直流电机电枢首端 (A1)' },
  { pair: ['M03_A2', 'DC_SRC_NEG'], tip: '第 4 根：直流电机电枢末端 (A2) → 直流源负极 (−)' },
  { pair: ['DC_V_POS', 'M03_A1'], tip: '第 5 根：直流电压表正极 (+) → 电枢端 A1（并联测压）' },
  { pair: ['DC_V_NEG', 'M03_A2'], tip: '第 6 根：直流电压表负极 (−) → 电枢端 A2（并联测压）' },
];

export const SLICE1_TASK_STEPS: readonly GuideStepRule[] = [
  {
    id: 's1-wire',
    title: '1. 按图 1-1 完成主回路与电压表接线',
    detail: '串联接入 R1、安培表与 M03 电枢（A1–A2），并将电压表并联在 A1–A2 两端。',
    focusBranchId: 'branch_voltmeter_parallel',
    checkDone: (snap) =>
      snap.schematicBranches.branch_ammeter_series === 'connected' &&
      snap.schematicBranches.branch_r1_series === 'connected' &&
      snap.schematicBranches.branch_armature_loop === 'connected' &&
      snap.schematicBranches.branch_voltmeter_parallel === 'connected' &&
      !snap.tripped,
  },
  {
    id: 's1-power-up',
    title: '2. 合上主控屏绿色开关并升压至 110 V',
    detail: '确认 R1 处于较大阻值，按下绿色“闭合”按钮，把直流电枢电源调节到 110 V。',
    checkDone: (snap, controls) =>
      controls.mainPowerOn &&
      !snap.tripped &&
      Math.abs(snap.dcMeters.sourceVoltageV - 110) <= 2,
  },
  {
    id: 's1-tune-02',
    title: '3. 调节 R1 使电枢电流接近 0.20 A，切换 20V 档精读',
    detail: '减小 R1（约 530 Ω）使电流达 0.20 A；确认电压约 3.3 V 后将电压表量程切换为 20V 档。',
    checkDone: (snap, controls) =>
      controls.mainPowerOn &&
      !snap.tripped &&
      controls.voltRange === '20V' &&
      snap.dcMeters.ammeterPolarity === 'forward' &&
      snap.dcMeters.ammeterA !== null &&
      Math.abs(snap.dcMeters.ammeterA - 0.2) <= 0.015,
  },
  {
    id: 's1-record-all',
    title: '4. 依次完成 0.20 A / 0.15 A / 0.10 A × 三转子位置记点',
    detail: '在每个电流档下点击转子盘切换 0°、120°、240° 三个位置并“一键记入表 1-1”，集齐 9 组数据并折算 75°C 电阻。',
    checkDone: (_snap, _controls, _wires, recordedCount) => recordedCount >= 9,
  },
];

export const SLICE1_CURRENT_TARGETS = [
  { key: 'c020', label: '第 1 组 (≈0.20 A)', targetA: 0.20, suggestedR1: 530 },
  { key: 'c015', label: '第 2 组 (≈0.15 A)', targetA: 0.15, suggestedR1: 717 },
  { key: 'c010', label: '第 3 组 (≈0.10 A)', targetA: 0.10, suggestedR1: 1083 },
] as const;

export const SLICE1_ROTOR_ANGLES = [0, 120, 240] as const;

export interface Table11Entry {
  umV: number;
  iaA: number;
  rOhm: number;
  ambientTempC?: number;
}

export type Table11Grid = Record<string, Record<number, Table11Entry | null>>;

export function createEmptyTable11(): Table11Grid {
  return {
    c020: { 0: null, 120: null, 240: null },
    c015: { 0: null, 120: null, 240: null },
    c010: { 0: null, 120: null, 240: null },
  };
}

export function matchCurrentGroupKey(iaA: number): 'c020' | 'c015' | 'c010' | null {
  const mA = Math.round(Math.abs(iaA) * 1000);
  if (Math.abs(mA - 200) <= 18) return 'c020';
  if (Math.abs(mA - 150) <= 18) return 'c015';
  if (Math.abs(mA - 100) <= 18) return 'c010';
  return null;
}

export function computeTable11Summary(grid: Table11Grid, fallbackAmbientTempC: number) {
  const allEntries: Table11Entry[] = [];
  const groupAvgs = SLICE1_CURRENT_TARGETS.map((group) => {
    const entries = SLICE1_ROTOR_ANGLES.map((deg) => grid[group.key]?.[deg] ?? null);
    const valid = entries.filter((e): e is Table11Entry => e !== null);
    allEntries.push(...valid);
    const avg = valid.length === 3 ? valid.reduce((sum, e) => sum + e.rOhm, 0) / 3 : null;
    return { key: group.key, avg, count: valid.length };
  });

  // 若历史条目缺失采样温度，则固定采用 25°C 默认室温，不随当前室温旋钮联动篡改
  const temps = allEntries.map((e) =>
    typeof e.ambientTempC === 'number' && Number.isFinite(e.ambientTempC) ? e.ambientTempC : 25,
  );
  const tempMixed = temps.length >= 2 && Math.max(...temps) - Math.min(...temps) > 0.5;
  const sampledTempC =
    temps.length > 0 ? temps.reduce((sum, t) => sum + t, 0) / temps.length : fallbackAmbientTempC;

  const allThreeValid = groupAvgs.every((g) => g.avg !== null);
  const raMean = allThreeValid
    ? groupAvgs.reduce((sum, g) => sum + (g.avg ?? 0), 0) / 3
    : null;
  const raRef75 = raMean !== null ? raMean * ((235 + 75) / (235 + sampledTempC)) : null;
  const filledCount = groupAvgs.reduce((sum, g) => sum + g.count, 0);

  return { groupAvgs, raMean, raRef75, filledCount, sampledTempC, tempMixed };
}

export function evaluateSlice1Recording(
  snapshot: Slice1Snapshot,
  controls: Slice1Controls,
): { ok: true; groupKey: 'c020' | 'c015' | 'c010'; entry: Table11Entry; notice: string } | { ok: false; notice: string } {
  const dc = snapshot.dcMeters;
  if (snapshot.tripped || !controls.mainPowerOn) {
    return { ok: false, notice: '请先合上主控屏绿色电源并消除保护告警后再记点。' };
  }
  const branches = snapshot.schematicBranches;
  if (
    branches.branch_ammeter_series !== 'connected' ||
    branches.branch_r1_series !== 'connected' ||
    branches.branch_armature_loop !== 'connected' ||
    branches.branch_voltmeter_parallel !== 'connected'
  ) {
    return {
      ok: false,
      notice: '请确认 R1、安培表、电枢 A1–A2 已串联闭合，且电压表 V 正向并联在电枢 A1–A2 两端后再记点。',
    };
  }
  if (dc.ammeterPolarity === 'reversed' || dc.voltmeterPolarity === 'reversed') {
    return { ok: false, notice: '检测到仪表极性反接，请先调换表笔正负极使读数为正再记录。' };
  }
  if (controls.voltRange !== '20V') {
    return { ok: false, notice: '已确认压降安全，请先将直流电压表切换至“20V 精测档”再记入表 1-1。' };
  }
  if (dc.ammeterA === null || Math.abs(dc.ammeterA) < 0.02 || dc.voltmeterV === null || dc.voltmeterOverRange) {
    return { ok: false, notice: '当前安培表或电压表无有效读数（或超量程 OL），无法记入表 1-1。' };
  }
  const iaA = Number(dc.ammeterA.toFixed(3));
  const groupKey = matchCurrentGroupKey(iaA);
  if (!groupKey) {
    return {
      ok: false,
      notice: `当前电流为 ${iaA.toFixed(3)} A，请先调节 R1 使电流接近 0.20 A、0.15 A 或 0.10 A 三档之一。`,
    };
  }
  const umV = Number(dc.voltmeterDisplay);
  const rOhm = umV / iaA;
  return {
    ok: true,
    groupKey,
    entry: { umV, iaA, rOhm, ambientTempC: controls.ambientTempC },
    notice: `已记入 ${groupKey === 'c020' ? '0.20A' : groupKey === 'c015' ? '0.15A' : '0.10A'} · 转子 ${controls.rotorDeg}°：UM=${umV.toFixed(2)} V, Ia=${iaA.toFixed(3)} A, R=${rOhm.toFixed(2)} Ω（室温 ${controls.ambientTempC} °C）`,
  };
}

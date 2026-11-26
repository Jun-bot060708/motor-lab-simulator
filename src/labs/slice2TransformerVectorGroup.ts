import type { Slice2Controls, Slice2Snapshot, TerminalId, WireConnection } from '../contracts';
import { buildNetlist } from '../core';
import type { PredictionQuiz, SchematicWireHint } from './slice1DcColdResistance';

export interface Slice2StepRule {
  id: string;
  title: string;
  detail: string;
  focusBranchId?: string;
  checkDone: (
    snapshot: Slice2Snapshot,
    controls: Slice2Controls,
    wires: WireConnection[],
    recordedKeys: Set<string>,
  ) => boolean;
}

export const SLICE2_META = {
  id: 'transformer-vector-group' as const,
  title: '实验三：三相变压器联接组（Y/Y-12 与 Y/Δ-11）',
  subtitle: '对照指导书 图 2-10 / 图 2-12 / 表 2-11 & 表 2-13 · 挂件：主控屏三相交流源 + NMEL-02 + NMEL-17D',
  previewCard: {
    goal: '通过改变三相变压器副方绕组的星形/三角形接法，理解时钟联接组别的物理含义，并用“1U1–2U1 短接五电压校核法”定量验证线电压相位关系。',
    physicsEssence: '变压器原副方平时是电气隔离的，直接跨侧测压没有公共参考点！把 1U1 和 2U1 连起来，就等于把原方和副方两个电压三角形的 U 顶点强行钉在同一个点上，再测 V–V、W–W、V–W 三个跨侧距离，就能唯一锁定副方三角形相对于原方旋转了几点钟（每 30° 滞后为 1 小时）。',
    safetyRedlines: [
      '高压侧和低压侧之间【只能连接一个公共参考点 1U1–2U1】！若同时再连 1V1–2V1 或 1W1–2W1 会立即形成跨侧短路跳闸。',
      '接 Δ 形绕组时务必首尾相接（如 2U1–2V2, 2V1–2W2, 2W1–2U2），若首首相连会在三角形闭合环内产生巨大环流短路！',
      '三相交流调压器必须先归零再合闸，随后平稳升压至额定线电压 220 V。',
    ],
  },
  predictionQuiz: {
    question: '在把高压侧 1U1 与低压侧 2U1 用导线连在一起之后，如果电压表测得 1V1–2V1 的电压明显小于高压线电压 220V（约 165V），这说明什么？',
    options: [
      { id: 'a', label: 'A. 变压器发生内部短路，电压被拉低了' },
      { id: 'b', label: 'B. 高压侧 V 相与低压侧 V 相的电动势基本同相，两者电压相减得出 U1 - U2 = 220 - 55 = 165 V（即 Y/Y-12 同相特征）' },
      { id: 'c', label: 'C. 低压绕组发生了断线故障' },
    ],
    correctId: 'b',
    explanation: '完全正确！同相位相量“手拉手”重合在 1U1/2U1 后，同方向展开的两个三角形里，1V1 和 2V1 落在同一条射线上，它们的距离刚好是 |U1 − U2| = 220 − 55 = 165 V。如果副方反接（Y/Y-6），1V1 和 2V1 会背向相反，距离就会变成 220 + 55 = 275 V！',
  } satisfies PredictionQuiz,
};

export const SLICE2_SCHEMATIC_HINTS: Record<'YY12' | 'YD11', readonly SchematicWireHint[]> = {
  YY12: [
    {
      branchId: 'hv_star_neutral',
      label: '高压侧 Y 形中性点（1U2–1V2–1W2）',
      description: '把高压绕组三个尾端 1U2、1V2、1W2 短接在一起，组成高压侧星形中性点。',
      pairs: [['XF_1U2', 'XF_1V2'], ['XF_1V2', 'XF_1W2']],
    },
    {
      branchId: 'hv_supply',
      label: '高压首端接三相电源（U/V/W → 1U1/1V1/1W1）',
      description: '从主控屏三相交流电源 U、V、W 分别接到高压绕组首端 1U1、1V1、1W1。',
      pairs: [['AC_U', 'XF_1U1'], ['AC_V', 'XF_1V1'], ['AC_W', 'XF_1W1']],
    },
    {
      branchId: 'lv_group_conn',
      label: '低压侧 Y 形中性点（2U2–2V2–2W2）',
      description: '把低压绕组三个尾端 2U2、2V2、2W2 短接，构成 Y/Y-12 接法。',
      pairs: [['XF_2U2', 'XF_2V2'], ['XF_2V2', 'XF_2W2']],
    },
    {
      branchId: 'common_ref_1u1_2u1',
      label: '跨侧参考点短接（1U1–2U1）',
      description: '用一根导线把高压 1U1 与低压 2U1 连成公共电位参考点（切勿多连）。',
      pairs: [['XF_1U1', 'XF_2U1']],
    },
    {
      branchId: 'ac_voltmeter',
      label: '交流电压表 V 跨接测点',
      description: '用交流电压表红黑表笔测量当前所需两端子之间的线电压或跨侧电压。',
      pairs: [['AC_V_POS', 'XF_1V1'], ['AC_V_NEG', 'XF_2V1']],
    },
  ],
  YD11: [
    {
      branchId: 'hv_star_neutral',
      label: '高压侧 Y 形中性点（1U2–1V2–1W2）',
      description: '把高压绕组三个尾端 1U2、1V2、1W2 短接在一起，组成高压侧星形中性点。',
      pairs: [['XF_1U2', 'XF_1V2'], ['XF_1V2', 'XF_1W2']],
    },
    {
      branchId: 'hv_supply',
      label: '高压首端接三相电源（U/V/W → 1U1/1V1/1W1）',
      description: '从主控屏三相交流电源 U、V、W 分别接到高压绕组首端 1U1、1V1、1W1。',
      pairs: [['AC_U', 'XF_1U1'], ['AC_V', 'XF_1V1'], ['AC_W', 'XF_1W1']],
    },
    {
      branchId: 'lv_group_conn',
      label: '低压侧 Δ-11 闭合连接（2U1–2V2, 2V1–2W2, 2W1–2U2）',
      description: '按指导书图 2-12 首尾顺接成三角形：2U1 连 2V2，2V1 连 2W2，2W1 连 2U2。',
      pairs: [['XF_2U1', 'XF_2V2'], ['XF_2V1', 'XF_2W2'], ['XF_2W1', 'XF_2U2']],
    },
    {
      branchId: 'common_ref_1u1_2u1',
      label: '跨侧参考点短接（1U1–2U1）',
      description: '用一根导线把高压 1U1 与低压 2U1 连成公共电位参考点（切勿多连）。',
      pairs: [['XF_1U1', 'XF_2U1']],
    },
    {
      branchId: 'ac_voltmeter',
      label: '交流电压表 V 跨接测点',
      description: '用交流电压表红黑表笔测量当前所需两端子之间的线电压或跨侧电压。',
      pairs: [['AC_V_POS', 'XF_1V1'], ['AC_V_NEG', 'XF_2V1']],
    },
  ],
};

export const SLICE2_YY12_GUIDE_STEPS: readonly { pair: [TerminalId, TerminalId]; tip: string }[] = [
  { pair: ['XF_1U2', 'XF_1V2'], tip: '第 1 根：高压中性点短接 1U2 — 1V2' },
  { pair: ['XF_1V2', 'XF_1W2'], tip: '第 2 根：高压中性点短接 1V2 — 1W2' },
  { pair: ['AC_U', 'XF_1U1'], tip: '第 3 根：三相交流源 U → 变压器高压 1U1' },
  { pair: ['AC_V', 'XF_1V1'], tip: '第 4 根：三相交流源 V → 变压器高压 1V1' },
  { pair: ['AC_W', 'XF_1W1'], tip: '第 5 根：三相交流源 W → 变压器高压 1W1' },
  { pair: ['XF_2U2', 'XF_2V2'], tip: '第 6 根：低压中性点短接 2U2 — 2V2（构成 Y/Y-12）' },
  { pair: ['XF_2V2', 'XF_2W2'], tip: '第 7 根：低压中性点短接 2V2 — 2W2' },
  { pair: ['XF_1U1', 'XF_2U1'], tip: '第 8 根：跨侧公共参考点短接 1U1 — 2U1' },
  { pair: ['AC_V_POS', 'XF_1V1'], tip: '第 9 根：交流电压表红表笔 → 1V1' },
  { pair: ['AC_V_NEG', 'XF_2V1'], tip: '第 10 根：交流电压表黑表笔 → 2V1' },
];

export const SLICE2_YD11_GUIDE_STEPS: readonly { pair: [TerminalId, TerminalId]; tip: string }[] = [
  { pair: ['XF_1U2', 'XF_1V2'], tip: '第 1 根：高压中性点短接 1U2 — 1V2' },
  { pair: ['XF_1V2', 'XF_1W2'], tip: '第 2 根：高压中性点短接 1V2 — 1W2' },
  { pair: ['AC_U', 'XF_1U1'], tip: '第 3 根：三相交流源 U → 变压器高压 1U1' },
  { pair: ['AC_V', 'XF_1V1'], tip: '第 4 根：三相交流源 V → 变压器高压 1V1' },
  { pair: ['AC_W', 'XF_1W1'], tip: '第 5 根：三相交流源 W → 变压器高压 1W1' },
  { pair: ['XF_2U1', 'XF_2V2'], tip: '第 6 根：低压 Δ 首尾顺接 2U1 — 2V2（图 2-12）' },
  { pair: ['XF_2V1', 'XF_2W2'], tip: '第 7 根：低压 Δ 首尾顺接 2V1 — 2W2' },
  { pair: ['XF_2W1', 'XF_2U2'], tip: '第 8 根：低压 Δ 闭环 2W1 — 2U2' },
  { pair: ['XF_1U1', 'XF_2U1'], tip: '第 9 根：跨侧公共参考点短接 1U1 — 2U1' },
  { pair: ['AC_V_POS', 'XF_1V1'], tip: '第 10 根：交流电压表红表笔 → 1V1' },
  { pair: ['AC_V_NEG', 'XF_2V1'], tip: '第 11 根：交流电压表黑表笔 → 2V1' },
];

export const FIVE_VOLTAGE_PROBES = [
  {
    key: 'u1UV',
    label: 'U1U1,1V1',
    shortLabel: '测 1U1–1V1',
    from: 'XF_1U1' as TerminalId,
    to: 'XF_1V1' as TerminalId,
    role: '原方线电压',
  },
  {
    key: 'u2UV',
    label: 'U2U1,2V1',
    shortLabel: '测 2U1–2V1',
    from: 'XF_2U1' as TerminalId,
    to: 'XF_2V1' as TerminalId,
    role: '副方线电压',
  },
  {
    key: 'u1V1_2V1',
    label: 'U1V1,2V1',
    shortLabel: '测 1V1–2V1',
    from: 'XF_1V1' as TerminalId,
    to: 'XF_2V1' as TerminalId,
    role: '跨侧同相校核',
  },
  {
    key: 'u1W1_2W1',
    label: 'U1W1,2W1',
    shortLabel: '测 1W1–2W1',
    from: 'XF_1W1' as TerminalId,
    to: 'XF_2W1' as TerminalId,
    role: '跨侧同相校核',
  },
  {
    key: 'u1V1_2W1',
    label: 'U1V1,2W1',
    shortLabel: '测 1V1–2W1',
    from: 'XF_1V1' as TerminalId,
    to: 'XF_2W1' as TerminalId,
    role: '跨侧异相校核',
  },
] as const;

export type FiveVoltageKey = typeof FIVE_VOLTAGE_PROBES[number]['key'];

export const SLICE2_TASK_STEPS: readonly Slice2StepRule[] = [
  {
    id: 's2-wire',
    title: '1. 按所选组别接线，并短接 1U1–2U1 公共参考点',
    detail: '高压侧星接供三相源；低压侧按 Y/Y-12 或 Y/Δ-11 接线；再用单根导线连通 1U1–2U1。',
    focusBranchId: 'lv_group_conn',
    checkDone: (snap) =>
      snap.schematicBranches.hv_star_neutral === 'connected' &&
      snap.schematicBranches.hv_supply === 'connected' &&
      snap.schematicBranches.lv_group_conn === 'connected' &&
      snap.schematicBranches.common_ref_1u1_2u1 === 'connected' &&
      !snap.tripped,
  },
  {
    id: 's2-power',
    title: '2. 合闸并调节三相交流线电压至额定 220 V',
    detail: '按下绿色闭合按钮，转动三相调压旋钮至 220 V，观察时钟相量图与自动判定组别。',
    checkDone: (snap, controls) =>
      controls.mainPowerOn &&
      !snap.tripped &&
      Math.abs(snap.acMeters.sourceLineVoltageV - 220) <= 2,
  },
  {
    id: 's2-record-5',
    title: '3. 轮流换测 5 个电压点并记入指导书原表',
    detail: '可使用交流表下方“快捷测点”或手动改接表笔，逐个采集 1U1–1V1、2U1–2V1、1V1–2V1、1W1–2W1、1V1–2W1。',
    checkDone: (_snap, _controls, _wires, recordedKeys) => recordedKeys.size >= 5,
  },
];

export interface Slice2VoltageRecord {
  valueV: number;
  sourceV: number;
}

export type Slice2TableRecord = Partial<Record<FiveVoltageKey, Slice2VoltageRecord>>;

export function computeSlice2Verification(group: 'YY12' | 'YD11', record: Slice2TableRecord) {
  const u1 = record.u1UV?.valueV ?? null;
  const u2 = record.u2UV?.valueV ?? null;
  const kl = u1 !== null && u2 !== null && u2 > 1e-6 ? u1 / u2 : null;

  let theo1V1_2V1: number | null = null;
  let theo1W1_2W1: number | null = null;
  let theo1V1_2W1: number | null = null;

  if (kl !== null && u2 !== null) {
    if (group === 'YY12') {
      theo1V1_2V1 = (kl - 1) * u2;
      theo1W1_2W1 = (kl - 1) * u2;
      theo1V1_2W1 = u2 * Math.sqrt(Math.max(0, kl * kl - kl + 1));
    } else {
      const common = u2 * Math.sqrt(Math.max(0, kl * kl - Math.sqrt(3) * kl + 1));
      theo1V1_2V1 = common;
      theo1W1_2W1 = common;
      theo1V1_2W1 = common;
    }
  }

  const diffs = [
    record.u1V1_2V1 && theo1V1_2V1 !== null ? Math.abs(record.u1V1_2V1.valueV - theo1V1_2V1) : null,
    record.u1W1_2W1 && theo1W1_2W1 !== null ? Math.abs(record.u1W1_2W1.valueV - theo1W1_2W1) : null,
    record.u1V1_2W1 && theo1V1_2W1 !== null ? Math.abs(record.u1V1_2W1.valueV - theo1V1_2W1) : null,
  ];
  const relDiffs = [
    record.u1V1_2V1 && theo1V1_2V1 !== null && theo1V1_2V1 > 1e-6
      ? Math.abs(record.u1V1_2V1.valueV - theo1V1_2V1) / theo1V1_2V1
      : null,
    record.u1W1_2W1 && theo1W1_2W1 !== null && theo1W1_2W1 > 1e-6
      ? Math.abs(record.u1W1_2W1.valueV - theo1W1_2W1) / theo1W1_2W1
      : null,
    record.u1V1_2W1 && theo1V1_2W1 !== null && theo1V1_2W1 > 1e-6
      ? Math.abs(record.u1V1_2W1.valueV - theo1V1_2W1) / theo1V1_2W1
      : null,
  ];

  const sourceValues = FIVE_VOLTAGE_PROBES.map((p) => record[p.key]?.sourceV).filter(
    (v): v is number => v !== undefined,
  );
  const sourceDrift =
    sourceValues.length >= 2 ? Math.max(...sourceValues) - Math.min(...sourceValues) : 0;

  const allCollected = FIVE_VOLTAGE_PROBES.every((p) => record[p.key] !== undefined);
  const allSourceValid = FIVE_VOLTAGE_PROBES.every((p) => (record[p.key]?.sourceV ?? 0) >= 50);
  const maxErrV = diffs.every((d) => d !== null) ? Math.max(...(diffs as number[])) : null;
  const maxRelErr = relDiffs.every((d) => d !== null) ? Math.max(...(relDiffs as number[])) : null;
  const passed =
    allCollected &&
    allSourceValid &&
    maxRelErr !== null &&
    maxRelErr <= 0.015 &&
    sourceDrift <= 2.0 &&
    u1 !== null &&
    u1 >= 50;

  return {
    kl,
    theo1V1_2V1,
    theo1W1_2W1,
    theo1V1_2W1,
    allCollected,
    maxErrV,
    maxRelErr,
    passed,
    sourceDrift,
  };
}

export function getSlice2ProbeEndpoints(wires: readonly WireConnection[]): [TerminalId, TerminalId] | null {
  const posWire = wires.find((w) => w.from === 'AC_V_POS' || w.to === 'AC_V_POS');
  const negWire = wires.find((w) => w.from === 'AC_V_NEG' || w.to === 'AC_V_NEG');
  if (!posWire || !negWire) return null;
  const pTerm = posWire.from === 'AC_V_POS' ? posWire.to : posWire.from;
  const nTerm = negWire.from === 'AC_V_NEG' ? negWire.to : negWire.from;
  return [pTerm, nTerm];
}

export function evaluateSlice2Recording(
  snapshot: Slice2Snapshot,
  controls: Slice2Controls,
  wires: readonly WireConnection[],
): { ok: true; key: FiveVoltageKey; record: Slice2VoltageRecord; notice: string } | { ok: false; notice: string } {
  const ac = snapshot.acMeters;
  if (snapshot.tripped || !controls.mainPowerOn || ac.sourceLineVoltageV < 50) {
    return { ok: false, notice: '请先合上三相电源并升压至 50 V 以上（推荐额定 220 V）后再采集五电压校核数据。' };
  }
  if (ac.floatingMeasurement || ac.voltmeterV === null) {
    return { ok: false, notice: '当前交流表未接入或处于悬浮无公共电位状态，无法采集。' };
  }
  const expectedGroup = controls.targetGroup === 'YY12' ? 'Y/Y-12' : 'Y/Δ-11';
  if (ac.detectedGroup !== expectedGroup) {
    return {
      ok: false,
      notice: `当前实际接线识别为「${ac.detectedGroup}」，与目标表格「${expectedGroup}」不一致，请先检查接线或切换目标组别后再记入。`,
    };
  }

  const endpoints = getSlice2ProbeEndpoints(wires) ?? ac.connectedTerminals;
  if (!endpoints) {
    return { ok: false, notice: '请先将交流电压表红黑表笔接入待测两端。' };
  }
  const [pTerm, nTerm] = endpoints;

  // 第一步：优先物理端子对精确匹配
  let matched = FIVE_VOLTAGE_PROBES.find(
    (p) => (pTerm === p.from && nTerm === p.to) || (pTerm === p.to && nTerm === p.from),
  );

  // 第二步：若未精确命中（例如 1U1-2U1 短接后手动接了 1U1 与 2V1 测 u2UV），用不含表笔自身的绕组网表按等电位节点匹配
  if (!matched) {
    const circuitWires = wires.filter(
      (w) => w.from !== 'AC_V_POS' && w.to !== 'AC_V_POS' && w.from !== 'AC_V_NEG' && w.to !== 'AC_V_NEG',
    );
    const netlist = buildNetlist('transformer-vector-group', circuitWires);
    matched = FIVE_VOLTAGE_PROBES.find(
      (p) =>
        (netlist.same(pTerm, p.from) && netlist.same(nTerm, p.to)) ||
        (netlist.same(pTerm, p.to) && netlist.same(nTerm, p.from)),
    );
  }

  if (!matched) {
    return {
      ok: false,
      notice: `当前测点（${pTerm} ↔ ${nTerm}）不属于五电压校核表的标准 5 项，请点击交流表下方“快捷换测”按钮对齐测点。`,
    };
  }

  const valueV = Number(ac.voltmeterV.toFixed(2));
  const tableLabel = controls.targetGroup === 'YY12' ? '表 2-11' : '表 2-13';
  return {
    ok: true,
    key: matched.key,
    record: { valueV, sourceV: ac.sourceLineVoltageV },
    notice: `已将 ${matched.label} = ${valueV.toFixed(2)} V 记入${tableLabel}。`,
  };
}

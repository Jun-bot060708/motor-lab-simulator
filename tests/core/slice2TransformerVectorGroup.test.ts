import { expect, test } from 'vitest';
import {
  SLICE2_YY12_GOLDEN_SNAPSHOT, SLICE2_YD11_GOLDEN_SNAPSHOT,
  SLICE2_YY12_STANDARD_WIRES, SLICE2_YD11_STANDARD_WIRES,
} from '../../src/contracts';
import type { Slice2Controls, TerminalId, WireConnection } from '../../src/contracts';
import { runSimulation } from '../../src/core';

const wire = (id: string, from: TerminalId, to: TerminalId): WireConnection => ({ id, from, to });
const simulate = (wires: WireConnection[], targetGroup: Slice2Controls['targetGroup'] = 'YY12') =>
  runSimulation({ sliceId: 'transformer-vector-group', wires,
    controls: { mainPowerOn: true, acLineVoltageV: 220, targetGroup } });

test.each([
  ['YY12', SLICE2_YY12_STANDARD_WIRES, SLICE2_YY12_GOLDEN_SNAPSHOT, 'Y/Y-12', 12, 4, [220, 55, 165, 165, 198.31]],
  ['YD11', SLICE2_YD11_STANDARD_WIRES, SLICE2_YD11_GOLDEN_SNAPSHOT, 'Y/Δ-11', 11, 6.9282, [220, 31.75, 193.15, 193.15, 193.15]],
] as const)('标准 %s 的相量、时钟和五电压', (target, wires, golden, group, clock, ratio, voltages) => {
  const result = simulate(wires, target);
  expect(result).toEqual(JSON.parse(JSON.stringify(golden),
    (_key, value: unknown) => typeof value === 'number' ? expect.closeTo(value, 9) : value));
  expect(result.tripped).toBe(false);
  expect(result.kclResidual).toBeLessThan(1e-9);
  expect(result.acMeters.detectedGroup).toBe(group);
  expect(result.acMeters.clockHour).toBe(clock);
  expect(result.acMeters.lineRatioKL).toBeCloseTo(ratio, 3);
  expect(Object.values(result.schematicBranches).every(status => status === 'connected')).toBe(true);
  for (const [index, value] of Object.values(result.acMeters.fiveVoltages).entries()) {
    expect(value).toBeCloseTo(voltages[index], 2);
  }
});

test('Y/Δ-11 的三种跨侧表笔接法均读出 193.15 V', () => {
  const circuit = SLICE2_YD11_STANDARD_WIRES.filter(w => ![w.from, w.to].some(t => t.startsWith('AC_V_')));
  const measured = (from: TerminalId, to: TerminalId) => simulate([
    ...circuit, wire('v+', 'AC_V_POS', from), wire('v-', 'AC_V_NEG', to),
  ], 'YD11').acMeters.voltmeterV;
  expect(measured('XF_1V1', 'XF_2V1')).toBeCloseTo(193.15, 2);
  expect(measured('XF_1W1', 'XF_2W1')).toBeCloseTo(193.15, 2);
  expect(measured('XF_1V1', 'XF_2W1')).toBeCloseTo(193.15, 2);
});

const isLow = (terminal: TerminalId) => terminal.startsWith('XF_2');
const primary = SLICE2_YY12_STANDARD_WIRES.filter(w => !isLow(w.from) && !isLow(w.to)
  && ![w.from, w.to].some(t => t.startsWith('AC_V_')));

test('Y/Δ-1 的副边滞后 30°，指定跨侧测点读出 222.28 V', () => {
  const d1 = simulate([...primary,
    wire('d1', 'XF_2U1', 'XF_2W2'), wire('d2', 'XF_2V1', 'XF_2U2'),
    wire('d3', 'XF_2W1', 'XF_2V2'), wire('ref', 'XF_1U1', 'XF_2U1'),
    wire('v+', 'AC_V_POS', 'XF_1V1'), wire('v-', 'AC_V_NEG', 'XF_2W1'),
  ], 'YD11');
  expect(d1.acMeters.detectedGroup).toBe('Y/Δ-1');
  expect(d1.acMeters.clockHour).toBe(1);
  expect(d1.acMeters.fiveVoltages.u1V1_2W1).toBeCloseTo(222.28, 2);
  expect(d1.acMeters.voltmeterV).toBeCloseTo(222.28, 2);
});

test('副边首端汇成星点时，按尾端出线测得 Y/Y-6', () => {
  const y6 = simulate([...primary,
    wire('y1', 'XF_2U1', 'XF_2V1'), wire('y2', 'XF_2V1', 'XF_2W1'),
    wire('ref', 'XF_1U1', 'XF_2U2'), wire('v+', 'AC_V_POS', 'XF_1V1'), wire('v-', 'AC_V_NEG', 'XF_2V2'),
  ]);
  expect(y6.acMeters.detectedGroup).toBe('Y/Y-6');
  expect(y6.acMeters.clockHour).toBe(6);
  // 首端汇在中性点，固定首端测点与实际出线尾端的电压不同。
  expect(y6.acMeters.fiveVoltages.u2UV).toBe(0);
  expect(y6.acMeters.fiveVoltages.u1V1_2V1).toBeCloseTo(248.0087, 3);
  expect(y6.acMeters.voltmeterV).toBeCloseTo(275, 4);
});

test('Y/Δ-5 的跨侧参考接副边尾端，按同名尾端顺序判读', () => {
  const d5 = simulate([...primary,
    wire('d1', 'XF_2U2', 'XF_2V1'), wire('d2', 'XF_2V2', 'XF_2W1'),
    wire('d3', 'XF_2W2', 'XF_2U1'), wire('ref', 'XF_2U2', 'XF_1U1'),
  ], 'YD11');
  expect(d5.acMeters.detectedGroup).toBe('Y/Δ-5');
  expect(d5.acMeters.clockHour).toBe(5);
  expect(d5.schematicBranches.lv_group_conn).toBe('open');
  expect(d5.acMeters.fiveVoltages.u2UV).toBeCloseTo(220 / (4 * Math.sqrt(3)), 5);
});

test('独立参考地保留同侧测量，跨侧测量悬浮', () => {
  const isolated = SLICE2_YY12_STANDARD_WIRES.filter(w => !(isLow(w.from) !== isLow(w.to)
    && [w.from, w.to].includes('XF_1U1')));
  const cross = simulate(isolated);
  expect(cross.acMeters.floatingMeasurement).toBe(true);
  expect(cross.acMeters.voltmeterDisplay).toBe('---');
  expect(cross.acMeters.fiveVoltages.u1V1_2V1).toBeNull();
  expect(cross.acMeters.detectedGroup).toBe('Y/Y-12');
  const sameSide = simulate([...isolated.filter(w => ![w.from, w.to].some(t => t.startsWith('AC_V_'))),
    wire('v+', 'AC_V_POS', 'XF_1U1'), wire('v-', 'AC_V_NEG', 'XF_1V1')]);
  expect(sameSide.acMeters.floatingMeasurement).toBe(false);
  expect(sameSide.acMeters.voltmeterV).toBeCloseTo(220, 6);
});

test('跨侧重复跨接和三角形反相环流都跳闸并定位导线', () => {
  const tied = simulate([...SLICE2_YY12_STANDARD_WIRES, wire('第二个跨接', 'XF_1V1', 'XF_2V1')]);
  expect(tied.tripped).toBe(true);
  expect(tied.acMeters.sourceLineVoltageV).toBe(0);
  expect(tied.diagnostics).toContainEqual(expect.objectContaining({
    severity: 'trip', wireIds: expect.arrayContaining(['第二个跨接']),
  }));
  const reversed = simulate([...primary,
    wire('d1', 'XF_2U2', 'XF_2W2'), wire('d2', 'XF_2V1', 'XF_2U1'),
    wire('d3', 'XF_2W1', 'XF_2V2'),
  ], 'YD11');
  expect(reversed.tripped).toBe(true);
  expect(reversed.diagnostics).toContainEqual(expect.objectContaining({
    severity: 'trip', message: expect.stringContaining('环流短路'), wireIds: ['d1', 'd2', 'd3'],
  }));
  const open = simulate([...primary,
    wire('d1', 'XF_2U2', 'XF_2W2'), wire('d2', 'XF_2V1', 'XF_2U1'),
  ], 'YD11');
  expect(open.tripped).toBe(false);
  expect(open.acMeters.secondaryConnection).toBe('open');
  expect(open.acMeters.clockHour).toBeNull();
});

test('交流电源线电压限制在 250 V', () => {
  const result = runSimulation({
    sliceId: 'transformer-vector-group', wires: SLICE2_YY12_STANDARD_WIRES,
    controls: { mainPowerOn: true, acLineVoltageV: 300, targetGroup: 'YY12' },
  });
  expect(result.acMeters.sourceLineVoltageV).toBe(250);
  expect(result.acMeters.fiveVoltages.u1UV).toBeCloseTo(250, 8);
});

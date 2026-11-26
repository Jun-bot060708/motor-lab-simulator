import { expect, test } from 'vitest';
import { DEFAULT_SLICE1_CONTROLS, SLICE1_GOLDEN_SNAPSHOT, SLICE1_STANDARD_WIRES } from '../../src/contracts';
import type { Slice1Controls, TerminalId, WireConnection } from '../../src/contracts';
import { runSimulation } from '../../src/core';
import { convertArmatureResistanceToRef } from '../../src/models/dcArmature';

const wire = (id: string, from: TerminalId, to: TerminalId): WireConnection => ({ id, from, to });
const simulate = (changes: Partial<Slice1Controls> = {}, wires = SLICE1_STANDARD_WIRES) =>
  runSimulation({
    sliceId: 'dc-armature-resistance', wires,
    controls: { ...DEFAULT_SLICE1_CONTROLS, mainPowerOn: true, dcVoltageV: 110,
      r1Ohm: 530, voltRange: '20V', ...changes },
  });

test('串联顺序互换保持读数和支路状态，黄金快照与引擎一致', () => {
  const original = simulate();
  const swapped = simulate({}, [
    wire('a', 'DC_SRC_POS', 'DC_A_POS'), wire('b', 'DC_A_NEG', 'R1_A'),
    wire('c', 'R1_B', 'M03_A1'), wire('d', 'M03_A2', 'DC_SRC_NEG'),
    wire('e', 'DC_V_POS', 'M03_A1'), wire('f', 'DC_V_NEG', 'M03_A2'),
  ]);
  expect(original).toEqual(JSON.parse(JSON.stringify(SLICE1_GOLDEN_SNAPSHOT),
    (_key, value: unknown) => typeof value === 'number' ? expect.closeTo(value, 9) : value));
  expect(swapped.dcMeters.ammeterA).toBeCloseTo(original.dcMeters.ammeterA!, 10);
  expect(swapped.schematicBranches).toEqual(original.schematicBranches);
  expect(Object.values(original.schematicBranches)).toContain('connected');
  for (const branch of ['src_pos_to_a_pos', 'branch_ammeter_series', 'branch_r1_series',
    'branch_armature_loop', 'branch_voltmeter_parallel']) {
    expect(original.schematicBranches[branch as keyof typeof original.schematicBranches]).toBe('connected');
  }
});

test('九点冷态测量反映电刷和转子位置，切换量程仅改变显示精度', () => {
  const resistances: number[] = [];
  for (const rotorDeg of [0, 120, 240] as const) {
    const byCurrent: number[] = [];
    for (const [r1Ohm, expected] of [[530, 0.20], [717, 0.15], [1083, 0.10]]) {
      const fine = simulate({ rotorDeg, r1Ohm });
      const coarse = simulate({ rotorDeg, r1Ohm, voltRange: '300V' });
      expect(fine.kclResidual).toBeLessThan(1e-9);
      expect(Math.abs(fine.dcMeters.ammeterA! - expected)).toBeLessThan(0.002);
      expect(fine.dcMeters.voltmeterV).toBe(coarse.dcMeters.voltmeterV);
      expect(fine.dcMeters.voltmeterDisplay).toBe(fine.dcMeters.voltmeterV!.toFixed(2));
      expect(Number(coarse.dcMeters.voltmeterDisplay)).toBe(Math.round(fine.dcMeters.voltmeterV! * 2) / 2);
      byCurrent.push(fine.dcMeters.apparentResistanceOhm!);
    }
    expect(byCurrent[2]).toBeGreaterThan(byCurrent[1]);
    expect(byCurrent[1]).toBeGreaterThan(byCurrent[0]);
    resistances.push(...byCurrent);
  }
  const mean = resistances.reduce((a, b) => a + b) / 9;
  expect(mean).toBeGreaterThan(16.3);
  expect(mean).toBeLessThan(16.9);
  expect(new Set(resistances).size).toBe(9);
  expect(convertArmatureResistanceToRef(14.8, 20)).toBeCloseTo(14.8 * 310 / 255, 12);
});

test('电流表反接为负，旁路定位到实际导线', () => {
  const reversed = SLICE1_STANDARD_WIRES.map(({ from, to, ...rest }) => {
    const flip = (terminal: TerminalId): TerminalId => terminal === 'DC_A_POS' ? 'DC_A_NEG'
      : terminal === 'DC_A_NEG' ? 'DC_A_POS' : terminal;
    return { ...rest, from: flip(from), to: flip(to) };
  });
  expect(simulate({}, reversed).dcMeters.ammeterA).toBeLessThan(0);
  const bypassed = simulate({}, [...SLICE1_STANDARD_WIRES, wire('旁路', 'DC_A_POS', 'DC_A_NEG')]);
  expect(bypassed.dcMeters.ammeterPolarity).toBe('bypassed');
  expect(bypassed.diagnostics).toContainEqual(expect.objectContaining({ severity: 'error', wireIds: ['旁路'] }));
});

test('电压表跨电源超量程，孤立端网络呈现悬浮', () => {
  const loop = SLICE1_STANDARD_WIRES.filter(w => ![w.from, w.to].some(t => t.startsWith('DC_V_')));
  const over = simulate({}, [...loop, wire('v+', 'DC_V_POS', 'DC_SRC_POS'), wire('v-', 'DC_V_NEG', 'DC_SRC_NEG')]);
  expect(over.dcMeters.voltmeterDisplay).toBe('OL');
  const floating = simulate({}, [...loop, wire('v+', 'DC_V_POS', 'DC_SRC_POS'), wire('v-', 'DC_V_NEG', 'M03_F1')]);
  expect(floating.dcMeters.voltmeterPolarity).toBe('floating');
});

test('短接及过流跳闸，退零警告和起转警告可区分', () => {
  const direct = simulate({}, [...SLICE1_STANDARD_WIRES, wire('短接', 'DC_SRC_POS', 'DC_SRC_NEG')]);
  expect(direct.tripped).toBe(true);
  expect(direct.dcMeters.trueArmatureCurrentA).toBe(0);
  expect(direct.diagnostics).toContainEqual(expect.objectContaining({ severity: 'trip', wireIds: ['短接'] }));
  expect(simulate({ r1Ohm: 2, dcVoltageV: 220 }).tripped).toBe(true);
  const lowResistance = simulate({ r1Ohm: 2, dcVoltageV: 0 }, [
    wire('限流端', 'DC_SRC_POS', 'R1_A'), wire('回路端', 'R1_B', 'DC_SRC_NEG'),
  ]);
  expect(lowResistance.tripped).toBe(true);
  expect(lowResistance.diagnostics).toContainEqual(expect.objectContaining({
    code: 'DC_LOW_RESISTANCE', wireIds: ['限流端', '回路端'],
  }));
  expect(simulate({ r1Ohm: 0, dcVoltageV: 220 }).tripped).toBe(true);
  expect(simulate({ r1Ohm: 300 }).dcMeters.motorSpinningWarning).toBe(true);
  const before = simulate({ mainPowerOn: false });
  expect(before.safetyReady).toBe(true);
  expect(before.diagnostics).toContainEqual(expect.objectContaining({ severity: 'warning' }));
});

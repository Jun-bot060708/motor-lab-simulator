import { describe, expect, test } from 'vitest';
import {
  DEFAULT_SLICE1_CONTROLS,
  SLICE1_GOLDEN_SNAPSHOT,
  SLICE1_STANDARD_WIRES,
  SLICE2_YD11_GOLDEN_SNAPSHOT,
  SLICE2_YD11_STANDARD_WIRES,
  SLICE2_YY12_GOLDEN_SNAPSHOT,
  SLICE2_YY12_STANDARD_WIRES,
  type TerminalId,
  type WireConnection,
} from '../../src/contracts';
import { runSimulation } from '../../src/core';
import { LAB_REGISTRY } from '../../src/labs/registry';
import {
  SLICE1_CURRENT_TARGETS,
  SLICE1_ROTOR_ANGLES,
  computeTable11Summary,
  createEmptyTable11,
  evaluateSlice1Recording,
  matchCurrentGroupKey,
} from '../../src/labs/slice1DcColdResistance';
import {
  FIVE_VOLTAGE_PROBES,
  computeSlice2Verification,
  evaluateSlice2Recording,
  type Slice2TableRecord,
} from '../../src/labs/slice2TransformerVectorGroup';
import {
  buildSlice1Csv,
  buildSlice1Markdown,
  buildSlice2Csv,
  buildSlice2Markdown,
} from '../../src/app/utils/exportData';

describe('M1 双切片实验室验收测试', () => {
  test('插件注册表覆盖前两章 6 个实验，并激活 M1 双切片', () => {
    expect(LAB_REGISTRY).toHaveLength(6);
    const active = LAB_REGISTRY.filter((item) => item.status === 'active');
    expect(active.map((item) => item.sliceId)).toEqual([
      'dc-armature-resistance',
      'transformer-vector-group',
    ]);
  });

  test('切片 1 完整闭环：表 1-1 九点测量、换量程、采样室温冻结、75°C 折算与导出', () => {
    const grid = createEmptyTable11();
    const sampledTempC = 20;

    for (const target of SLICE1_CURRENT_TARGETS) {
      for (const deg of SLICE1_ROTOR_ANGLES) {
        const coarseControls = {
          ...DEFAULT_SLICE1_CONTROLS,
          mainPowerOn: true,
          dcVoltageV: 110,
          r1Ohm: target.suggestedR1,
          voltRange: '300V' as const,
          rotorDeg: deg,
          ambientTempC: sampledTempC,
        };
        const coarse = runSimulation({
          sliceId: 'dc-armature-resistance',
          wires: SLICE1_STANDARD_WIRES,
          controls: coarseControls,
        });
        expect(coarse.dcMeters.voltmeterOverRange).toBe(false);
        // 300V 粗测档应拦截记点，提示切换到 20V 精测档
        expect(evaluateSlice1Recording(coarse, coarseControls).ok).toBe(false);

        const fineControls = { ...coarseControls, voltRange: '20V' as const };
        const fine = runSimulation({
          sliceId: 'dc-armature-resistance',
          wires: SLICE1_STANDARD_WIRES,
          controls: fineControls,
        });

        const rec = evaluateSlice1Recording(fine, fineControls);
        expect(rec.ok).toBe(true);
        if (rec.ok) {
          expect(rec.groupKey).toBe(target.key);
          grid[rec.groupKey][deg] = rec.entry;
        }
      }
    }

    const summaryAt20 = computeTable11Summary(grid, sampledTempC);
    expect(summaryAt20.filledCount).toBe(9);
    expect(summaryAt20.raMean).not.toBeNull();
    expect(summaryAt20.raRef75).not.toBeNull();
    expect(summaryAt20.raRef75!).toBeCloseTo(summaryAt20.raMean! * (310 / 255), 6);

    // 采完后即使把室温旋钮改到 30°C，已冻结的 75°C 折算值也不应被篡改
    const summaryAfterKnobMove = computeTable11Summary(grid, 30);
    expect(summaryAfterKnobMove.sampledTempC).toBe(20);
    expect(summaryAfterKnobMove.raRef75).toBeCloseTo(summaryAt20.raRef75!, 10);

    const csv = buildSlice1Csv(grid, 30);
    const md = buildSlice1Markdown(grid, 30);
    expect(csv).toContain('采样室温(°C),20');
    expect(md).toContain(summaryAt20.raRef75!.toFixed(2));
    expect(SLICE1_GOLDEN_SNAPSHOT.dcMeters.voltmeterDisplay).toBe('3.28');
  });

  test('切片 1 防误记门禁：电压表跨接电源时禁止写入表 1-1', () => {
    const wiresVoltOnSource = [
      ...SLICE1_STANDARD_WIRES.filter((w) => w.from !== 'DC_V_POS' && w.from !== 'DC_V_NEG'),
      { id: 'v-src-1', from: 'DC_V_POS' as TerminalId, to: 'DC_SRC_POS' as TerminalId },
      { id: 'v-src-2', from: 'DC_V_NEG' as TerminalId, to: 'DC_SRC_NEG' as TerminalId },
    ];
    const controls = {
      ...DEFAULT_SLICE1_CONTROLS,
      mainPowerOn: true,
      dcVoltageV: 12,
      r1Ohm: 43,
      voltRange: '20V' as const,
    };
    const snap = runSimulation({
      sliceId: 'dc-armature-resistance',
      wires: wiresVoltOnSource,
      controls,
    });
    expect(snap.schematicBranches.branch_voltmeter_parallel).toBe('open');
    const rec = evaluateSlice1Recording(snap, controls);
    expect(rec.ok).toBe(false);
  });

  test('切片 2 完整闭环：Y/Y-12 与 Y/Δ-11 五电压换测、等电位替代接法与公式校核', () => {
    const scenarios = [
      {
        group: 'YY12' as const,
        wires: SLICE2_YY12_STANDARD_WIRES,
        golden: SLICE2_YY12_GOLDEN_SNAPSHOT,
        expectedGroup: 'Y/Y-12',
      },
      {
        group: 'YD11' as const,
        wires: SLICE2_YD11_STANDARD_WIRES,
        golden: SLICE2_YD11_GOLDEN_SNAPSHOT,
        expectedGroup: 'Y/Δ-11',
      },
    ];

    for (const sc of scenarios) {
      const baseWires = sc.wires.filter(
        (w) => w.from !== 'AC_V_POS' && w.to !== 'AC_V_POS' && w.from !== 'AC_V_NEG' && w.to !== 'AC_V_NEG',
      );
      const record: Slice2TableRecord = {};
      const controls = { mainPowerOn: true, acLineVoltageV: 220, targetGroup: sc.group };

      for (const probe of FIVE_VOLTAGE_PROBES) {
        // 特意验证等电位替代测点：1U1-2U1 短接后手动把 2U1 表笔改接到 1U1 也能正确识别 u2UV
        const fromTerminal = probe.key === 'u2UV' ? ('XF_1U1' as TerminalId) : probe.from;
        const probedWires: WireConnection[] = [
          ...baseWires,
          { id: `p-${probe.key}`, from: 'AC_V_POS' as TerminalId, to: fromTerminal },
          { id: `n-${probe.key}`, from: 'AC_V_NEG' as TerminalId, to: probe.to },
        ];
        const snap = runSimulation({
          sliceId: 'transformer-vector-group',
          wires: probedWires,
          controls,
        });
        expect(snap.tripped).toBe(false);
        expect(snap.acMeters.detectedGroup).toBe(sc.expectedGroup);
        const rec = evaluateSlice2Recording(snap, controls, probedWires);
        expect(rec.ok).toBe(true);
        if (rec.ok) {
          expect(rec.key).toBe(probe.key);
          record[rec.key] = rec.record;
        }
      }

      const verify = computeSlice2Verification(sc.group, record);
      expect(verify.allCollected).toBe(true);
      expect(verify.passed).toBe(true);
      expect(verify.maxRelErr!).toBeLessThan(0.005);
      expect(sc.golden.acMeters.detectedGroup).toBe(sc.expectedGroup);

      const csv = buildSlice2Csv(sc.group, record);
      const md = buildSlice2Markdown(sc.group, record);
      expect(csv).toContain('U1V1,2W1');
      expect(md).toContain('通过');
    }
  });

  test('切片 1 边界容差与旧表室温锁定验证', () => {
    expect(matchCurrentGroupKey(0.182)).toBe('c020');
    expect(matchCurrentGroupKey(0.168)).toBe('c015');
    expect(matchCurrentGroupKey(0.082)).toBe('c010');

    const legacyGrid = createEmptyTable11();
    for (const deg of SLICE1_ROTOR_ANGLES) {
      legacyGrid.c020[deg] = { umV: 3.28, iaA: 0.201, rOhm: 16.32 };
      legacyGrid.c015[deg] = { umV: 2.48, iaA: 0.15, rOhm: 16.53 };
      legacyGrid.c010[deg] = { umV: 1.68, iaA: 0.1, rOhm: 16.8 };
    }
    const at20 = computeTable11Summary(legacyGrid, 20);
    const at40 = computeTable11Summary(legacyGrid, 40);
    expect(at20.sampledTempC).toBe(25);
    expect(at40.raRef75).toBeCloseTo(at20.raRef75!, 10);
  });

  test('切片 2 防误判：极低压拦截、错组别拦截、电源漂移与低电压旧表均不通过', () => {
    const baseYD11 = SLICE2_YD11_STANDARD_WIRES.filter(
      (w) => w.from !== 'AC_V_POS' && w.to !== 'AC_V_POS' && w.from !== 'AC_V_NEG' && w.to !== 'AC_V_NEG',
    );
    // 1. 10V 极低压应拦截采集
    const lowSnap = runSimulation({
      sliceId: 'transformer-vector-group',
      wires: SLICE2_YD11_STANDARD_WIRES,
      controls: { mainPowerOn: true, acLineVoltageV: 10, targetGroup: 'YY12' },
    });
    expect(
      evaluateSlice2Recording(lowSnap, { mainPowerOn: true, acLineVoltageV: 10, targetGroup: 'YY12' }, SLICE2_YD11_STANDARD_WIRES).ok,
    ).toBe(false);

    // 2. 实际接成 Y/Δ-11 却选 Y/Y-12 时，写入应被明确拦截
    const mismatchWires: WireConnection[] = [
      ...baseYD11,
      { id: 'wp-1', from: 'AC_V_POS', to: 'XF_1V1' },
      { id: 'wn-1', from: 'AC_V_NEG', to: 'XF_2V1' },
    ];
    const mismatchSnap = runSimulation({
      sliceId: 'transformer-vector-group',
      wires: mismatchWires,
      controls: { mainPowerOn: true, acLineVoltageV: 220, targetGroup: 'YY12' },
    });
    expect(
      evaluateSlice2Recording(
        mismatchSnap,
        { mainPowerOn: true, acLineVoltageV: 220, targetGroup: 'YY12' },
        mismatchWires,
      ).ok,
    ).toBe(false);

    // 3. 即便直接构造错误或含 <50V 测点的旧表，公式校核也不得通过
    const lowSourceRecord: Slice2TableRecord = {
      u1UV: { valueV: 50, sourceV: 50 },
      u2UV: { valueV: 12.5, sourceV: 50 },
      u1V1_2V1: { valueV: 37.5, sourceV: 50 },
      u1W1_2W1: { valueV: 37.5, sourceV: 50 },
      u1V1_2W1: { valueV: 45.07, sourceV: 49.5 },
    };
    expect(computeSlice2Verification('YY12', lowSourceRecord).passed).toBe(false);

    // 4. 电源漂移超过 2V 时不应判通过
    const driftedRecord: Slice2TableRecord = {
      u1UV: { valueV: 220, sourceV: 220 },
      u2UV: { valueV: 55, sourceV: 220 },
      u1V1_2V1: { valueV: 165, sourceV: 220 },
      u1W1_2W1: { valueV: 165, sourceV: 220 },
      u1V1_2W1: { valueV: 198.31, sourceV: 223 },
    };
    const driftVerify = computeSlice2Verification('YY12', driftedRecord);
    expect(driftVerify.sourceDrift).toBeGreaterThan(2);
    expect(driftVerify.passed).toBe(false);
  });

  test('通用命名检查：注册表使用标准教学实验台描述', () => {
    expect(LAB_REGISTRY.every((item) => item.title.length > 0 && item.manualPages.length > 0)).toBe(true);
  });
});

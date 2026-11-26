import {
  SLICE1_CURRENT_TARGETS,
  SLICE1_ROTOR_ANGLES,
  computeTable11Summary,
  type Table11Grid,
} from '../../labs/slice1DcColdResistance';
import {
  FIVE_VOLTAGE_PROBES,
  computeSlice2Verification,
  type Slice2TableRecord,
} from '../../labs/slice2TransformerVectorGroup';

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob(['\uFEFF' + content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function buildSlice1Csv(grid: Table11Grid, ambientTempC: number): string {
  const summary = computeTable11Summary(grid, ambientTempC);
  const tempLabel = Number(summary.sampledTempC.toFixed(1));
  const rows: string[] = [
    `实验名称,伏安法测直流电动机电枢冷态电阻（表 1-1）,采样室温(°C),${tempLabel}`,
    '电流档位,转子位置,电枢电压 UM(V),电枢电流 Ia(A),计算电阻 R(Ω),组平均 Rai(Ω)',
  ];
  SLICE1_CURRENT_TARGETS.forEach((group, idx) => {
    const groupAvg = summary.groupAvgs[idx]?.avg;
    SLICE1_ROTOR_ANGLES.forEach((deg, posIdx) => {
      const entry = grid[group.key]?.[deg];
      rows.push([
        group.label,
        `${deg}° (${posIdx + 1}/3周)`,
        entry ? entry.umV.toFixed(2) : '',
        entry ? entry.iaA.toFixed(3) : '',
        entry ? entry.rOhm.toFixed(2) : '',
        posIdx === 0 && groupAvg !== null ? groupAvg.toFixed(2) : '',
      ].join(','));
    });
  });
  rows.push(`总平均冷态电阻 Ra(Ω),${summary.raMean !== null ? summary.raMean.toFixed(2) : ''},75°C 折算 Raref(Ω),${summary.raRef75 !== null ? summary.raRef75.toFixed(2) : ''}`);
  return rows.join('\n');
}

export function buildSlice1Markdown(grid: Table11Grid, ambientTempC: number): string {
  const summary = computeTable11Summary(grid, ambientTempC);
  const tempLabel = Number(summary.sampledTempC.toFixed(1));
  const lines: string[] = [
    `# 实验一：伏安法测直流电动机电枢冷态电阻（表 1-1）`,
    '',
    `- **采样室温**：${tempLabel} °C${summary.tempMixed ? '（注：组内各次采样室温略有差异，按均值折算）' : ''}`,
    `- **已采点数**：${summary.filledCount} / 9`,
    `- **实际冷态电阻平均值 $R_a$**：${summary.raMean !== null ? `${summary.raMean.toFixed(2)} Ω` : '待测齐'}`,
    `- **75°C 基准工作温度折算电阻 $R_{aref}$**：${summary.raRef75 !== null ? `${summary.raRef75.toFixed(2)} Ω` : '待测齐'}`,
    '',
    '| 电流档 | 转子位置 | $U_M$ (V) | $I_a$ (A) | $R$ (Ω) | 组平均 $R_{ai}$ (Ω) |',
    '| :--- | :--- | ---: | ---: | ---: | ---: |',
  ];
  SLICE1_CURRENT_TARGETS.forEach((group, idx) => {
    const groupAvg = summary.groupAvgs[idx]?.avg;
    SLICE1_ROTOR_ANGLES.forEach((deg, posIdx) => {
      const entry = grid[group.key]?.[deg];
      lines.push(
        `| ${group.label} | ${deg}° | ${entry ? entry.umV.toFixed(2) : '—'} | ${entry ? entry.iaA.toFixed(3) : '—'} | ${entry ? entry.rOhm.toFixed(2) : '—'} | ${posIdx === 0 && groupAvg !== null ? groupAvg.toFixed(2) : '—'} |`,
      );
    });
  });
  return lines.join('\n');
}

export function buildSlice2Csv(group: 'YY12' | 'YD11', record: Slice2TableRecord): string {
  const title = group === 'YY12' ? '表 2-11 Y/Y-12 联接组校核' : '表 2-13 Y/Δ-11 联接组校核';
  const verify = computeSlice2Verification(group, record);
  const lines: string[] = [
    `实验项目,${title}`,
    '测点,实测电压(V),采集时电源线电压(V),理论校核公式值(V)',
  ];
  const theoMap: Record<string, number | null> = {
    u1V1_2V1: verify.theo1V1_2V1,
    u1W1_2W1: verify.theo1W1_2W1,
    u1V1_2W1: verify.theo1V1_2W1,
  };
  FIVE_VOLTAGE_PROBES.forEach((probe) => {
    const item = record[probe.key];
    const theo = theoMap[probe.key];
    lines.push([
      probe.label,
      item ? item.valueV.toFixed(2) : '',
      item ? item.sourceV.toFixed(1) : '',
      theo !== null && theo !== undefined ? theo.toFixed(2) : '',
    ].join(','));
  });
  lines.push(`线电压变比 KL,${verify.kl !== null ? verify.kl.toFixed(3) : ''},最大偏差(V),${verify.maxErrV !== null ? verify.maxErrV.toFixed(2) : ''}`);
  return lines.join('\n');
}

export function buildSlice2Markdown(group: 'YY12' | 'YD11', record: Slice2TableRecord): string {
  const title = group === 'YY12' ? '表 2-11：Y/Y-12 联接组校核数据' : '表 2-13：Y/Δ-11 联接组校核数据';
  const verify = computeSlice2Verification(group, record);
  const theoMap: Record<string, number | null> = {
    u1V1_2V1: verify.theo1V1_2V1,
    u1W1_2W1: verify.theo1W1_2W1,
    u1V1_2W1: verify.theo1V1_2W1,
  };
  const lines: string[] = [
    `# 实验三：${title}`,
    '',
    `- **线电压变比 $K_L$**：${verify.kl !== null ? verify.kl.toFixed(3) : '待测 U1UV 与 U2UV'}`,
    `- **校核判定**：${verify.passed ? '通过（实测值与相量图校核公式吻合）' : '待完成 5 项电压采集'}`,
    '',
    '| 测点 | 实测电压 (V) | 理论校核计算值 (V) | 电源工况 (V) |',
    '| :--- | ---: | ---: | ---: |',
  ];
  FIVE_VOLTAGE_PROBES.forEach((probe) => {
    const item = record[probe.key];
    const theo = theoMap[probe.key];
    lines.push(
      `| ${probe.label} | ${item ? item.valueV.toFixed(2) : '—'} | ${theo !== null && theo !== undefined ? theo.toFixed(2) : '—'} | ${item ? item.sourceV.toFixed(1) : '—'} |`,
    );
  });
  return lines.join('\n');
}

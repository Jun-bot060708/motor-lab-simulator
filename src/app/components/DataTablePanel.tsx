import React from 'react';
import type { SimulationSnapshot, Slice1Controls, Slice2Controls, WireConnection } from '../../contracts';
import {
  SLICE1_CURRENT_TARGETS,
  SLICE1_ROTOR_ANGLES,
  computeTable11Summary,
  type Table11Grid,
} from '../../labs/slice1DcColdResistance';
import {
  FIVE_VOLTAGE_PROBES,
  computeSlice2Verification,
  getSlice2ProbeEndpoints,
  type Slice2TableRecord,
} from '../../labs/slice2TransformerVectorGroup';
import {
  buildSlice1Csv,
  buildSlice1Markdown,
  buildSlice2Csv,
  buildSlice2Markdown,
  downloadTextFile,
} from '../utils/exportData';

interface DataTablePanelProps {
  snapshot: SimulationSnapshot;
  wires: readonly WireConnection[];
  slice1Controls: Slice1Controls;
  slice2Controls: Slice2Controls;
  table11: Table11Grid;
  slice2Tables: Record<'YY12' | 'YD11', Slice2TableRecord>;
  recordNotice: string | null;
  onRecordSlice1: () => void;
  onClearSlice1: () => void;
  onRecordSlice2: () => void;
  onClearSlice2: () => void;
}

export const DataTablePanel: React.FC<DataTablePanelProps> = ({
  snapshot,
  wires,
  slice1Controls,
  slice2Controls,
  table11,
  slice2Tables,
  recordNotice,
  onRecordSlice1,
  onClearSlice1,
  onRecordSlice2,
  onClearSlice2,
}) => {
  if (snapshot.sliceId === 'dc-armature-resistance') {
    const summary = computeTable11Summary(table11, slice1Controls.ambientTempC);
    const displayTemp = Number(summary.sampledTempC.toFixed(1));
    return (
      <section className="data-card" aria-label="表 1-1 实验数据记录与计算">
        <div className="data-header">
          <div>
            <h2 style={{ margin: 0, fontSize: '1rem' }}>指导书原格式数据表 · 表 1-1 直流电枢冷态电阻</h2>
            <div style={{ fontSize: '0.8rem', color: '#526173', marginTop: 2 }}>
              当前室温 θa = {slice1Controls.ambientTempC} °C · 折算基准采样室温 {displayTemp} °C · 转子位 {slice1Controls.rotorDeg}° · 已记录 {summary.filledCount} / 9 点
            </div>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button type="button" className="tool-btn primary" onClick={onRecordSlice1}>
              一键记入当前测点
            </button>
            <button
              type="button"
              className="mini-btn"
              onClick={() =>
                downloadTextFile(
                  '表1-1_直流电枢冷态电阻.csv',
                  buildSlice1Csv(table11, slice1Controls.ambientTempC),
                  'text/csv',
                )
              }
            >
              导出 CSV
            </button>
            <button
              type="button"
              className="mini-btn"
              onClick={() =>
                downloadTextFile(
                  '表1-1_直流电枢冷态电阻.md',
                  buildSlice1Markdown(table11, slice1Controls.ambientTempC),
                  'text/markdown',
                )
              }
            >
              导出 Markdown
            </button>
            <button type="button" className="mini-btn" onClick={onClearSlice1}>
              清空表格
            </button>
          </div>
        </div>

        {recordNotice && (
          <p style={{ margin: '0 0 10px', fontSize: '0.82rem', color: '#1d5fd6', fontWeight: 600 }}>
            {recordNotice}
          </p>
        )}
        {summary.tempMixed && (
          <p style={{ margin: '0 0 10px', fontSize: '0.82rem', color: '#b45309', fontWeight: 600 }}>
            ⚠ 提示：检测到你分次采样时更改过室温（采样温度跨度较大），75°C 折算将按各测点平均采样室温 {displayTemp} °C 计算。
          </p>
        )}

        <div className="table-wrapper" tabIndex={0} role="region" aria-labelledby="t11-cap">
          <table className="exp-table">
            <caption id="t11-cap">表 1-1 伏安法测直流电枢绕组冷态电阻（采样室温 {displayTemp} °C）</caption>
            <thead>
              <tr>
                <th scope="col">电流档位</th>
                <th scope="col">转子位置</th>
                <th scope="col">UM (V)</th>
                <th scope="col">Ia (A)</th>
                <th scope="col">计算电阻 R (Ω)</th>
                <th scope="col">组平均 Rai (Ω)</th>
              </tr>
            </thead>
            <tbody>
              {SLICE1_CURRENT_TARGETS.map((group, idx) => {
                const groupAvg = summary.groupAvgs[idx]?.avg ?? null;
                return SLICE1_ROTOR_ANGLES.map((deg, posIdx) => {
                  const item = table11[group.key]?.[deg] ?? null;
                  return (
                    <tr key={`${group.key}-${deg}`}>
                      <th scope="row">{posIdx === 0 ? group.label : `${group.label} · 位置${posIdx + 1}`}</th>
                      <td data-label="转子位置">{deg}° ({posIdx === 0 ? '起始' : `${posIdx}/3周`})</td>
                      <td data-label="UM (V)">{item ? item.umV.toFixed(2) : '—'}</td>
                      <td data-label="Ia (A)">{item ? item.iaA.toFixed(3) : '—'}</td>
                      <td data-label="计算电阻 R (Ω)">{item ? item.rOhm.toFixed(2) : '—'}</td>
                      <td data-label="组平均 Rai (Ω)">
                        {posIdx === 0 ? (groupAvg !== null ? groupAvg.toFixed(2) : '待测满3点') : '同组'}
                      </td>
                    </tr>
                  );
                });
              })}
            </tbody>
          </table>
        </div>

        <div className="summary-grid">
          <div className="metric-tile">
            <div className="metric-label">三次测量冷态电阻平均值 Ra</div>
            <div className="metric-val">
              {summary.raMean !== null ? `${summary.raMean.toFixed(2)} Ω` : '待 9 点测齐'}
            </div>
          </div>
          <div className="metric-tile">
            <div className="metric-label">换算至 75°C 基准工作温度 Raref</div>
            <div className="metric-val">
              {summary.raRef75 !== null ? `${summary.raRef75.toFixed(2)} Ω` : '待 9 点测齐'}
            </div>
          </div>
        </div>
      </section>
    );
  }

  // 切片 2：表 2-11 (Y/Y-12) & 表 2-13 (Y/Δ-11)
  const group = slice2Controls.targetGroup;
  const tableNo = group === 'YY12' ? '表 2-11（Y/Y-12 联接组）' : '表 2-13（Y/Δ-11 联接组）';
  const record = slice2Tables[group];
  const verify = computeSlice2Verification(group, record);
  const probeEndpoints = getSlice2ProbeEndpoints(wires) ?? snapshot.acMeters.connectedTerminals;
  const theoMap: Record<string, number | null> = {
    u1V1_2V1: verify.theo1V1_2V1,
    u1W1_2W1: verify.theo1W1_2W1,
    u1V1_2W1: verify.theo1V1_2W1,
  };

  return (
    <section className="data-card" aria-label="三相变压器联接组实验数据表">
      <div className="data-header">
        <div>
          <h2 style={{ margin: 0, fontSize: '1rem' }}>指导书原格式数据表 · {tableNo}</h2>
          <div style={{ fontSize: '0.8rem', color: '#526173', marginTop: 2 }}>
            当前交流表跨接：{probeEndpoints ? probeEndpoints.join(' ↔ ') : '未接表笔'} ·
            实测：{snapshot.acMeters.voltmeterDisplay} V
          </div>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button type="button" className="tool-btn primary" onClick={onRecordSlice2}>
            一键记入当前电压点
          </button>
          <button
            type="button"
            className="mini-btn"
            onClick={() =>
              downloadTextFile(
                `${group}_联接组校核数据.csv`,
                buildSlice2Csv(group, record),
                'text/csv',
              )
            }
          >
            导出 CSV
          </button>
          <button
            type="button"
            className="mini-btn"
            onClick={() =>
              downloadTextFile(
                `${group}_联接组校核数据.md`,
                buildSlice2Markdown(group, record),
                'text/markdown',
              )
            }
          >
            导出 Markdown
          </button>
          <button type="button" className="mini-btn" onClick={onClearSlice2}>
            清空当前组表
          </button>
        </div>
      </div>

      {recordNotice && (
        <p style={{ margin: '0 0 10px', fontSize: '0.82rem', color: '#1d5fd6', fontWeight: 600 }}>
          {recordNotice}
        </p>
      )}
      {verify.sourceDrift > 2 && (
        <p style={{ margin: '0 0 10px', fontSize: '0.82rem', color: '#b45309', fontWeight: 600 }}>
          ⚠ 注意：检测到你在采集 5 个电压的中途变动了三相电源电压（相差 {verify.sourceDrift.toFixed(1)} V），请保持电源稳定在 220 V 重新采集以保证比值精确。
        </p>
      )}

      <div className="table-wrapper" tabIndex={0} role="region" aria-labelledby="t2-cap">
        <table className="exp-table">
          <caption id="t2-cap">{tableNo} 五电压测量与公式校核记录</caption>
          <thead>
            <tr>
              <th scope="col">测点项目</th>
              <th scope="col">测量意义</th>
              <th scope="col">实测电压 (V)</th>
              <th scope="col">采集时电源电压 (V)</th>
              <th scope="col">校核公式计算值 (V)</th>
              <th scope="col">差值 (V)</th>
            </tr>
          </thead>
          <tbody>
            {FIVE_VOLTAGE_PROBES.map((probe) => {
              const item = record[probe.key];
              const theo = theoMap[probe.key];
              const diff = item && theo !== null && theo !== undefined ? Math.abs(item.valueV - theo) : null;
              return (
                <tr key={probe.key}>
                  <th scope="row">{probe.label}</th>
                  <td data-label="测量意义">{probe.role}</td>
                  <td data-label="实测电压 (V)">{item ? item.valueV.toFixed(2) : '—'}</td>
                  <td data-label="采集时电源电压 (V)">{item ? item.sourceV.toFixed(1) : '—'}</td>
                  <td data-label="校核公式计算值 (V)">
                    {theo !== null && theo !== undefined ? theo.toFixed(2) : '仅测原副对比'}
                  </td>
                  <td data-label="差值 (V)">{diff !== null ? diff.toFixed(2) : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="summary-grid">
        <div className="metric-tile">
          <div className="metric-label">实测线电压变比 KL = U1U1,1V1 / U2U1,2V1</div>
          <div className="metric-val">{verify.kl !== null ? verify.kl.toFixed(3) : '待采前两项'}</div>
        </div>
        <div className="metric-tile">
          <div className="metric-label">跨侧电压最大校核误差</div>
          <div className="metric-val">
            {verify.maxErrV !== null ? `${verify.maxErrV.toFixed(2)} V` : '待 5 项测齐'}
          </div>
        </div>
        <div className="metric-tile">
          <div className="metric-label">联接组判定结论</div>
          <div className="metric-val" style={{ color: verify.passed ? '#118a4e' : '#0f172a' }}>
            {verify.passed
              ? `✓ 符合 ${group === 'YY12' ? 'Y/Y-12' : 'Y/Δ-11'} 联接组`
              : verify.allCollected && verify.sourceDrift > 2
                ? '⚠ 采集中途电源发生漂移，未通过校核'
                : verify.allCollected
                  ? '⚠ 实测与目标组别不符，请检查接线'
                  : '采集 5 个电压后自动判别'}
          </div>
        </div>
      </div>
    </section>
  );
};

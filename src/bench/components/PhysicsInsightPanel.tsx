import React from 'react';
import type { SimulationSnapshot } from '../../contracts';

interface PhysicsInsightPanelProps {
  snapshot: SimulationSnapshot;
  ambientTempC: number;
}

export const PhysicsInsightPanel: React.FC<PhysicsInsightPanelProps> = ({
  snapshot,
  ambientTempC,
}) => {
  if (snapshot.sliceId === 'dc-armature-resistance') {
    const dc = snapshot.dcMeters;
    const activeVoltage = Math.abs(dc.trueArmatureVoltageV);
    const hasLoad = activeVoltage > 1e-4 && Math.abs(dc.trueArmatureCurrentA) > 1e-5;
    const copperV = hasLoad ? Math.max(0, activeVoltage - Math.abs(dc.brushDropV)) : 0;
    const brushV = hasLoad ? Math.abs(dc.brushDropV) : 0;
    const brushRatio = hasLoad ? Math.min(100, (brushV / activeVoltage) * 100) : 0;
    const copperRatio = hasLoad ? 100 - brushRatio : 0;
    const raApparent = dc.apparentResistanceOhm;
    const ra75 = raApparent !== null ? raApparent * ((235 + 75) / (235 + ambientTempC)) : null;

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: '0.82rem' }}>
        <div className="metric-tile">
          <div className="metric-label">电枢两端压降构成（为什么电流小时表观电阻会变大？）</div>
          <div style={{ display: 'flex', height: 14, borderRadius: 6, overflow: 'hidden', margin: '8px 0 6px', background: '#e2e8f0' }}>
            <div style={{ width: `${copperRatio}%`, background: '#2563eb' }} title="纯铜绕组压降" />
            <div style={{ width: `${brushRatio}%`, background: '#f59e0b' }} title="电刷接触压降" />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', color: '#334155' }}>
            <span>铜绕组压降：{copperV.toFixed(3)} V（{copperRatio.toFixed(1)}%）</span>
            <span>电刷接触压降：{brushV.toFixed(3)} V（{brushRatio.toFixed(1)}%）</span>
          </div>
        </div>

        <div className="metric-tile">
          <div className="metric-label">实时表观电阻与 75°C 基准换算</div>
          <div style={{ marginTop: 4, lineHeight: 1.6 }}>
            <div>
              当前表观电阻：<strong>{raApparent !== null ? `${raApparent.toFixed(2)} Ω` : '待形成电流回路'}</strong>
              <span style={{ color: '#64748b', marginLeft: 8 }}>
                （纯铜冷态理论值 {dc.copperResistanceAtAmbientOhm.toFixed(2)} Ω）
              </span>
            </div>
            <div>
              75°C 基准换算公式：
              <code>
                R_aref = R_a × (235 + 75) / (235 + {ambientTempC}) ={' '}
                {ra75 !== null ? `${ra75.toFixed(2)} Ω` : '—'}
              </code>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 切片 2：实时电动势时钟相量图
  const ac = snapshot.acMeters;
  const p = ac.phasors;
  const scale = 0.4;
  const cx = 150;
  const cy = 132;

  // 平移使原方中性点位于表盘中心，并旋转 -120° 使几何边 1U1→1V1 恰好指向 12 点（向上）
  const refCenter = p.neutral1;
  const cosRot = -0.5;
  const sinRot = -Math.sqrt(3) / 2;
  const toSvg = (pt: { re: number; im: number }) => {
    const dx = pt.re - refCenter.re;
    const dy = pt.im - refCenter.im;
    const rx = dx * cosRot - dy * sinRot;
    const ry = dx * sinRot + dy * cosRot;
    return {
      x: cx + rx * scale,
      y: cy - ry * scale,
    };
  };

  const p1U = toSvg(p.p1U1);
  const p1V = toSvg(p.p1V1);
  const p1W = toSvg(p.p1W1);
  const p2U = toSvg(p.p2U1);
  const p2V = toSvg(p.p2V1);
  const p2W = toSvg(p.p2W1);
  const center2 = toSvg(p.neutral2);

  // 外推标签坐标避免与三角边或相邻顶点文字重叠
  const pushLabel = (pt: { x: number; y: number }, origin: { x: number; y: number }, dist: number) => {
    const dx = pt.x - origin.x;
    const dy = pt.y - origin.y;
    const len = Math.hypot(dx, dy) || 1;
    return { x: pt.x + (dx / len) * dist, y: pt.y + (dy / len) * dist + 4 };
  };

  const uCoincident = Math.hypot(p1U.x - p2U.x, p1U.y - p2U.y) < 4;
  const l1U = pushLabel(p1U, { x: cx, y: cy }, 16);
  const l1V = pushLabel(p1V, { x: cx, y: cy }, 16);
  const l1W = pushLabel(p1W, { x: cx, y: cy }, 16);
  const l2U = pushLabel(p2U, center2, 16);
  const l2V = pushLabel(p2V, center2, 17);
  const l2W = pushLabel(p2W, center2, 17);

  const hourAngleRad = ac.clockHour !== null ? Math.PI / 2 - ((ac.clockHour % 12) * Math.PI) / 6 : null;
  const hourHandEnd =
    hourAngleRad !== null
      ? { x: cx + Math.cos(hourAngleRad) * 82, y: cy - Math.sin(hourAngleRad) * 82 }
      : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: '0.82rem' }}>
      <div style={{ background: '#fcfdff', border: '1px solid #dbe3ee', borderRadius: 8, padding: 8 }}>
        <svg viewBox="0 0 300 264" role="img" aria-label="三相变压器实时时钟相量图" style={{ width: '100%', height: 235, display: 'block' }}>
          <circle cx={cx} cy={cy} r="106" fill="none" stroke="#e2e8f0" strokeWidth="1.5" strokeDasharray="3 3" />
          {[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((hr, i) => {
            const ang = Math.PI / 2 - (i * Math.PI) / 6;
            const tx = cx + Math.cos(ang) * 118;
            const ty = cy - Math.sin(ang) * 118 + 4;
            const active = ac.clockHour === hr;
            return (
              <text
                key={hr}
                x={tx}
                y={ty}
                textAnchor="middle"
                fontSize={active ? '12' : '9'}
                fontWeight={active ? '800' : '600'}
                fill={active ? '#1d5fd6' : '#64748b'}
              >
                {hr}
              </text>
            );
          })}

          {ac.sourceLineVoltageV > 1 ? (
            <>
              {/* 12点参考指针(1U1→1V1方向)与副方时针 */}
              <line x1={cx} y1={cy} x2={cx} y2={cy - 92} stroke="#d96b1f" strokeWidth="1.6" strokeDasharray="4 3" />
              {hourHandEnd && (
                <line x1={cx} y1={cy} x2={hourHandEnd.x} y2={hourHandEnd.y} stroke="#1d6fd6" strokeWidth="2.8" strokeLinecap="round" />
              )}

              {/* 原方高压电动势三角形 */}
              <polygon
                points={`${p1U.x},${p1U.y} ${p1V.x},${p1V.y} ${p1W.x},${p1W.y}`}
                fill="rgba(217, 107, 31, 0.08)"
                stroke="#d96b1f"
                strokeWidth="2.2"
              />
              {/* 副方低压电动势三角形 */}
              {ac.secondaryConnection !== 'open' && (
                <polygon
                  points={`${p2U.x},${p2U.y} ${p2V.x},${p2V.y} ${p2W.x},${p2W.y}`}
                  fill="rgba(29, 111, 214, 0.16)"
                  stroke="#1d6fd6"
                  strokeWidth="2.2"
                />
              )}

              <circle cx={p1U.x} cy={p1U.y} r="3.5" fill="#d96b1f" />
              <text x={l1U.x} y={l1U.y} textAnchor="middle" fontSize="10" fontWeight="700" fill="#9a3412">
                {uCoincident ? '1U1/2U1' : '1U1'}
              </text>
              <circle cx={p1V.x} cy={p1V.y} r="3.5" fill="#d96b1f" />
              <text x={l1V.x} y={l1V.y} textAnchor="middle" fontSize="10" fontWeight="700" fill="#9a3412">1V1</text>
              <circle cx={p1W.x} cy={p1W.y} r="3.5" fill="#d96b1f" />
              <text x={l1W.x} y={l1W.y} textAnchor="middle" fontSize="10" fontWeight="700" fill="#9a3412">1W1</text>

              {!uCoincident && (
                <>
                  <circle cx={p2U.x} cy={p2U.y} r="3.5" fill="#1d6fd6" />
                  <text x={l2U.x} y={l2U.y} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#1e40af">2U1</text>
                </>
              )}
              <circle cx={p2V.x} cy={p2V.y} r="3.5" fill="#1d6fd6" />
              <text x={l2V.x} y={l2V.y} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#1e40af">2V1</text>
              <circle cx={p2W.x} cy={p2W.y} r="3.5" fill="#1d6fd6" />
              <text x={l2W.x} y={l2W.y} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#1e40af">2W1</text>
            </>
          ) : (
            <text x={cx} y={cy} textAnchor="middle" fontSize="11" fill="#64748b">
              合闸并升压后实时显示三相相量三角形
            </text>
          )}
        </svg>
      </div>

      <div className="metric-tile">
        <div className="metric-label">网表实时识别结果</div>
        <div style={{ marginTop: 4 }}>
          组别判定：<strong>{ac.detectedGroup}</strong>
          {ac.lineRatioKL !== null && (
            <span style={{ marginLeft: 10, color: '#475569' }}>
              线电压变比 KL = <strong>{ac.lineRatioKL.toFixed(3)}</strong>
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

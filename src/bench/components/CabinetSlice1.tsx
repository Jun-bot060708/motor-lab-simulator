import React from 'react';
import type { Slice1Controls, Slice1Snapshot, TerminalId } from '../../contracts';
import { DigitalMeter } from './DigitalMeter';
import { RotaryKnob } from './RotaryKnob';
import { TerminalJack } from './TerminalJack';

interface CabinetSlice1Props {
  controls: Slice1Controls;
  snapshot: Slice1Snapshot;
  wiredTerminals: ReadonlySet<TerminalId>;
  selectedTerminal: TerminalId | null;
  guidedTerminals: ReadonlySet<TerminalId>;
  schematicFocusedTerminals: ReadonlySet<TerminalId>;
  faultTerminals: ReadonlySet<TerminalId>;
  registerTerminal: (id: TerminalId, el: HTMLButtonElement | null) => void;
  onTerminalActivate: (id: TerminalId) => void;
  onTerminalPointerDown: (id: TerminalId, e: React.PointerEvent<HTMLButtonElement>) => void;
  onControlsChange: (patch: Partial<Slice1Controls>) => void;
}

export const CabinetSlice1: React.FC<CabinetSlice1Props> = ({
  controls,
  snapshot,
  wiredTerminals,
  selectedTerminal,
  guidedTerminals,
  schematicFocusedTerminals,
  faultTerminals,
  registerTerminal,
  onTerminalActivate,
  onTerminalPointerDown,
  onControlsChange,
}) => {
  const dc = snapshot.dcMeters;

  const jackProps = (id: TerminalId) => ({
    terminalId: id,
    wired: wiredTerminals.has(id),
    selected: selectedTerminal === id,
    guided: guidedTerminals.has(id),
    schematicFocused: schematicFocusedTerminals.has(id),
    faulted: faultTerminals.has(id),
    registerEl: registerTerminal,
    onActivate: onTerminalActivate,
    onPointerDragStart: onTerminalPointerDown,
  });

  const ammeterStatus = (() => {
    if (snapshot.tripped) return { text: '保护跳闸', tone: 'bad' as const };
    if (dc.ammeterPolarity === 'bypassed') return { text: '表计被旁路', tone: 'bad' as const };
    if (dc.ammeterPolarity === 'reversed') return { text: '极性反接', tone: 'warn' as const };
    if (dc.ammeterPolarity === 'open') return { text: '未接入回路', tone: 'warn' as const };
    if (dc.motorSpinningWarning) return { text: '电流偏大(>0.3A)', tone: 'warn' as const };
    return { text: '串联正常', tone: 'ok' as const };
  })();

  const voltmeterStatus = (() => {
    if (dc.voltmeterOverRange) return { text: '超量程 OL', tone: 'bad' as const };
    if (dc.voltmeterPolarity === 'floating') return { text: '悬浮无回路', tone: 'warn' as const };
    if (dc.voltmeterPolarity === 'reversed') return { text: '极性反接', tone: 'warn' as const };
    if (dc.voltmeterPolarity === 'open') return { text: '表笔未接入', tone: 'warn' as const };
    return { text: `${controls.voltRange} 档`, tone: 'ok' as const };
  })();

  const rotorVisualAngle = controls.rotorDeg;

  return (
    <div className="cabinet-modules-grid">
      {/* 挂件 1：主控制屏 MEL-002I 直流电动机电枢电源 */}
      <section className="nmel-module" aria-label="MEL-002I 直流电动机电枢电源">
        <div className="module-header">
          <span>直流电动机电枢电源</span>
          <span className="module-code">MEL-002I</span>
        </div>
        <div className="module-body">
          <div className="power-controls">
            <button
              type="button"
              className={`push-btn green ${controls.mainPowerOn && !snapshot.tripped ? 'is-on' : ''}`}
              aria-pressed={controls.mainPowerOn}
              onClick={() => onControlsChange({ mainPowerOn: true })}
            >
              闭合电源
            </button>
            <button
              type="button"
              className="push-btn red"
              onClick={() => onControlsChange({ mainPowerOn: false })}
            >
              断开电源
            </button>
            <span className="lamp-pill">
              <span
                className={`lamp-dot ${
                  snapshot.tripped ? 'trip' : controls.mainPowerOn ? 'on' : ''
                }`}
              />
              {snapshot.tripped ? '过流跳闸' : controls.mainPowerOn ? '已合闸供电' : '主电源断开'}
            </span>
          </div>

          <RotaryKnob
            id="slice1-dc-voltage"
            label="电枢电压调节"
            value={controls.dcVoltageV}
            min={0}
            max={220}
            step={1}
            unit="V"
            presets={[
              { label: '退零 0V', value: 0 },
              { label: '实验 110V', value: 110 },
              { label: '额定 220V', value: 220 },
            ]}
            onChange={(dcVoltageV) => onControlsChange({ dcVoltageV })}
          />

          <div className="terminals-row" style={{ justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: 10 }}>
              <TerminalJack {...jackProps('DC_SRC_POS')} label="+" tone="red" hint="直流源正极" />
              <TerminalJack {...jackProps('DC_SRC_NEG')} label="−" tone="black" hint="直流源负极" />
            </div>
            <span style={{ fontSize: '0.78rem', color: '#475569', fontWeight: 600 }}>
              实际输出：{dc.sourceVoltageV.toFixed(1)} V
            </span>
          </div>
        </div>
      </section>

      {/* 挂件 2：NMEL-03/4 可调电阻箱 R1 */}
      <section className="nmel-module" aria-label="NMEL-03/4 可调电阻箱">
        <div className="module-header">
          <span>单相可调电阻箱 R1</span>
          <span className="module-code">NMEL-03/4</span>
        </div>
        <div className="module-body">
          <RotaryKnob
            id="slice1-r1-ohm"
            label="限流电阻 R1"
            value={controls.r1Ohm}
            min={0}
            max={1800}
            step={1}
            unit="Ω"
            presets={[
              { label: '最大 1800Ω', value: 1800 },
              { label: '≈0.20A (530Ω)', value: 530 },
              { label: '≈0.15A (717Ω)', value: 717 },
              { label: '≈0.10A (1083Ω)', value: 1083 },
            ]}
            onChange={(r1Ohm) => onControlsChange({ r1Ohm })}
          />

          <div className="terminals-row" style={{ justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: 10 }}>
              <TerminalJack {...jackProps('R1_A')} label="R1上" tone="orange" hint="R1 固定端" />
              <TerminalJack {...jackProps('R1_B')} label="R1滑" tone="blue" hint="R1 滑动端" />
            </div>
            <span style={{ fontSize: '0.76rem', color: '#475569' }}>
              建议：合闸前先拨至最大 1800 Ω
            </span>
          </div>
        </div>
      </section>

      {/* 挂件 3：NMEL-06/1 直流安培表与双量程电压表 */}
      <section className="nmel-module" aria-label="NMEL-06/1 直流数字仪表">
        <div className="module-header">
          <span>直流电流 / 电压表</span>
          <span className="module-code">NMEL-06/1</span>
        </div>
        <div className="module-body">
          <DigitalMeter
            title="直流安培表 A（2A 档）"
            display={dc.ammeterA === null ? '---' : dc.ammeterA.toFixed(3)}
            unit="A"
            statusText={ammeterStatus.text}
            statusTone={ammeterStatus.tone}
            screenTone={
              ammeterStatus.tone === 'bad'
                ? 'fault'
                : ammeterStatus.tone === 'warn'
                  ? 'amber'
                  : 'green'
            }
          >
            <div className="terminals-row" style={{ marginTop: 4 }}>
              <TerminalJack {...jackProps('DC_A_POS')} label="A+" tone="red" hint="安培表正输入" />
              <TerminalJack {...jackProps('DC_A_NEG')} label="A−" tone="black" hint="安培表负输出" />
            </div>
          </DigitalMeter>

          <DigitalMeter
            title="直流电压表 V"
            display={dc.voltmeterDisplay}
            unit="V"
            statusText={voltmeterStatus.text}
            statusTone={voltmeterStatus.tone}
            screenTone={
              voltmeterStatus.tone === 'bad'
                ? 'fault'
                : voltmeterStatus.tone === 'warn'
                  ? 'amber'
                  : 'green'
            }
          >
            <div className="meter-flags">
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className={`mini-btn ${controls.voltRange === '300V' ? 'active' : ''}`}
                  onClick={() => onControlsChange({ voltRange: '300V' })}
                >
                  300V 粗测档
                </button>
                <button
                  type="button"
                  className={`mini-btn ${controls.voltRange === '20V' ? 'active' : ''}`}
                  onClick={() => onControlsChange({ voltRange: '20V' })}
                >
                  20V 精测档
                </button>
              </div>
            </div>
            <div className="terminals-row" style={{ marginTop: 4 }}>
              <TerminalJack {...jackProps('DC_V_POS')} label="V+" tone="red" hint="电压表正表笔" />
              <TerminalJack {...jackProps('DC_V_NEG')} label="V−" tone="black" hint="电压表负表笔" />
            </div>
          </DigitalMeter>
        </div>
      </section>

      {/* 挂件 4：M03 直流并励电动机 */}
      <section className="nmel-module" aria-label="M03 直流并励电动机">
        <div className="module-header">
          <span>直流并励电动机本体</span>
          <span className="module-code">M03</span>
        </div>
        <div className="module-body">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              background: '#e9eff6',
              borderRadius: 8,
              padding: '8px 10px',
              border: '1px solid #cbd5e1',
            }}
          >
            <svg width="64" height="64" viewBox="0 0 64 64" role="img" aria-label={`电机转子当前位于 ${rotorVisualAngle} 度`}>
              <circle cx="32" cy="32" r="27" fill="#1e293b" stroke="#64748b" strokeWidth="3" />
              <circle cx="32" cy="32" r="18" fill="#334155" stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="3 3" />
              <g transform={`rotate(${rotorVisualAngle} 32 32)`}>
                <line x1="32" y1="32" x2="32" y2="8" stroke="#fbbf24" strokeWidth="4" strokeLinecap="round" />
                <circle cx="32" cy="32" r="5" fill="#e2e8f0" />
              </g>
            </svg>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, marginBottom: 6 }}>
                手动盘车转子位置（消电刷接触误差）
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {([0, 120, 240] as const).map((deg, idx) => (
                  <button
                    key={deg}
                    type="button"
                    className={`mini-btn ${controls.rotorDeg === deg ? 'active' : ''}`}
                    onClick={() => onControlsChange({ rotorDeg: deg })}
                  >
                    {deg}° ({idx === 0 ? '起始位' : `${idx}/3周`})
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#0f172a', marginBottom: 4 }}>
                电枢绕组（本实验测量对象）
              </div>
              <div className="terminals-row">
                <TerminalJack {...jackProps('M03_A1')} label="A1" tone="red" hint="电枢绕组首端" />
                <TerminalJack {...jackProps('M03_A2')} label="A2" tone="black" hint="电枢绕组尾端" />
              </div>
            </div>
            <div>
              <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#64748b', marginBottom: 4 }}>
                并励绕组（冷态测阻勿接）
              </div>
              <div className="terminals-row">
                <TerminalJack {...jackProps('M03_F1')} label="F1" tone="blue" hint="励磁首端（本实验不接）" />
                <TerminalJack {...jackProps('M03_F2')} label="F2" tone="blue" hint="励磁尾端（本实验不接）" />
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.78rem', color: '#475569' }}>
            <label htmlFor="ambient-temp-input" style={{ fontWeight: 600 }}>
              实验室室温 θa (°C)：
            </label>
            <input
              id="ambient-temp-input"
              type="number"
              min={0}
              max={45}
              step={0.5}
              value={controls.ambientTempC}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v)) {
                  onControlsChange({ ambientTempC: Math.min(45, Math.max(0, v)) });
                }
              }}
              style={{
                width: 68,
                padding: '3px 6px',
                borderRadius: 5,
                border: '1px solid #94a3b8',
              }}
            />
          </div>
        </div>
      </section>
    </div>
  );
};

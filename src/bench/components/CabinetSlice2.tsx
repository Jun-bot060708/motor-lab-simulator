import React from 'react';
import type { Slice2Controls, Slice2Snapshot, TerminalId } from '../../contracts';
import { FIVE_VOLTAGE_PROBES } from '../../labs/slice2TransformerVectorGroup';
import { DigitalMeter } from './DigitalMeter';
import { RotaryKnob } from './RotaryKnob';
import { TerminalJack } from './TerminalJack';

interface CabinetSlice2Props {
  controls: Slice2Controls;
  snapshot: Slice2Snapshot;
  wiredTerminals: ReadonlySet<TerminalId>;
  selectedTerminal: TerminalId | null;
  guidedTerminals: ReadonlySet<TerminalId>;
  schematicFocusedTerminals: ReadonlySet<TerminalId>;
  faultTerminals: ReadonlySet<TerminalId>;
  registerTerminal: (id: TerminalId, el: HTMLButtonElement | null) => void;
  onTerminalActivate: (id: TerminalId) => void;
  onTerminalPointerDown: (id: TerminalId, e: React.PointerEvent<HTMLButtonElement>) => void;
  onControlsChange: (patch: Partial<Slice2Controls>) => void;
  onQuickProbe: (from: TerminalId, to: TerminalId) => void;
}

export const CabinetSlice2: React.FC<CabinetSlice2Props> = ({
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
  onQuickProbe,
}) => {
  const ac = snapshot.acMeters;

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

  const acMeterStatus = (() => {
    if (snapshot.tripped) return { text: '保护跳闸', tone: 'bad' as const };
    if (ac.floatingMeasurement) return { text: '悬浮隔离(无共地)', tone: 'bad' as const };
    if (ac.voltmeterV === null) return { text: '表笔未接好', tone: 'warn' as const };
    return { text: '有效交流真有效值', tone: 'ok' as const };
  })();

  const hvPhases: { u: TerminalId; v: TerminalId; name: string }[] = [
    { u: 'XF_1U1', v: 'XF_1U2', name: 'U 相' },
    { u: 'XF_1V1', v: 'XF_1V2', name: 'V 相' },
    { u: 'XF_1W1', v: 'XF_1W2', name: 'W 相' },
  ];

  const lvPhases: { u: TerminalId; v: TerminalId; name: string }[] = [
    { u: 'XF_2U1', v: 'XF_2U2', name: 'u 相' },
    { u: 'XF_2V1', v: 'XF_2V2', name: 'v 相' },
    { u: 'XF_2W1', v: 'XF_2W2', name: 'w 相' },
  ];

  return (
    <div className="cabinet-modules-grid">
      {/* 挂件 1：主控制屏 三相交流调压电源 */}
      <section className="nmel-module" aria-label="主控制屏三相交流调压电源">
        <div className="module-header">
          <span>主控制屏 · 三相交流电源</span>
          <span className="module-code">0–250V AC</span>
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
              {snapshot.tripped ? '过流跳闸' : controls.mainPowerOn ? '三相输出中' : '退零待合闸'}
            </span>
          </div>

          <RotaryKnob
            id="slice2-ac-voltage"
            label="三相线电压调压"
            value={controls.acLineVoltageV}
            min={0}
            max={250}
            step={1}
            unit="V"
            presets={[
              { label: '归零 0V', value: 0 },
              { label: '额定 220V', value: 220 },
            ]}
            onChange={(acLineVoltageV) => onControlsChange({ acLineVoltageV })}
          />

          <div className="terminals-row" style={{ justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: 10 }}>
              <TerminalJack {...jackProps('AC_U')} label="U" tone="yellow" hint="三相电源 U 相" />
              <TerminalJack {...jackProps('AC_V')} label="V" tone="green" hint="三相电源 V 相" />
              <TerminalJack {...jackProps('AC_W')} label="W" tone="red" hint="三相电源 W 相" />
            </div>
            <span style={{ fontSize: '0.78rem', color: '#475569', fontWeight: 600 }}>
              线电压：{ac.sourceLineVoltageV.toFixed(1)} V
            </span>
          </div>
        </div>
      </section>

      {/* 挂件 2：NMEL-17D 交流数字电压表与快捷换测 */}
      <section className="nmel-module" aria-label="NMEL-17D 交流数字电压表">
        <div className="module-header">
          <span>交流数字电压表</span>
          <span className="module-code">NMEL-17D</span>
        </div>
        <div className="module-body">
          <DigitalMeter
            title="交流电压表 V（真有效值）"
            display={ac.voltmeterDisplay}
            unit="V"
            statusText={acMeterStatus.text}
            statusTone={acMeterStatus.tone}
            screenTone={
              acMeterStatus.tone === 'bad'
                ? 'fault'
                : acMeterStatus.tone === 'warn'
                  ? 'amber'
                  : 'green'
            }
          >
            <div className="terminals-row" style={{ justifyContent: 'space-between', marginTop: 4 }}>
              <div style={{ display: 'flex', gap: 10 }}>
                <TerminalJack {...jackProps('AC_V_POS')} label="V+" tone="red" hint="交流电压表红表笔" />
                <TerminalJack {...jackProps('AC_V_NEG')} label="V−" tone="black" hint="交流电压表黑表笔" />
              </div>
              <span style={{ fontSize: '0.75rem', color: '#cbd5e1' }}>
                识别组别：<strong style={{ color: '#6ef7b5' }}>{ac.detectedGroup}</strong>
              </span>
            </div>
          </DigitalMeter>

          <div>
            <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#334155', marginBottom: 5 }}>
              快捷换测表笔（也可手动拖拽表笔插孔）：
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              {FIVE_VOLTAGE_PROBES.map((probe) => (
                <button
                  key={probe.key}
                  type="button"
                  className="mini-btn"
                  onClick={() => onQuickProbe(probe.from, probe.to)}
                >
                  {probe.shortLabel}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 挂件 3：NMEL-02 三相三芯柱变压器 12 端子盘 */}
      <section className="nmel-module wide" aria-label="NMEL-02 三相变压器挂件">
        <div className="module-header">
          <span>三相三芯柱变压器（220V / 55V）</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: '0.76rem', color: '#cbd5e1' }}>目标接线组别：</span>
            <button
              type="button"
              className={`mini-btn ${controls.targetGroup === 'YY12' ? 'active' : ''}`}
              onClick={() => onControlsChange({ targetGroup: 'YY12' })}
            >
              Y/Y-12 (图 2-10)
            </button>
            <button
              type="button"
              className={`mini-btn ${controls.targetGroup === 'YD11' ? 'active' : ''}`}
              onClick={() => onControlsChange({ targetGroup: 'YD11' })}
            >
              Y/Δ-11 (图 2-12)
            </button>
            <span className="module-code">NMEL-02</span>
          </div>
        </div>
        <div className="module-body">
          <div className="xf-sides">
            {/* 原方高压侧 */}
            <div className="xf-side-box hv">
              <div className="xf-side-title">高压原方绕组（橙框 · 首端 1*1 为同名端 •）</div>
              {hvPhases.map((ph) => (
                <div key={ph.name} className="xf-phase-row">
                  <TerminalJack
                    {...jackProps(ph.u)}
                    label={ph.u.replace('XF_', '')}
                    tone="orange"
                    hint={`${ph.name}高压首端（同名端）`}
                  />
                  <svg width="86" height="24" viewBox="0 0 86 24" aria-hidden="true">
                    <circle cx="8" cy="6" r="2.6" fill="#d96b1f" />
                    <line x1="0" y1="14" x2="18" y2="14" stroke="#475569" strokeWidth="2" />
                    <path
                      d="M18,14 A6,6 0 0,1 30,14 A6,6 0 0,1 42,14 A6,6 0 0,1 54,14 A6,6 0 0,1 66,14"
                      fill="none"
                      stroke="#9a3412"
                      strokeWidth="2.2"
                    />
                    <line x1="66" y1="14" x2="86" y2="14" stroke="#475569" strokeWidth="2" />
                  </svg>
                  <TerminalJack
                    {...jackProps(ph.v)}
                    label={ph.v.replace('XF_', '')}
                    tone="orange"
                    hint={`${ph.name}高压尾端`}
                  />
                </div>
              ))}
            </div>

            {/* 铁芯符号 */}
            <div className="xf-core-bars" aria-hidden="true">
              <svg width="26" height="140" viewBox="0 0 26 140">
                <line x1="8" y1="6" x2="8" y2="134" stroke="#334155" strokeWidth="4" />
                <line x1="18" y1="6" x2="18" y2="134" stroke="#334155" strokeWidth="4" />
              </svg>
              <span>铁芯耦合</span>
              <span>k=4.0</span>
            </div>

            {/* 副方低压侧 */}
            <div className="xf-side-box lv">
              <div className="xf-side-title">低压副方绕组（蓝框 · 首端 2*1 为同名端 •）</div>
              {lvPhases.map((ph) => (
                <div key={ph.name} className="xf-phase-row">
                  <TerminalJack
                    {...jackProps(ph.u)}
                    label={ph.u.replace('XF_', '')}
                    tone="blue"
                    hint={`${ph.name}低压首端（同名端）`}
                  />
                  <svg width="86" height="24" viewBox="0 0 86 24" aria-hidden="true">
                    <circle cx="8" cy="6" r="2.6" fill="#1d6fd6" />
                    <line x1="0" y1="14" x2="18" y2="14" stroke="#475569" strokeWidth="2" />
                    <path
                      d="M18,14 A6,6 0 0,1 30,14 A6,6 0 0,1 42,14 A6,6 0 0,1 54,14 A6,6 0 0,1 66,14"
                      fill="none"
                      stroke="#1e40af"
                      strokeWidth="2.2"
                    />
                    <line x1="66" y1="14" x2="86" y2="14" stroke="#475569" strokeWidth="2" />
                  </svg>
                  <TerminalJack
                    {...jackProps(ph.v)}
                    label={ph.v.replace('XF_', '')}
                    tone="blue"
                    hint={`${ph.name}低压尾端`}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

import React, { useState } from 'react';
import type { SimulationSnapshot, Slice1Controls, Slice2Controls, WireConnection } from '../../contracts';
import { PhysicsInsightPanel } from '../../bench/components/PhysicsInsightPanel';
import { SLICE1_META, SLICE1_TASK_STEPS } from '../../labs/slice1DcColdResistance';
import { SLICE2_META, SLICE2_TASK_STEPS } from '../../labs/slice2TransformerVectorGroup';

interface GuideSidebarProps {
  snapshot: SimulationSnapshot;
  wires: readonly WireConnection[];
  slice1Controls: Slice1Controls;
  slice2Controls: Slice2Controls;
  slice1RecordedCount: number;
  slice2RecordedKeys: Set<string>;
}

export const GuideSidebar: React.FC<GuideSidebarProps> = ({
  snapshot,
  wires,
  slice1Controls,
  slice2Controls,
  slice1RecordedCount,
  slice2RecordedKeys,
}) => {
  const [tab, setTab] = useState<'guide' | 'physics'>('guide');
  const [selectedChoice, setSelectedChoice] = useState<Record<string, string>>({});

  const isSlice1 = snapshot.sliceId === 'dc-armature-resistance';
  const meta = isSlice1 ? SLICE1_META : SLICE2_META;
  const quiz = meta.predictionQuiz;
  const picked = selectedChoice[snapshot.sliceId] ?? null;

  return (
    <section className="side-card" aria-label="零基础伴学与物理透视">
      <div className="side-card-header">
        <h2 className="side-card-title">零基础伴学助手</h2>
        <div className="sub-tabs" role="tablist" aria-label="伴学内容切换">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'guide'}
            className={`sub-tab ${tab === 'guide' ? 'active' : ''}`}
            onClick={() => setTab('guide')}
          >
            步骤 & 预习卡
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'physics'}
            className={`sub-tab ${tab === 'physics' ? 'active' : ''}`}
            onClick={() => setTab('physics')}
          >
            物理透视
          </button>
        </div>
      </div>

      <div className="side-card-body">
        {tab === 'guide' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {/* 30 秒微卡 */}
            <div style={{ background: '#f8fafc', border: '1px solid #dbe3ee', borderRadius: 8, padding: '8px 10px', fontSize: '0.8rem' }}>
              <div style={{ fontWeight: 700, color: '#0f172a', marginBottom: 4 }}>30 秒原理微卡</div>
              <p style={{ margin: '0 0 6px', color: '#334155' }}>
                <strong>做这个干嘛：</strong>{meta.previewCard.goal}
              </p>
              <p style={{ margin: '0 0 6px', color: '#334155' }}>
                <strong>物理本质：</strong>{meta.previewCard.physicsEssence}
              </p>
              <ul style={{ margin: 0, paddingLeft: 18, color: '#9a3412' }}>
                {meta.previewCard.safetyRedlines.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>

            {/* 1 道互动预测题 */}
            <div className="quiz-box">
              <div style={{ fontWeight: 700, color: '#1e3a8a', marginBottom: 4 }}>课前 10 秒猜一猜</div>
              <div>{quiz.question}</div>
              {quiz.options.map((opt) => {
                const isPicked = picked === opt.id;
                const cls =
                  picked !== null && opt.id === quiz.correctId
                    ? 'quiz-option correct'
                    : isPicked && opt.id !== quiz.correctId
                      ? 'quiz-option wrong'
                      : 'quiz-option';
                return (
                  <button
                    key={opt.id}
                    type="button"
                    className={cls}
                    onClick={() =>
                      setSelectedChoice((prev) => ({ ...prev, [snapshot.sliceId]: opt.id }))
                    }
                  >
                    {opt.label}
                  </button>
                );
              })}
              {picked !== null && (
                <p style={{ margin: '8px 0 0', color: '#0f172a', fontWeight: 600 }}>
                  {quiz.explanation}
                </p>
              )}
            </div>

            {/* 实操步骤自动打勾清单 */}
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.84rem', marginBottom: 6 }}>
                实验操作进度清单（自动检测）
              </div>
              <ol className="step-list">
                {isSlice1
                  ? SLICE1_TASK_STEPS.map((step) => {
                      const done = step.checkDone(
                        snapshot,
                        slice1Controls,
                        [...wires],
                        slice1RecordedCount,
                      );
                      return (
                        <li key={step.id} className={`step-item ${done ? 'done' : ''}`}>
                          <div style={{ fontWeight: 700 }}>
                            {done ? '✅ ' : '⬜ '}
                            {step.title}
                          </div>
                          <div style={{ color: '#475569', marginTop: 2 }}>{step.detail}</div>
                        </li>
                      );
                    })
                  : SLICE2_TASK_STEPS.map((step) => {
                      const done = step.checkDone(
                        snapshot,
                        slice2Controls,
                        [...wires],
                        slice2RecordedKeys,
                      );
                      return (
                        <li key={step.id} className={`step-item ${done ? 'done' : ''}`}>
                          <div style={{ fontWeight: 700 }}>
                            {done ? '✅ ' : '⬜ '}
                            {step.title}
                          </div>
                          <div style={{ color: '#475569', marginTop: 2 }}>{step.detail}</div>
                        </li>
                      );
                    })}
              </ol>
            </div>
          </div>
        ) : (
          <PhysicsInsightPanel snapshot={snapshot} ambientTempC={slice1Controls.ambientTempC} />
        )}
      </div>
    </section>
  );
};

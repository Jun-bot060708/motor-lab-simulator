import React from 'react';

interface DigitalMeterProps {
  title: string;
  display: string;
  unit: string;
  statusText: string;
  statusTone?: 'ok' | 'warn' | 'bad';
  screenTone?: 'green' | 'amber' | 'fault';
  children?: React.ReactNode;
}

export const DigitalMeter: React.FC<DigitalMeterProps> = ({
  title,
  display,
  unit,
  statusText,
  statusTone = 'ok',
  screenTone = 'green',
  children,
}) => {
  return (
    <div className="meter-box">
      <div className="meter-top">
        <span>{title}</span>
        <span className={`meter-flag-tag ${statusTone}`}>{statusText}</span>
      </div>
      <div className="meter-screen" aria-live="polite">
        <span className={`meter-value ${screenTone === 'green' ? '' : screenTone}`}>
          {display}
        </span>
        <span className="meter-unit">{unit}</span>
      </div>
      {children}
    </div>
  );
};

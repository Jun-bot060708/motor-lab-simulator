// 标准 NMEL 教学实验台参数。额定值采用任务规格，拟合值与保护值用于教学模拟。
export const STANDARD_NMEL_PARAMS = {
  dc: {
    nominal: { armatureOhmAt20C: 14.8, copperTemperatureConstantC: 235 },
    fit: {
      brushCurrentScaleA: 0.18,
      brushByRotor: {
        0: { saturationV: 0.24, contactOhm: 0.42 },
        120: { saturationV: 0.27, contactOhm: 0.49 },
        240: { saturationV: 0.21, contactOhm: 0.35 },
      },
    },
    teaching: {
      ammeterOhm: 0.15,
      recommendedStartVoltageV: 5,
      recommendedStartResistanceOhm: 1600,
      minimumExternalResistanceOhm: 5,
      overcurrentA: 2.5,
      motorSpinningCurrentA: 0.30,
      voltmeter: {
        '300V': { resolutionV: 0.5, overRangeV: 300, decimals: 1 },
        '20V': { resolutionV: 0.01, overRangeV: 20.5, decimals: 2 },
      },
    },
  },
  ac: {
    nominal: { primaryPhaseVoltageV: 127, secondaryPhaseVoltageV: 31.75, turnsRatio: 4 },
    fit: {
      primaryLeakageOhm: { re: 0.35, im: 0.24 },
      secondaryLeakageOhm: { re: 0.035, im: 0.022 },
      magnetizingAdmittanceS: { re: 0.00012, im: -0.0006 },
      // 三柱铁芯的零序磁通经铁芯外闭合，零序励磁电感较低。
      zeroSequenceExtraAdmittanceS: { re: 0, im: -0.25 },
    },
    teaching: { maximumLineVoltageV: 250, primaryTripA: 5, secondaryTripA: 12 },
  },
} as const;

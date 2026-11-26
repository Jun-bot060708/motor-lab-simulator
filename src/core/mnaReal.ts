import { findReferences } from './netlist';
import type { NodePair } from './netlist';

interface Resistor {
  nodes: NodePair;
  ohm: number;
}

interface VoltageSource {
  nodes: NodePair;
  volts: number;
}

interface NonlinearBranch {
  nodes: NodePair;
  currentAt(volts: number): { amperes: number; slopeS: number };
}

interface RealCircuit {
  nodes: readonly string[];
  references?: readonly string[];
  resistors: readonly Resistor[];
  sources: readonly VoltageSource[];
  nonlinear?: readonly NonlinearBranch[];
}

function eliminate(matrix: number[][], rhs: number[]): number[] {
  const size = rhs.length;
  for (let col = 0; col < size; col++) {
    let pivot = col;
    for (let row = col + 1; row < size; row++) {
      if (Math.abs(matrix[row][col]) > Math.abs(matrix[pivot][col])) pivot = row;
    }
    if (Math.abs(matrix[pivot][col]) < 1e-14) throw new Error('实数方程组奇异');
    [matrix[col], matrix[pivot]] = [matrix[pivot], matrix[col]];
    [rhs[col], rhs[pivot]] = [rhs[pivot], rhs[col]];
    for (let row = col + 1; row < size; row++) {
      const factor = matrix[row][col] / matrix[col][col];
      for (let j = col + 1; j < size; j++) matrix[row][j] -= factor * matrix[col][j];
      rhs[row] -= factor * rhs[col];
    }
  }
  const solution = Array<number>(size).fill(0);
  for (let row = size - 1; row >= 0; row--) {
    let value = rhs[row];
    for (let col = row + 1; col < size; col++) value -= matrix[row][col] * solution[col];
    solution[row] = value / matrix[row][row];
  }
  return solution;
}

export function solveRealMna(circuit: RealCircuit) {
  const { nodes, resistors, sources, nonlinear = [] } = circuit;
  const activeSources = sources.filter(({ nodes: [a, b], volts }) => {
    if (a !== b) return true;
    if (volts !== 0) throw new Error('电压源两端被短接');
    return false;
  });
  const { index, sameComponent } = findReferences(
    nodes, [...resistors, ...activeSources, ...nonlinear].map(branch => branch.nodes), circuit.references ?? [],
  );
  const size = index.size + activeSources.length;
  const nodeVoltage = (values: number[], node: string) => values[index.get(node) ?? -1] ?? 0;
  const voltage = (values: number[], [a, b]: NodePair) => nodeVoltage(values, a) - nodeVoltage(values, b);

  function residual(values: number[]) {
    const net = new Map(nodes.map(node => [node, 0]));
    const scale = new Map(net);
    const addCurrent = ([a, b]: NodePair, amperes: number) => {
      net.set(a, net.get(a)! + amperes);
      net.set(b, net.get(b)! - amperes);
      scale.set(a, scale.get(a)! + Math.abs(amperes));
      scale.set(b, scale.get(b)! + Math.abs(amperes));
    };
    for (const branch of resistors) addCurrent(branch.nodes, voltage(values, branch.nodes) / branch.ohm);
    for (const branch of nonlinear) addCurrent(branch.nodes, branch.currentAt(voltage(values, branch.nodes)).amperes);
    let sourceError = 0;
    activeSources.forEach((branch, i) => {
      addCurrent(branch.nodes, values[index.size + i]);
      sourceError = Math.max(sourceError, Math.abs(voltage(values, branch.nodes) - branch.volts)
        / Math.max(1, Math.abs(branch.volts)));
    });
    const kcl = Math.max(0, ...nodes.map(node => Math.abs(net.get(node)!) / Math.max(1, scale.get(node)!)));
    return { kcl, error: Math.max(kcl, sourceError) };
  }

  let values = Array<number>(size).fill(0);
  let state = residual(values);
  // 以支路切线导纳和截距组装牛顿方程，用残差回退步长。
  for (let iteration = 0; state.error > 1e-11 && iteration < 80; iteration++) {
    const matrix = Array.from({ length: size }, () => Array<number>(size).fill(0));
    const rhs = Array<number>(size).fill(0);
    const incidence = ([a, b]: NodePair) => [[index.get(a), 1], [index.get(b), -1]] as const;
    const stamp = (pair: NodePair, conductance: number, offset = 0) => {
      for (const [i, signI] of incidence(pair)) {
        if (i === undefined) continue;
        rhs[i] -= signI * offset;
        for (const [j, signJ] of incidence(pair)) {
          if (j !== undefined) matrix[i][j] += signI * signJ * conductance;
        }
      }
    };
    for (const branch of resistors) stamp(branch.nodes, 1 / branch.ohm);
    for (const branch of nonlinear) {
      const previousV = voltage(values, branch.nodes);
      const { amperes, slopeS } = branch.currentAt(previousV);
      stamp(branch.nodes, slopeS, amperes - previousV * slopeS);
    }
    activeSources.forEach((branch, i) => {
      const column = index.size + i;
      for (const [row, sign] of incidence(branch.nodes)) {
        if (row === undefined) continue;
        matrix[row][column] += sign;
        matrix[column][row] += sign;
      }
      rhs[column] = branch.volts;
    });
    const next = eliminate(matrix, rhs);
    let step = 1;
    let candidate = next;
    let candidateState = residual(candidate);
    while (candidateState.error > state.error && step > 1 / 1024) {
      step /= 2;
      candidate = values.map((previous, i) => previous + step * (next[i] - previous));
      candidateState = residual(candidate);
    }
    values = candidate;
    state = candidateState;
  }
  if (!Number.isFinite(state.error) || state.error > 1e-10) throw new Error('实数电路迭代未收敛');
  const currents = new Map(activeSources.map((source, i) => [source, values[index.size + i]]));
  return {
    voltage: (pair: NodePair) => sameComponent(...pair) ? voltage(values, pair) : null,
    sourceCurrents: sources.map(source => currents.get(source) ?? 0),
    sameComponent,
    kclResidual: state.kcl,
  };
}

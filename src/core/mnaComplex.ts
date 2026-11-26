import type { ComplexPoint } from '../contracts/types';
import { findReferences } from './netlist';
import type { NodePair } from './netlist';

export const complex = (re = 0, im = 0): ComplexPoint => ({ re, im });
export const add = (a: ComplexPoint, b: ComplexPoint) => complex(a.re + b.re, a.im + b.im);
export const subtract = (a: ComplexPoint, b: ComplexPoint) => complex(a.re - b.re, a.im - b.im);
export const scale = (a: ComplexPoint, k: number) => complex(a.re * k, a.im * k);
export const multiply = (a: ComplexPoint, b: ComplexPoint) =>
  complex(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
export const magnitude = (a: ComplexPoint) => Math.hypot(a.re, a.im);
export const divide = (a: ComplexPoint, b: ComplexPoint) => {
  const square = b.re ** 2 + b.im ** 2;
  return complex((a.re * b.re + a.im * b.im) / square, (a.im * b.re - a.re * b.im) / square);
};
export const angleDeg = (a: ComplexPoint) => Math.atan2(a.im, a.re) * 180 / Math.PI;

export interface CoupledAdmittance {
  // 每个端口对应一条导电支路，非对角项只耦合电压和电流。
  ports: readonly NodePair[];
  matrix: readonly (readonly ComplexPoint[])[];
}

export interface ComplexVoltageSource {
  nodes: NodePair;
  volts: ComplexPoint;
}

interface ComplexCircuit {
  nodes: readonly string[];
  references?: readonly string[];
  admittances: readonly CoupledAdmittance[];
  sources: readonly ComplexVoltageSource[];
}

function eliminate(matrix: ComplexPoint[][], rhs: ComplexPoint[]): ComplexPoint[] {
  const size = rhs.length;
  for (let col = 0; col < size; col++) {
    let pivot = col;
    for (let row = col + 1; row < size; row++) {
      if (magnitude(matrix[row][col]) > magnitude(matrix[pivot][col])) pivot = row;
    }
    if (magnitude(matrix[pivot][col]) < 1e-14) throw new Error('复数方程组奇异');
    [matrix[col], matrix[pivot]] = [matrix[pivot], matrix[col]];
    [rhs[col], rhs[pivot]] = [rhs[pivot], rhs[col]];
    for (let row = col + 1; row < size; row++) {
      const factor = divide(matrix[row][col], matrix[col][col]);
      for (let j = col + 1; j < size; j++) {
        matrix[row][j] = subtract(matrix[row][j], multiply(factor, matrix[col][j]));
      }
      rhs[row] = subtract(rhs[row], multiply(factor, rhs[col]));
    }
  }
  const solution: ComplexPoint[] = Array.from({ length: size }, () => complex());
  for (let row = size - 1; row >= 0; row--) {
    let value = rhs[row];
    for (let col = row + 1; col < size; col++) value = subtract(value, multiply(matrix[row][col], solution[col]));
    solution[row] = divide(value, matrix[row][row]);
  }
  return solution;
}

export function solveComplexMna(circuit: ComplexCircuit) {
  const { nodes, admittances, sources } = circuit;
  const activeSources = sources.filter(({ nodes: [a, b], volts }) => {
    if (a !== b) return true;
    if (magnitude(volts) !== 0) throw new Error('交流电压源两端被短接');
    return false;
  });
  const { index, sameComponent } = findReferences(nodes, [
    ...admittances.flatMap(branch => branch.ports), ...activeSources.map(source => source.nodes),
  ], circuit.references ?? []);
  const size = index.size + activeSources.length;
  const matrix = Array.from({ length: size }, () => Array.from({ length: size }, () => complex()));
  const rhs = Array.from({ length: size }, () => complex());
  const incidence = ([a, b]: NodePair) => [[index.get(a), 1], [index.get(b), -1]] as const;

  for (const branch of admittances) {
    branch.ports.forEach((output, i) => branch.ports.forEach((input, j) => {
      for (const [row, signRow] of incidence(output)) {
        if (row === undefined) continue;
        for (const [col, signCol] of incidence(input)) {
          if (col === undefined) continue;
          matrix[row][col] = add(matrix[row][col], scale(branch.matrix[i][j], signRow * signCol));
        }
      }
    }));
  }
  activeSources.forEach((source, i) => {
    const column = index.size + i;
    for (const [row, sign] of incidence(source.nodes)) {
      if (row === undefined) continue;
      matrix[row][column] = add(matrix[row][column], complex(sign));
      matrix[column][row] = add(matrix[column][row], complex(sign));
    }
    rhs[column] = source.volts;
  });

  const values = eliminate(matrix, rhs);
  if (values.some(value => !Number.isFinite(magnitude(value)))) throw new Error('交流求解结果无效');
  const nodeVoltage = (node: string) => values[index.get(node) ?? -1] ?? complex();
  const voltage = ([a, b]: NodePair) => sameComponent(a, b)
    ? subtract(nodeVoltage(a), nodeVoltage(b))
    : null;
  const branchCurrents = admittances.map(branch => branch.matrix.map(row =>
    row.reduce((sum, coefficient, input) =>
      add(sum, multiply(coefficient, voltage(branch.ports[input])!)), complex())));
  const activeCurrents = new Map(activeSources.map((source, i) => [source, values[index.size + i]]));
  const sourceCurrents = sources.map(source => activeCurrents.get(source) ?? complex());

  const net = new Map(nodes.map(node => [node, complex()]));
  const currentScale = new Map(nodes.map(node => [node, 0]));
  const addCurrent = ([a, b]: NodePair, current: ComplexPoint) => {
    net.set(a, add(net.get(a)!, current));
    net.set(b, subtract(net.get(b)!, current));
    currentScale.set(a, currentScale.get(a)! + magnitude(current));
    currentScale.set(b, currentScale.get(b)! + magnitude(current));
  };
  admittances.forEach((branch, i) => branch.ports.forEach((port, j) => addCurrent(port, branchCurrents[i][j])));
  sources.forEach((source, i) => addCurrent(source.nodes, sourceCurrents[i]));

  return {
    voltage, nodeVoltage, sameComponent, branchCurrents, sourceCurrents,
    kclResidual: Math.max(0, ...nodes.map(node => magnitude(net.get(node)!) / Math.max(1, currentScale.get(node)!))),
  };
}

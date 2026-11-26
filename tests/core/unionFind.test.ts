import { expect, test } from 'vitest';
import { UnionFind, findWirePath } from '../../src/core/unionFind';
import { buildNetlist } from '../../src/core/netlist';
import { solveRealMna } from '../../src/core/mnaReal';

test('多级合并后查询得到同一个根，重复合并保持等价类', () => {
  const sets = new UnionFind(['a', 'b', 'c', 'd', 'e']);
  sets.union('a', 'b');
  sets.union('c', 'd');
  sets.union('a', 'c');
  expect(sets.find('d')).toBe(sets.find('b'));
  expect(sets.find('d')).toBe(sets.find('a'));
  sets.union('d', 'a');
  expect(sets.find('e')).not.toBe(sets.find('d'));
});

test('导线路径保留实际导线编号，重建网表后拆线解除连通', () => {
  const wires = [
    { id: 'w1', from: 'DC_SRC_POS', to: 'R1_A' },
    { id: 'w2', from: 'R1_A', to: 'DC_SRC_NEG' },
    { id: 'w3', from: 'R1_A', to: 'DC_A_POS' },
  ] as const;
  expect(findWirePath(wires, 'DC_SRC_POS', 'DC_SRC_NEG')).toEqual(['w1', 'w2']);
  expect(findWirePath(wires, 'DC_SRC_POS', 'M03_A1')).toBeNull();
  expect(buildNetlist('dc-armature-resistance', wires).same('DC_SRC_POS', 'DC_SRC_NEG')).toBe(true);
  expect(buildNetlist('dc-armature-resistance', [wires[0], wires[2]])
    .same('DC_SRC_POS', 'DC_SRC_NEG')).toBe(false);
});

test('实数 MNA 可求零伏电压源的支路电流并识别孤立网络', () => {
  const result = solveRealMna({
    nodes: ['a', 'b', 'c', 'd', 'e'],
    resistors: [{ nodes: ['b', 'c'], ohm: 5 }, { nodes: ['d', 'e'], ohm: 100 }],
    sources: [{ nodes: ['a', 'c'], volts: 10 }, { nodes: ['a', 'b'], volts: 0 }],
    references: ['c', 'e'],
  });
  expect(result.sourceCurrents).toEqual([-2, 2]);
  expect(result.voltage(['a', 'b'])).toBe(0);
  expect(result.voltage(['d', 'e'])).toBe(0);
  expect(result.voltage(['a', 'e'])).toBeNull();
  expect(result.kclResidual).toBeLessThan(1e-12);
});

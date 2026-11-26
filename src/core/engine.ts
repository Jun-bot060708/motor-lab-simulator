import type { SimulationInput, SimulationSnapshot, Slice1Snapshot, Slice2Snapshot } from '../contracts/types';
import { simulateDcArmature } from '../models/dcArmature';
import { simulateTransformer } from '../models/threePhaseTransformer';

export function runSimulation(input: Extract<SimulationInput, { sliceId: 'dc-armature-resistance' }>): Slice1Snapshot;
export function runSimulation(input: Extract<SimulationInput, { sliceId: 'transformer-vector-group' }>): Slice2Snapshot;
export function runSimulation(input: SimulationInput): SimulationSnapshot;
export function runSimulation(input: SimulationInput): SimulationSnapshot {
  return input.sliceId === 'dc-armature-resistance' ? simulateDcArmature(input) : simulateTransformer(input);
}

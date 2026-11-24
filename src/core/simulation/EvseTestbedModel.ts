export type EvCpState = 'A' | 'B' | 'C' | 'E' | 'F' | 'invalid_3v';

export interface EvCpStateSpec {
  readonly state: EvCpState;
  readonly label: string;
  readonly mv: number;
}

export const CP_EV_STATES: readonly EvCpStateSpec[] = [
  { state: 'A', label: 'State A (+12V)', mv: 12000 },
  { state: 'B', label: 'State B (+9V)', mv: 9000 },
  { state: 'C', label: 'State C (+6V)', mv: 6000 },
  { state: 'E', label: 'State E (0V)', mv: 0 },
  { state: 'F', label: 'State F (-12V)', mv: -12000 },
  { state: 'invalid_3v', label: 'Non-Std (+3V)', mv: 3000 },
];

export type PpCableState = 'open' | '13A' | '20A' | '32A' | '63A' | 'invalid';

export interface PpCableStateSpec {
  readonly state: PpCableState;
  readonly label: string;
  readonly resistanceOhm: number | null;
  readonly maxAmps: number;
  readonly mv: number;
}

export const PP_CABLE_STATES: readonly PpCableStateSpec[] = [
  { state: 'open', label: 'Open (3.3V)', resistanceOhm: null, maxAmps: 0, mv: 3300 },
  { state: '13A', label: '13A (1.98V)', resistanceOhm: 1500, maxAmps: 13, mv: 1980 },
  { state: '20A', label: '20A (1.32V)', resistanceOhm: 680, maxAmps: 20, mv: 1320 },
  { state: '32A', label: '32A (0.73V)', resistanceOhm: 220, maxAmps: 32, mv: 726 },
  { state: '63A', label: '63A (0.40V)', resistanceOhm: 100, maxAmps: 63, mv: 396 },
  { state: 'invalid', label: 'Invalid (1.05V)', resistanceOhm: 470, maxAmps: 0, mv: 1050 },
];

const CP_STATE_BY_MV = new Map<number, EvCpState>(CP_EV_STATES.map((s) => [s.mv, s.state]));
const CP_MV_BY_STATE = new Map<EvCpState, number>(CP_EV_STATES.map((s) => [s.state, s.mv]));
const PP_STATE_BY_MV = new Map<number, PpCableState>(PP_CABLE_STATES.map((s) => [s.mv, s.state]));
const PP_MV_BY_STATE = new Map<PpCableState, number>(PP_CABLE_STATES.map((s) => [s.state, s.mv]));

/**
 * Returns the deterministic CP divider voltage (mV) for a given EV state.
 */
export function getEvCpVoltageMv(state: EvCpState): number {
  return CP_MV_BY_STATE.get(state) ?? 12000;
}

/**
 * Decodes an exact CP divider voltage (mV) to its corresponding EV state, if known.
 */
export function decodeEvCpStateFromMv(mv: number): EvCpState | null {
  return CP_STATE_BY_MV.get(Math.round(mv)) ?? null;
}

/**
 * Returns the deterministic Type 2 PP divider voltage (mV) for a given cable state.
 */
export function getPpCableVoltageMv(state: PpCableState): number {
  return PP_MV_BY_STATE.get(state) ?? 3300;
}

/**
 * Decodes an exact PP divider voltage (mV) to its corresponding Type 2 cable state, if known.
 */
export function decodePpCableStateFromMv(mv: number): PpCableState | null {
  return PP_STATE_BY_MV.get(Math.round(mv)) ?? null;
}

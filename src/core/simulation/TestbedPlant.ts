import {
  CONTACTOR_DELAY_CYCLES,
  CP_LOW_VOLTAGE_MV,
  CP_SETTLING_CYCLES,
  INLET_LOCK_DELAY_CYCLES,
  PIN_CONTACTOR_AUX,
  PIN_CONTACTOR_COIL,
  PIN_FAULT_LED,
  PIN_INLET_LOCK_CMD,
  PIN_INLET_LOCK_FB,
  PIN_S2_SWITCH,
  PIN_STATUS_LED,
} from './MemoryMap';
import {
  getEvCpVoltageMv,
  getPpCableVoltageMv,
  type EvCpState,
  type PpCableState,
} from './EvseTestbedModel';
import {
  normalizePwmPeriodCycles,
  type CanFdFrame,
  type PeripheralBus,
  type Plc0Frame,
  type Tim0PwmState,
} from './Peripherals';
import {
  SeccSdpModel,
  SECC_PRIMARY_IPV6_WORDS,
  SECC_PRIMARY_TCP_PORT,
  type SeccSdpFaultConfig,
  type SeccSdpState,
} from './SeccSdpModel';
import {
  SeccSlacModel,
  type SeccSlacFaultConfig,
  type SeccSlacState,
} from './SeccSlacModel';
import {
  SeccV2gModel,
  type SeccV2gFaultConfig,
  type SeccV2gState,
} from './SeccV2gModel';
import {
  resolveStageTestbedPreset,
  type StageProgressMap,
  type TestbedStimulusPatch,
} from './TestbedStimulus';
import {
  VEHICLE_CAN_ID_EVCC_BMS_CMD,
  VehicleCanBusModel,
  type BmsStatusSignals,
  type ObcStatusSignals,
  type VcuStatusSignals,
  type VehicleCanBusState,
  type VehicleCanE2eFaultConfig,
} from './VehicleCanBusModel';

export interface TestbedPins {
  contactorCoilOn: boolean;
  contactorClosed: boolean;
  s2SwitchOn: boolean;
  inletLockCmdOn: boolean;
  inletLocked: boolean;
  inletLockStalled: boolean;
  statusLedOn: boolean;
  faultLedOn: boolean;
  auxInputOn: boolean;
  relayWelded: boolean;
}

export interface TestbedPlantState {
  cpVoltageMv: number;
  evCpVoltageMv: number;
  ppVoltageMv: number;
  currentMa: number;
  tempC: number;
  diodeShort: boolean;
  cpGlitchActive: boolean;
  rcdTripped: boolean;
  evccInletMode: boolean;
  evseCpPwmDutyPermille: number | null;
  pins: TestbedPins;
  vehicleCanState: VehicleCanBusState | undefined;
  seccSlacState: SeccSlacState | undefined;
  seccSdpState: SeccSdpState | undefined;
  seccV2gState: SeccV2gState | undefined;
}

export interface TestbedPlantObservers {
  onGpioWrite?: () => void;
  onContactorStateChange?: () => void;
  onCpVoltageChange?: (cycle: number, cpMv: number, ppMv: number) => void;
  onAnalogPresetChange?: () => void;
  onCanFrame?: (direction: 'RX' | 'TX', frame: CanFdFrame, cycle: number) => void;
  onPlcFrame?: (direction: 'RX' | 'TX', frame: Plc0Frame, cycle: number) => void;
  onPlcTcpPayload?: (direction: 'RX' | 'TX', payload: Uint8Array, cycle: number) => void;
}

interface DelayedActuatorState {
  closed: boolean;
  transitionActive: boolean;
  target: boolean;
  doneCycle: number;
}

function createDelayedActuatorState(): DelayedActuatorState {
  return { closed: false, transitionActive: false, target: false, doneCycle: 0 };
}

function resetDelayedActuator(state: DelayedActuatorState): void {
  state.closed = false;
  state.transitionActive = false;
  state.target = false;
  state.doneCycle = 0;
}

function scheduleDelayedActuator(
  state: DelayedActuatorState,
  cmdOn: boolean,
  currentCycle: number,
  delayCycles: number,
  forceRetryWhenOn = false,
): void {
  if (state.transitionActive) {
    if (cmdOn === state.closed && !(cmdOn && forceRetryWhenOn)) {
      state.transitionActive = false;
    } else if (cmdOn !== state.target) {
      state.target = cmdOn;
      state.doneCycle = Math.max(0, currentCycle) + delayCycles;
    }
    return;
  }
  if (cmdOn !== state.closed || (cmdOn && forceRetryWhenOn)) {
    state.target = cmdOn;
    state.transitionActive = true;
    state.doneCycle = Math.max(0, currentCycle) + delayCycles;
  }
}
const SLAC_UNPLUG_CP_THRESHOLD_MV = 10_500;
const SLAC_REQUIRED_PWM_DUTY_PERMILLE = 50;
const CP_SETTLING_NOTIFY_STEP_CYCLES = 5;
const EV_CP_STATE_B_MV = getEvCpVoltageMv('B');
const EV_CP_STATE_C_MV = getEvCpVoltageMv('C');

function computeCpSettlingVoltageMv(fromMv: number, toMv: number, elapsedCycles: number): number {
  if (elapsedCycles <= 0) {
    return fromMv;
  }
  if (elapsedCycles >= CP_SETTLING_CYCLES) {
    return toMv;
  }
  const delta = toMv - fromMv;
  if (elapsedCycles < 20) {
    return Math.round(fromMv + (delta * elapsedCycles) / 20);
  }
  // Deterministic damped ringing during 2..5 us (cycles 20..49)
  let ringRatio = 0;
  if (elapsedCycles < 30) {
    const phase = 1 - Math.abs(elapsedCycles - 25) / 5;
    ringRatio = 0.16 * phase;
  } else if (elapsedCycles < 40) {
    const phase = 1 - Math.abs(elapsedCycles - 35) / 5;
    ringRatio = -0.1 * phase;
  } else {
    const phase = 1 - Math.abs(elapsedCycles - 45) / 5;
    ringRatio = 0.05 * phase;
  }
  return Math.round(toMv + delta * ringRatio);
}

/**
 * Deep off-chip Testbed Plant coupled to a pure on-chip PeripheralBus.
 * Single owner of quasi-physical electrical/mechanical dynamics (CP/PP settling,
 * diode short, glitch, contactor delay/welding, EVCC S2 switch, inlet lock delay/stall),
 * protocol peers (CAN-FD, SLAC, SDP, V2G), cross-safety interlocks, and unified due-cycle scheduling.
 */
export class TestbedPlant {
  private readonly peripherals: PeripheralBus;
  private observers: TestbedPlantObservers = {};
  private stimulusBatchDepth = 0;
  private pendingAnalogPresetChange = false;
  private pendingContactorStateChange = false;

  private lastNotifiedCpMv: number;
  private diodeShort = false;
  private glitchStartCycle = -1;
  private glitchEndCycle = -1;
  private glitchMv = 0;

  private readonly contactor = createDelayedActuatorState();
  private relayWelded = false;

  private evccInletMode = false;
  private evseCpPwmDutyPermille: number | null = null;
  private evseCpPwmPeriodCycles = 10_000;

  private readonly inletLock = createDelayedActuatorState();
  private inletLockStall = false;

  private lastEdgeCycle = -CP_SETTLING_CYCLES;
  private lastEdgeFromHigh = true;
  private hasEdgeTransition = false;

  private readonly vehicleCanBus = new VehicleCanBusModel();
  private vehicleCanBusEnabled = false;
  private readonly seccSlac = new SeccSlacModel();
  private seccSlacEnabled = false;
  private readonly seccSdp = new SeccSdpModel();
  private seccSdpEnabled = false;
  private readonly seccV2g = new SeccV2gModel();
  private seccV2gEnabled = false;
  private lastS2SwitchOn = false;
  private lastInletLockCmdOn = false;

  constructor(peripherals: PeripheralBus) {
    this.peripherals = peripherals;
    this.lastNotifiedCpMv = this.peripherals.getBaseCpVoltageMv();

    this.peripherals.setCpVoltageProvider(() => this.getCpVoltageMv());
    this.peripherals.setTim0PostEdgeNotify(CP_SETTLING_CYCLES, CP_SETTLING_NOTIFY_STEP_CYCLES);
    this.peripherals.setOnTim0OutputEvent((event) => {
      if (event.kind === 'edge') {
        this.lastEdgeCycle = event.cycle;
        this.lastEdgeFromHigh = event.fromHigh;
        this.hasEdgeTransition = true;
      }
      this.notifyIfCpChanged(event.cycle);
    });
    this.peripherals.setOnCycleAdvance((cycle) => this.syncCycle(cycle));
    this.peripherals.setOnGpioWrite(() => this.handleGpioWrite());
    this.peripherals.setOnCanTxFrame((frame, cycle) => this.handleCanTxFrame(frame, cycle));
    this.peripherals.setOnCanRxFrame((frame, cycle) => {
      this.observers.onCanFrame?.('RX', frame, cycle);
    });
    this.peripherals.setOnPlcTxFrame((frame, cycle) => this.handlePlcTxFrame(frame, cycle));
    this.peripherals.setOnPlcRxFrame((frame, cycle) => {
      this.observers.onPlcFrame?.('RX', frame, cycle);
    });
    this.peripherals.setOnPlcTcpConnect((ip, port, cycle) => this.handlePlcTcpConnect(ip, port, cycle));
    this.peripherals.setOnPlcTcpTxPayload((payload, cycle) => this.handlePlcTcpTxPayload(payload, cycle));
    this.peripherals.setOnPlcTcpClose((cycle) => this.handlePlcTcpClose(cycle));
  }

  private handleGpioWrite(): void {
    this.scheduleContactorFromCoil(this.getCurrentCycle());
    const s2On = this.peripherals.isOutputPinHigh(PIN_S2_SWITCH);
    const lockCmdOn = this.peripherals.isOutputPinHigh(PIN_INLET_LOCK_CMD);
    if (this.seccV2gEnabled) {
      if (this.lastS2SwitchOn && !s2On) {
        this.seccV2g.evaluatePowerTeardown();
      }
      if (this.lastInletLockCmdOn && !lockCmdOn) {
        this.seccV2g.evaluateInletUnlock();
      }
    }
    this.lastS2SwitchOn = s2On;
    this.lastInletLockCmdOn = lockCmdOn;
    this.observers.onGpioWrite?.();
  }

  private handleCanTxFrame(frame: CanFdFrame, cycle: number): void {
    this.observers.onCanFrame?.('TX', frame, cycle);
    if (!this.vehicleCanBusEnabled) {
      return;
    }
    const wasRelayOpen = this.vehicleCanBus.getState().bms.dcRelayState === 0;
    this.vehicleCanBus.handleEvccTxFrame(frame);
    if (this.seccV2gEnabled && (frame.id & 0x7ff) === VEHICLE_CAN_ID_EVCC_BMS_CMD) {
      const canState = this.vehicleCanBus.getState();
      if (wasRelayOpen && canState.evccBmsCmd?.dcRelayReq) {
        this.seccV2g.evaluateDcRelayClose(canState.bms.packVoltage01V / 10);
      }
      if (!wasRelayOpen && canState.evccBmsCmd && !canState.evccBmsCmd.dcRelayReq) {
        this.seccV2g.evaluatePowerTeardown();
      }
    }
  }

  private handlePlcTxFrame(frame: Plc0Frame, cycle: number): void {
    this.observers.onPlcFrame?.('TX', frame, cycle);
    if (this.seccSlacEnabled) {
      const out = this.seccSlac.handleEvccTxFrame(frame, cycle);
      for (const rx of out.rxFrames) {
        this.peripherals.injectPlcRxFrame(rx);
      }
      this.peripherals.setPlcLinkUp(out.linkUp);
    }
    if (this.seccSdpEnabled) {
      const sdpOut = this.seccSdp.handleEvccTxFrame(frame);
      for (const rx of sdpOut) {
        this.peripherals.injectPlcRxFrame(rx);
      }
    }
  }

  private handlePlcTcpConnect(ip: readonly number[], port: number, cycle: number): boolean {
    if (this.seccV2gEnabled) {
      const ipMatches = SECC_PRIMARY_IPV6_WORDS.every((word, idx) => (ip[idx] ?? 0) === (word >>> 0));
      if (!ipMatches || port !== SECC_PRIMARY_TCP_PORT) {
        return false;
      }
      this.seccV2g.onTcpConnect(cycle);
    }
    return true;
  }

  private handlePlcTcpTxPayload(payload: Uint8Array, cycle: number): void {
    this.observers.onPlcTcpPayload?.('TX', payload, cycle);
    if (this.seccV2gEnabled) {
      const resPayloads = this.seccV2g.handleEvccTcpPayload(payload, cycle);
      for (const rx of resPayloads) {
        this.deliverV2gTcpRx(rx, cycle);
      }
    }
  }

  private handlePlcTcpClose(cycle: number): void {
    if (this.seccV2gEnabled) {
      this.seccV2g.onTcpClose(cycle);
    }
  }

  private deliverV2gTcpRx(payload: Uint8Array, cycle: number): void {
    if (this.peripherals.injectPlcTcpRxPayload(payload)) {
      this.observers.onPlcTcpPayload?.('RX', payload, cycle);
    }
  }

  private getCurrentCycle(): number {
    return this.peripherals.getCycleCount();
  }

  private notifyIfCpChanged(cycle: number): void {
    const nextCp = this.getCpVoltageMv(cycle);
    if (nextCp !== this.lastNotifiedCpMv) {
      this.lastNotifiedCpMv = nextCp;
      this.observers.onCpVoltageChange?.(cycle, nextCp, this.peripherals.getPpVoltageMv());
    }
  }

  private resetSeccV2gState(): void {
    this.seccV2g.reset();
    this.lastS2SwitchOn = false;
    this.lastInletLockCmdOn = false;
  }

  setObservers(observers: TestbedPlantObservers): void {
    this.observers = observers;
  }

  reset(): void {
    this.glitchStartCycle = -1;
    this.glitchEndCycle = -1;
    resetDelayedActuator(this.contactor);
    this.relayWelded = false;
    resetDelayedActuator(this.inletLock);
    this.inletLockStall = false;
    this.peripherals.setExternalPin(PIN_CONTACTOR_AUX, false);
    this.peripherals.setExternalPin(PIN_INLET_LOCK_FB, false);
    this.lastEdgeCycle = -CP_SETTLING_CYCLES;
    this.lastEdgeFromHigh = true;
    this.hasEdgeTransition = false;
    this.vehicleCanBus.reset();
    this.seccSlac.reset();
    this.seccSdp.reset();
    this.resetSeccV2gState();
    if (this.seccSlacEnabled) {
      this.peripherals.setPlcLinkUp(false);
    }
    this.lastNotifiedCpMv = this.getCpVoltageMv(this.getCurrentCycle());
  }

  onWatchdogReset(currentCycle: number): void {
    this.lastEdgeCycle = -CP_SETTLING_CYCLES;
    this.lastEdgeFromHigh = true;
    this.hasEdgeTransition = false;
    this.scheduleContactorFromCoil(currentCycle);
    this.lastNotifiedCpMv = this.getCpVoltageMv(currentCycle);
  }

  syncCycle(cycles: number): void {
    if (this.contactor.transitionActive && cycles >= this.contactor.doneCycle) {
      this.contactor.transitionActive = false;
      this.contactor.closed = this.contactor.target;
      this.applyEffectiveAux();
      this.observers.onContactorStateChange?.();
    }
    if (this.inletLock.transitionActive && cycles >= this.inletLock.doneCycle) {
      this.inletLock.transitionActive = false;
      this.inletLock.closed = this.inletLockStall ? false : this.inletLock.target;
      this.applyEffectiveAux();
      this.observers.onContactorStateChange?.();
    }
    this.notifyIfCpChanged(cycles);
  }

  /**
   * Advances off-chip protocol peers at the given lockstep cycle.
   * SECC V2G ticks before CAN-FD so same-cycle BMS frames carry fresh HV bus current.
   */
  advancePeers(cycle: number): void {
    if (this.seccV2gEnabled) {
      this.seccV2g.tick(cycle);
      const seccState = this.seccV2g.getState();
      if (
        this.vehicleCanBusEnabled &&
        (seccState.phase === 'CURRENT_DEMAND' ||
          seccState.phase === 'POWER_DELIVERY_STOPPED' ||
          seccState.phase === 'WELDING_DETECTION')
      ) {
        this.vehicleCanBus.setBmsStatus({
          packCurrent01A: Math.round(seccState.dcBusCurrentA * 10),
        });
      }
      const due = this.seccV2g.popReadyResponses(cycle);
      for (const rx of due) {
        this.deliverV2gTcpRx(rx, cycle);
      }
    }
    if (this.vehicleCanBusEnabled) {
      const dueFrames = this.vehicleCanBus.collectDueTxFrames(cycle);
      for (const frame of dueFrames) {
        this.peripherals.injectCanRxFrame(frame);
      }
    }
  }

  /**
   * Confirms a pending SLAC CM_SLAC_MATCH.CNF once firmware writes matching NID/NMK to PLC0.
   */
  confirmPendingSlacMatch(): boolean {
    if (!this.seccSlacEnabled || this.seccSlac.getState().phase !== 'MATCH_CNF_SENT') {
      return false;
    }
    const plc0 = this.peripherals.getPlc0Registers();
    if (
      this.seccSlac.confirmMatchCnfApplied(
        [plc0.nid0, plc0.nid1],
        [plc0.nmk0, plc0.nmk1, plc0.nmk2, plc0.nmk3],
      )
    ) {
      this.peripherals.setPlcLinkUp(true);
      return true;
    }
    return false;
  }

  /**
   * Computes the earliest upcoming lockstep cycle where any peer or scheduled plant event is due.
   */
  getNextDueCycle(currentCycle: number): number {
    const canDue = this.vehicleCanBusEnabled
      ? this.vehicleCanBus.getNextDueCycle()
      : Number.MAX_SAFE_INTEGER;
    const v2gDue = this.seccV2gEnabled
      ? this.seccV2g.getNextWakeCycle(currentCycle)
      : Number.MAX_SAFE_INTEGER;
    const contactorDue =
      this.contactor.transitionActive && this.contactor.doneCycle > currentCycle
        ? this.contactor.doneCycle
        : Number.MAX_SAFE_INTEGER;
    const inletDue =
      this.inletLock.transitionActive && this.inletLock.doneCycle > currentCycle
        ? this.inletLock.doneCycle
        : Number.MAX_SAFE_INTEGER;
    const glitchScheduled = this.glitchEndCycle > this.glitchStartCycle;
    const glitchDue = !glitchScheduled
      ? Number.MAX_SAFE_INTEGER
      : this.glitchStartCycle > currentCycle
        ? this.glitchStartCycle
        : this.glitchEndCycle > currentCycle
          ? this.glitchEndCycle
          : Number.MAX_SAFE_INTEGER;
    return Math.min(canDue, v2gDue, contactorDue, inletDue, glitchDue);
  }

  private notifyAnalogPresetChange(): void {
    if (this.stimulusBatchDepth > 0) {
      this.pendingAnalogPresetChange = true;
      return;
    }
    this.observers.onAnalogPresetChange?.();
  }

  private notifyContactorStateChange(): void {
    if (this.stimulusBatchDepth > 0) {
      this.pendingContactorStateChange = true;
      return;
    }
    this.observers.onContactorStateChange?.();
  }

  /**
   * Applies a unified physical/fault/protocol Testbed stimulus patch in
   * deterministic dependency order (mode/enable flags before dependent values and faults).
   * Observer snapshot notifications are batched and emitted once after all fields apply
   * so the SnapshotRingBuffer never records a torn intermediate state.
   */
  applyStimulus(patch: TestbedStimulusPatch): void {
    this.stimulusBatchDepth++;
    try {
      // 1. Mode & protocol enable flags first so subsequent updates see target modes
      //    and model resets do not wipe faults/patches in the same patch.
      if (patch.evccInletMode !== undefined) {
        this.setEvccInletMode(patch.evccInletMode);
      }
      if (patch.vehicleCanBusEnabled !== undefined) {
        this.setVehicleCanBusEnabled(patch.vehicleCanBusEnabled);
      }
      if (patch.seccSlacEnabled !== undefined) {
        this.setSeccSlacEnabled(patch.seccSlacEnabled);
      }
      if (patch.seccSdpEnabled !== undefined) {
        this.setSeccSdpEnabled(patch.seccSdpEnabled);
      }
      if (patch.seccV2gEnabled !== undefined) {
        this.setSeccV2gEnabled(patch.seccV2gEnabled);
      }

      // 2. Physical electrical/mechanical stimuli and fault toggles.
      if (patch.evState !== undefined) {
        this.setEvState(patch.evState);
      } else if (patch.cpMv !== undefined) {
        this.setCpVoltageMv(patch.cpMv);
      }
      if (patch.ppState !== undefined) {
        this.setPpCableState(patch.ppState);
      } else if (patch.ppMv !== undefined) {
        this.setPpVoltageMv(patch.ppMv);
      }
      if (patch.auxOn !== undefined) {
        this.setAuxInput(patch.auxOn);
      }
      if (patch.diodeShort !== undefined) {
        this.setDiodeShort(patch.diodeShort);
      }
      if (patch.rcdTrip !== undefined) {
        this.setRcdTrip(patch.rcdTrip);
      }
      if (patch.relayWelded !== undefined) {
        this.setRelayWelded(patch.relayWelded);
      }
      if (patch.evseCpDutyPermille !== undefined) {
        this.setEvseCpPwmDutyPermille(patch.evseCpDutyPermille);
      }
      if (patch.inletLockStall !== undefined) {
        this.setInletLockStall(patch.inletLockStall);
      }
      if (patch.currentMa !== undefined) {
        this.setCurrentMa(patch.currentMa);
      }
      if (patch.tempC !== undefined) {
        this.setTempC(patch.tempC);
      }
      if (patch.glitch !== undefined) {
        this.injectCpGlitch(patch.glitch.mv, patch.glitch.durationCycles);
      }
      if (patch.canBusOff !== undefined) {
        this.setCanBusOff(patch.canBusOff);
      }

      // 3. Protocol peer status patches & fault configurations.
      if (patch.bmsStatusPatch !== undefined) {
        this.setVehicleBmsStatus(patch.bmsStatusPatch);
      }
      if (patch.vcuStatusPatch !== undefined) {
        this.setVehicleVcuStatus(patch.vcuStatusPatch);
      }
      if (patch.vehicleCanE2eFaults !== undefined) {
        this.setVehicleCanE2eFaults(patch.vehicleCanE2eFaults);
      }
      if (patch.seccSlacFaults !== undefined) {
        this.setSeccSlacFaults(patch.seccSlacFaults);
      }
      if (patch.seccSdpFaults !== undefined) {
        this.setSeccSdpFaults(patch.seccSdpFaults);
      }
      if (patch.seccV2gFaults !== undefined) {
        this.setSeccV2gFaults(patch.seccV2gFaults);
      }
    } finally {
      this.stimulusBatchDepth--;
      if (this.stimulusBatchDepth === 0) {
        const emitAnalog = this.pendingAnalogPresetChange;
        const emitContactor = this.pendingContactorStateChange;
        this.pendingAnalogPresetChange = false;
        this.pendingContactorStateChange = false;
        if (emitAnalog) {
          this.observers.onAnalogPresetChange?.();
        } else if (emitContactor) {
          this.observers.onContactorStateChange?.();
        }
      }
    }
  }

  /**
   * Resolves and applies the curriculum stage's initial Testbed preset.
   */
  applyStagePreset(stageId: string, stageProgress?: StageProgressMap): void {
    this.applyStimulus(resolveStageTestbedPreset(stageId, stageProgress));
  }

  private scheduleContactorFromCoil(currentCycle: number): void {
    if (this.evccInletMode) {
      scheduleDelayedActuator(
        this.inletLock,
        this.peripherals.isOutputPinHigh(PIN_INLET_LOCK_CMD),
        currentCycle,
        INLET_LOCK_DELAY_CYCLES,
        this.inletLockStall,
      );
      return;
    }
    scheduleDelayedActuator(
      this.contactor,
      this.peripherals.isOutputPinHigh(PIN_CONTACTOR_COIL),
      currentCycle,
      CONTACTOR_DELAY_CYCLES,
    );
  }

  private applyEffectiveAux(): void {
    if (this.evccInletMode) {
      const fbOn = this.inletLockStall ? false : this.inletLock.closed;
      this.peripherals.setExternalPin(PIN_INLET_LOCK_FB, fbOn);
      return;
    }
    const auxOn = this.relayWelded ? true : this.contactor.closed;
    this.peripherals.setExternalPin(PIN_CONTACTOR_AUX, auxOn);
  }

  setEvccInletMode(enabled: boolean): void {
    this.evccInletMode = enabled;
    if (enabled) {
      this.applyEffectiveAux();
      this.notifyIfCpChanged(this.getCurrentCycle());
    }
    this.notifyAnalogPresetChange();
  }

  isEvccInletMode(): boolean {
    return this.evccInletMode;
  }

  setEvseCpPwmDutyPermille(dutyPermille: number | null, periodCycles = 10_000): void {
    this.evseCpPwmDutyPermille = dutyPermille;
    this.evseCpPwmPeriodCycles = normalizePwmPeriodCycles(periodCycles);
    this.peripherals.setExternalCpPwmDutyPermille(dutyPermille, this.evseCpPwmPeriodCycles);
    if (this.seccSlacEnabled && dutyPermille !== SLAC_REQUIRED_PWM_DUTY_PERMILLE) {
      this.seccSlac.handleUnplug();
      this.peripherals.setPlcLinkUp(false);
    }
    this.notifyIfCpChanged(this.getCurrentCycle());
    this.notifyAnalogPresetChange();
  }

  getEvseCpPwmDutyPermille(): number | null {
    return this.evseCpPwmDutyPermille;
  }

  setInletLockStall(stalled: boolean): void {
    this.inletLockStall = stalled;
    if (stalled) {
      this.inletLock.closed = false;
    }
    if (this.evccInletMode) {
      this.applyEffectiveAux();
    }
    this.notifyContactorStateChange();
  }

  isInletLockStalled(): boolean {
    return this.inletLockStall;
  }

  isInletLocked(): boolean {
    return this.inletLock.closed;
  }

  setAuxInput(on: boolean): void {
    this.peripherals.setExternalPin(PIN_CONTACTOR_AUX, this.relayWelded ? true : on);
    this.notifyContactorStateChange();
  }

  setRelayWelded(welded: boolean): void {
    this.relayWelded = welded;
    this.applyEffectiveAux();
    this.notifyContactorStateChange();
  }

  isRelayWelded(): boolean {
    return this.relayWelded;
  }

  isContactorClosed(): boolean {
    return this.contactor.closed;
  }

  setCpVoltageMv(mv: number): void {
    this.peripherals.setCpVoltageMv(mv);
    if (this.seccSlacEnabled && mv >= SLAC_UNPLUG_CP_THRESHOLD_MV) {
      this.seccSlac.handleUnplug();
      this.peripherals.setPlcLinkUp(false);
    }
    this.lastNotifiedCpMv = this.getCpVoltageMv();
    this.notifyAnalogPresetChange();
  }

  setPpVoltageMv(mv: number): void {
    this.peripherals.setPpVoltageMv(mv);
    this.notifyAnalogPresetChange();
  }

  setEvState(state: EvCpState): void {
    this.setCpVoltageMv(getEvCpVoltageMv(state));
  }

  setPpCableState(state: PpCableState): void {
    this.setPpVoltageMv(getPpCableVoltageMv(state));
  }

  setCurrentMa(ma: number): void {
    this.peripherals.setCurrentMa(ma);
  }

  getCurrentMa(): number {
    return this.peripherals.getCurrentMa();
  }

  setTempC(tempC: number): void {
    this.peripherals.setTempC(tempC);
  }

  getTempC(): number {
    return this.peripherals.getTempC();
  }

  setRcdTrip(tripped: boolean): void {
    this.peripherals.setRcdTrip(tripped);
    this.notifyAnalogPresetChange();
  }

  isRcdTripped(): boolean {
    return this.peripherals.isRcdTripped();
  }

  setDiodeShort(shorted: boolean): void {
    this.diodeShort = shorted;
    this.notifyIfCpChanged(this.getCurrentCycle());
    this.notifyAnalogPresetChange();
  }

  isDiodeShort(): boolean {
    return this.diodeShort;
  }

  injectCpGlitch(glitchMv: number, durationCycles: number, startCycle?: number): void {
    const current = this.getCurrentCycle();
    const start = startCycle ?? current;
    const duration = Math.max(1, Math.round(durationCycles));
    this.glitchStartCycle = start;
    this.glitchEndCycle = start + duration;
    this.glitchMv = Math.round(glitchMv);
    this.notifyIfCpChanged(current);
    this.notifyAnalogPresetChange();
  }

  private isCpGlitchActiveAt(cycle: number): boolean {
    if (this.glitchEndCycle <= this.glitchStartCycle) {
      return false;
    }
    return cycle >= this.glitchStartCycle && cycle < this.glitchEndCycle;
  }

  isCpGlitchActive(): boolean {
    return this.isCpGlitchActiveAt(this.getCurrentCycle());
  }

  injectCanRxFrame(frame: CanFdFrame): boolean {
    return this.peripherals.injectCanRxFrame(frame);
  }

  setCanBusOff(busOff: boolean, errCnt?: number): void {
    this.peripherals.setCanBusOff(busOff, errCnt);
  }

  injectPlcRxFrame(frame: Plc0Frame): boolean {
    return this.peripherals.injectPlcRxFrame(frame);
  }

  setPlcLinkUp(up: boolean): void {
    this.peripherals.setPlcLinkUp(up);
  }

  setVehicleCanBusEnabled(enabled: boolean): void {
    this.vehicleCanBusEnabled = enabled;
    if (enabled) {
      this.vehicleCanBus.reset();
    }
  }

  isVehicleCanBusEnabled(): boolean {
    return this.vehicleCanBusEnabled;
  }

  setVehicleVcuStatus(patch: Partial<VcuStatusSignals>): void {
    this.vehicleCanBus.setVcuStatus(patch);
  }

  setVehicleBmsStatus(patch: Partial<BmsStatusSignals>): void {
    this.vehicleCanBus.setBmsStatus(patch);
  }

  setVehicleObcStatus(patch: Partial<ObcStatusSignals>): void {
    this.vehicleCanBus.setObcStatus(patch);
  }

  setVehicleCanE2eFaults(patch: Partial<VehicleCanE2eFaultConfig>): void {
    this.vehicleCanBus.patchE2eFaults(patch);
  }

  getVehicleCanState(): VehicleCanBusState {
    return this.vehicleCanBus.getState();
  }

  setSeccSlacEnabled(enabled: boolean): void {
    this.seccSlacEnabled = enabled;
    this.seccSlac.reset();
    this.seccSdp.reset();
    this.resetSeccV2gState();
    this.peripherals.setPlcLinkUp(!enabled);
  }

  isSeccSlacEnabled(): boolean {
    return this.seccSlacEnabled;
  }

  setSeccSlacFaults(patch: Partial<SeccSlacFaultConfig>): void {
    this.seccSlac.patchFaults(patch);
  }

  getSeccSlacState(): SeccSlacState {
    return this.seccSlac.getState();
  }

  setSeccSdpEnabled(enabled: boolean): void {
    this.seccSdpEnabled = enabled;
    this.seccSdp.reset();
    this.resetSeccV2gState();
  }

  setSeccSdpFaults(patch: Partial<SeccSdpFaultConfig>): void {
    this.seccSdp.patchFaults(patch);
  }

  getSeccSdpState(): SeccSdpState {
    return this.seccSdp.getState();
  }

  setSeccV2gEnabled(enabled: boolean): void {
    this.seccV2gEnabled = enabled;
    this.resetSeccV2gState();
  }

  isSeccV2gEnabled(): boolean {
    return this.seccV2gEnabled;
  }

  setSeccV2gFaults(patch: Partial<SeccV2gFaultConfig>): void {
    this.seccV2g.patchFaults(patch);
  }

  getSeccV2gState(): SeccV2gState {
    return this.seccV2g.getState();
  }

  private computeTim0EffectiveCpVoltageMv(pwm: Tim0PwmState, cycle: number): number {
    const baseCpMv = this.peripherals.getBaseCpVoltageMv();
    if (!pwm.pwmEnabled) {
      return pwm.dcLow ? CP_LOW_VOLTAGE_MV : baseCpMv;
    }
    if (baseCpMv === 0) {
      return 0;
    }
    if (baseCpMv < 0) {
      return CP_LOW_VOLTAGE_MV;
    }
    const highMv = baseCpMv;
    const lowMv = this.diodeShort ? highMv : CP_LOW_VOLTAGE_MV;
    const targetMv = pwm.pwmHigh ? highMv : lowMv;
    if (this.hasEdgeTransition) {
      const elapsed = cycle - this.lastEdgeCycle;
      if (elapsed >= 0 && elapsed < CP_SETTLING_CYCLES) {
        const fromMv = this.lastEdgeFromHigh ? highMv : lowMv;
        return computeCpSettlingVoltageMv(fromMv, targetMv, elapsed);
      }
    }
    return targetMv;
  }

  getCpVoltageMv(cycleOverride?: number): number {
    const cycle = cycleOverride ?? this.getCurrentCycle();
    if (this.isCpGlitchActiveAt(cycle)) {
      return this.glitchMv;
    }
    const pwm = this.peripherals.getTim0PwmState();
    if (this.evccInletMode && !pwm.pwmEnabled) {
      let highMv = this.peripherals.getBaseCpVoltageMv();
      if (highMv === EV_CP_STATE_B_MV && this.peripherals.isOutputPinHigh(PIN_S2_SWITCH)) {
        highMv = EV_CP_STATE_C_MV;
      }
      if (highMv <= 0) {
        return highMv;
      }
      const duty = this.evseCpPwmDutyPermille;
      if (duty === null || duty >= 1000) {
        return highMv;
      }
      if (duty <= 0) {
        return CP_LOW_VOLTAGE_MV;
      }
      const pos = cycle % this.evseCpPwmPeriodCycles;
      const highCycles = Math.round((this.evseCpPwmPeriodCycles * duty) / 1000);
      const lowMv = this.diodeShort ? highMv : CP_LOW_VOLTAGE_MV;
      return pos < highCycles ? highMv : lowMv;
    }
    return this.computeTim0EffectiveCpVoltageMv(pwm, cycle);
  }

  getBaseCpVoltageMv(): number {
    return this.peripherals.getBaseCpVoltageMv();
  }

  getPpVoltageMv(): number {
    return this.peripherals.getPpVoltageMv();
  }

  getTestbedPins(): TestbedPins {
    return {
      contactorCoilOn: this.peripherals.isOutputPinHigh(PIN_CONTACTOR_COIL),
      contactorClosed: this.contactor.closed,
      s2SwitchOn: this.peripherals.isOutputPinHigh(PIN_S2_SWITCH),
      inletLockCmdOn: this.peripherals.isOutputPinHigh(PIN_INLET_LOCK_CMD),
      inletLocked: this.inletLock.closed,
      inletLockStalled: this.inletLockStall,
      statusLedOn: this.peripherals.isOutputPinHigh(PIN_STATUS_LED),
      faultLedOn: this.peripherals.isOutputPinHigh(PIN_FAULT_LED),
      auxInputOn: this.peripherals.isExternalPinHigh(PIN_CONTACTOR_AUX),
      relayWelded: this.relayWelded,
    };
  }

  /**
   * Pure read of the complete off-chip Testbed Plant snapshot without mutating
   * any peer queue, BMS current, or mechanical state.
   */
  getState(): TestbedPlantState {
    return {
      cpVoltageMv: this.getCpVoltageMv(),
      evCpVoltageMv: this.getBaseCpVoltageMv(),
      ppVoltageMv: this.getPpVoltageMv(),
      currentMa: this.getCurrentMa(),
      tempC: this.getTempC(),
      diodeShort: this.diodeShort,
      cpGlitchActive: this.isCpGlitchActive(),
      rcdTripped: this.isRcdTripped(),
      evccInletMode: this.evccInletMode,
      evseCpPwmDutyPermille: this.evseCpPwmDutyPermille,
      pins: this.getTestbedPins(),
      vehicleCanState: this.vehicleCanBusEnabled ? this.vehicleCanBus.getState() : undefined,
      seccSlacState: this.seccSlacEnabled ? this.seccSlac.getState() : undefined,
      seccSdpState: this.seccSdpEnabled ? this.seccSdp.getState() : undefined,
      seccV2gState: this.seccV2gEnabled ? this.seccV2g.getState() : undefined,
    };
  }
}

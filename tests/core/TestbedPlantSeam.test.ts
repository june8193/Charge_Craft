import { describe, expect, it } from 'vitest';
import {
  ADC0_BASE,
  ADC0_CH_CP,
  ADC0_CH_PP,
  ADC0_CONVERSION_CYCLES,
  ADC0_CR_OFFSET,
  ADC0_CR_START,
  ADC0_DR_OFFSET,
  CAN0_BASE,
  CAN0_CR_EN,
  CAN0_CR_OFFSET,
  CAN0_DLC_FDF,
  CAN0_FILT0_ID_OFFSET,
  CAN0_FILT0_MASK_OFFSET,
  CAN0_FILT_EN,
  CAN0_SR_OFFSET,
  CAN0_SR_RXNE,
  CAN0_TX_DATA_OFFSET,
  CAN0_TX_DLC_OFFSET,
  CAN0_TX_FRAME_CYCLES,
  CAN0_TX_ID_OFFSET,
  CONTACTOR_DELAY_CYCLES,
  CP_SETTLING_CYCLES,
  CYCLES_PER_MS,
  GPIO_BASE,
  GPIO_DIR_OFFSET,
  GPIO_IN_OFFSET,
  GPIO_OUT_OFFSET,
  INLET_LOCK_DELAY_CYCLES,
  PIN_CONTACTOR_AUX,
  PIN_CONTACTOR_COIL,
  PIN_INLET_LOCK_CMD,
  PIN_INLET_LOCK_FB,
  PIN_S2_SWITCH,
  PLC0_BASE,
  PLC0_CR_EN,
  PLC0_CR_OFFSET,
  PLC0_SR_LINK_UP,
  PLC0_SR_OFFSET,
  PLC0_SR_TCP_CONN,
  PLC0_SR_TCP_RXNE,
  PLC0_TCP_CMD_CONNECT,
  PLC0_TCP_CMD_OFFSET,
  PLC0_TCP_CMD_SEND,
  PLC0_TCP_PEER_IP0_OFFSET,
  PLC0_TCP_PEER_PORT_OFFSET,
  PLC0_TCP_TX_FIFO_OFFSET,
  PLC0_TCP_TX_LEN_OFFSET,
  TIM0_ARR_OFFSET,
  TIM0_BASE,
  TIM0_CCR_OFFSET,
  TIM0_CR_EN,
  TIM0_CR_OFFSET,
  TIM0_PSC_OFFSET,
} from '../../src/core/simulation/MemoryMap';
import { getEvCpVoltageMv, getPpCableVoltageMv } from '../../src/core/simulation/EvseTestbedModel';
import { PeripheralBus } from '../../src/core/simulation/Peripherals';
import { SECC_PRIMARY_IPV6_WORDS, SECC_PRIMARY_TCP_PORT } from '../../src/core/simulation/SeccSdpModel';
import {
  V2G_ETM_DC_EXTENDED,
  V2G_MSG_AUTHORIZATION_REQ,
  V2G_MSG_CABLE_CHECK_REQ,
  V2G_MSG_CHARGE_PARAM_DISCOVERY_REQ,
  V2G_MSG_CURRENT_DEMAND_REQ,
  V2G_MSG_PAYMENT_SERVICE_SEL_REQ,
  V2G_MSG_POWER_DELIVERY_REQ,
  V2G_MSG_PRE_CHARGE_REQ,
  V2G_MSG_SERVICE_DISCOVERY_REQ,
  V2G_MSG_SESSION_SETUP_REQ,
  V2G_MSG_SUPPORTED_APP_PROTOCOL_REQ,
  V2G_MSG_WELDING_DETECTION_REQ,
  V2G_PAYMENT_EIM,
} from '../../src/core/simulation/SeccV2gModel';
import { VEHICLE_CAN_ID_EVCC_BMS_CMD, VEHICLE_CAN_PERIOD_20MS_CYCLES } from '../../src/core/simulation/VehicleCanBusModel';
import { TestbedPlant } from '../../src/core/simulation/TestbedPlant';

function readAdcChannel(bus: PeripheralBus, channel: number, startCycle: number): number {
  bus.write32(ADC0_BASE + ADC0_CR_OFFSET, ADC0_CR_START | (channel & 0x0f));
  bus.setCycleCount(startCycle + ADC0_CONVERSION_CYCLES);
  return bus.read32(ADC0_BASE + ADC0_DR_OFFSET).value;
}

describe('TestbedPlant Physical Seam', () => {
  it('models CP PWM 5us settling, diode short, and glitch while keeping PeripheralBus pure MMIO', () => {
    const bus = new PeripheralBus();
    const plant = new TestbedPlant(bus);

    // Pure PeripheralBus must not own off-chip physical/plant controls
    const rawBus = bus as unknown as Record<string, unknown>;
    expect(rawBus.setDiodeShort).toBeUndefined();
    expect(rawBus.injectCpGlitch).toBeUndefined();
    expect(rawBus.setRelayWelded).toBeUndefined();
    expect(rawBus.setEvccInletMode).toBeUndefined();
    expect(rawBus.setInletLockStall).toBeUndefined();
    expect(rawBus.getTestbedPins).toBeUndefined();

    plant.setCpVoltageMv(getEvCpVoltageMv('B'));
    plant.setPpVoltageMv(getPpCableVoltageMv('32A'));
    expect(readAdcChannel(bus, ADC0_CH_PP, 0)).toBe(726);
    bus.reset();
    plant.reset();
    plant.setCpVoltageMv(getEvCpVoltageMv('B'));
    bus.setCycleCount(0);

    bus.write32(TIM0_BASE + TIM0_PSC_OFFSET, 9);
    bus.write32(TIM0_BASE + TIM0_ARR_OFFSET, 1000);
    bus.write32(TIM0_BASE + TIM0_CCR_OFFSET, 250);
    bus.write32(TIM0_BASE + TIM0_CR_OFFSET, 0x3); // EN | PWM_EN

    // Falling edge at cycle 2500 -> transient at 2510, settled at 2550
    for (let c = 1; c <= 2510; c++) {
      bus.setCycleCount(c);
    }
    expect(plant.getCpVoltageMv()).not.toBe(-12000);
    expect(plant.getCpVoltageMv()).not.toBe(9000);

    for (let c = 2511; c <= 2500 + CP_SETTLING_CYCLES; c++) {
      bus.setCycleCount(c);
    }
    expect(plant.getCpVoltageMv()).toBe(-12000);

    // Diode short removes -12V negative half-cycle
    plant.setDiodeShort(true);
    expect(plant.getCpVoltageMv()).toBe(9000);
    expect(readAdcChannel(bus, ADC0_CH_CP, 2550)).toBe(Math.round(9000 / 8 + 2048));

    // Glitch overrides CP and restores after duration; future glitch reports startCycle in getNextDueCycle
    plant.setDiodeShort(false);
    plant.injectCpGlitch(0, 200, 3000);
    expect(plant.getNextDueCycle(2600)).toBe(3000);
    bus.setCycleCount(3000);
    expect(plant.isCpGlitchActive()).toBe(true);
    expect(plant.getCpVoltageMv()).toBe(0);
    expect(plant.getNextDueCycle(3000)).toBe(3200);
    bus.setCycleCount(3200);
    expect(plant.isCpGlitchActive()).toBe(false);
  });

  it('models contactor 20ms delay, relay welding, EVCC S2 switch, and inlet lock stall', () => {
    const bus = new PeripheralBus();
    const plant = new TestbedPlant(bus);

    // Contactor coil -> 20ms mechanical delay -> AUX pin
    bus.write32(GPIO_BASE + GPIO_DIR_OFFSET, 1 << PIN_CONTACTOR_COIL);
    bus.write32(GPIO_BASE + GPIO_OUT_OFFSET, 1 << PIN_CONTACTOR_COIL);
    expect(plant.getTestbedPins().contactorClosed).toBe(false);
    bus.setCycleCount(CONTACTOR_DELAY_CYCLES);
    expect(plant.getTestbedPins().contactorClosed).toBe(true);
    expect((bus.read32(GPIO_BASE + GPIO_IN_OFFSET).value >>> PIN_CONTACTOR_AUX) & 1).toBe(1);

    // Relay welded keeps AUX high after coil off
    plant.setRelayWelded(true);
    bus.write32(GPIO_BASE + GPIO_OUT_OFFSET, 0);
    bus.setCycleCount(CONTACTOR_DELAY_CYCLES * 3);
    expect(plant.getTestbedPins().auxInputOn).toBe(true);

    // Standalone plant.reset() clears latched external GPIO feedback pins
    plant.reset();
    expect(plant.getTestbedPins().auxInputOn).toBe(false);
    expect((bus.read32(GPIO_BASE + GPIO_IN_OFFSET).value >>> PIN_INLET_LOCK_FB) & 1).toBe(0);
    bus.reset();
    plant.setEvccInletMode(true);
    plant.setCpVoltageMv(9000);
    plant.setEvseCpPwmDutyPermille(500);
    bus.write32(TIM0_BASE + TIM0_CR_OFFSET, TIM0_CR_EN);
    bus.write32(GPIO_BASE + GPIO_DIR_OFFSET, (1 << PIN_S2_SWITCH) | (1 << PIN_INLET_LOCK_CMD));
    bus.write32(GPIO_BASE + GPIO_OUT_OFFSET, (1 << PIN_S2_SWITCH) | (1 << PIN_INLET_LOCK_CMD));

    expect(plant.getCpVoltageMv()).toBe(6000);
    expect((bus.read32(GPIO_BASE + GPIO_IN_OFFSET).value >>> PIN_INLET_LOCK_FB) & 1).toBe(0);
    bus.setCycleCount(INLET_LOCK_DELAY_CYCLES);
    expect(plant.isInletLocked()).toBe(true);
    expect((bus.read32(GPIO_BASE + GPIO_IN_OFFSET).value >>> PIN_INLET_LOCK_FB) & 1).toBe(1);

    plant.setInletLockStall(true);
    expect(plant.isInletLocked()).toBe(false);
    expect((bus.read32(GPIO_BASE + GPIO_IN_OFFSET).value >>> PIN_INLET_LOCK_FB) & 1).toBe(0);
  });
});

function buildV2gExiRequest(msgType: number, body: number[] = []): Uint8Array {
  const exi = new Uint8Array(2 + body.length);
  exi[0] = 0x80;
  exi[1] = msgType;
  exi.set(body, 2);
  const out = new Uint8Array(8 + exi.length);
  out[0] = 0x01;
  out[1] = 0xfe;
  out[2] = 0x80;
  out[3] = 0x01;
  out[4] = (exi.length >>> 24) & 0xff;
  out[5] = (exi.length >>> 16) & 0xff;
  out[6] = (exi.length >>> 8) & 0xff;
  out[7] = exi.length & 0xff;
  out.set(exi, 8);
  return out;
}

function forEachLittleEndianWord(bytes: Uint8Array, fn: (word: number, offset: number) => void): void {
  for (let i = 0; i < bytes.length; i += 4) {
    const w =
      ((bytes[i] ?? 0) |
        ((bytes[i + 1] ?? 0) << 8) |
        ((bytes[i + 2] ?? 0) << 16) |
        ((bytes[i + 3] ?? 0) << 24)) >>>
      0;
    fn(w, i);
  }
}

function sendPlcTcp(bus: PeripheralBus, payload: Uint8Array): void {
  bus.write32(PLC0_BASE + PLC0_TCP_TX_LEN_OFFSET, payload.length);
  forEachLittleEndianWord(payload, (w) => {
    bus.write32(PLC0_BASE + PLC0_TCP_TX_FIFO_OFFSET, w);
  });
  bus.write32(PLC0_BASE + PLC0_TCP_CMD_OFFSET, PLC0_TCP_CMD_SEND);
}

function writeCanTxBytes(bus: PeripheralBus, id: number, dlc: number, bytes: Uint8Array): void {
  bus.write32(CAN0_BASE + CAN0_TX_ID_OFFSET, id);
  forEachLittleEndianWord(bytes, (w, i) => {
    bus.write32(CAN0_BASE + CAN0_TX_DATA_OFFSET + i, w);
  });
  bus.write32(CAN0_BASE + CAN0_TX_DLC_OFFSET, dlc | CAN0_DLC_FDF);
}

function connectSeccTcp(bus: PeripheralBus): void {
  bus.write32(PLC0_BASE + PLC0_CR_OFFSET, PLC0_CR_EN);
  for (let i = 0; i < 4; i++) {
    bus.write32(PLC0_BASE + PLC0_TCP_PEER_IP0_OFFSET + i * 4, SECC_PRIMARY_IPV6_WORDS[i]!);
  }
  bus.write32(PLC0_BASE + PLC0_TCP_PEER_PORT_OFFSET, SECC_PRIMARY_TCP_PORT);
  bus.write32(PLC0_BASE + PLC0_TCP_CMD_OFFSET, PLC0_TCP_CMD_CONNECT);
}

const TEST_V2G_SESSION_ID = [0x15, 0x11, 0x82, 0x00, 0x00, 0x00, 0x00, 0x01] as const;

function u16be(value: number): [number, number] {
  return [(value >>> 8) & 0xff, value & 0xff];
}

function writeBmsRelayCmd(bus: PeripheralBus, close: boolean, cycle: number): void {
  const cmd = new Uint8Array(12);
  cmd[3] = close ? 0x02 | 0x04 : 0x02; // chargeMode=DC, dcRelayReq
  writeCanTxBytes(bus, VEHICLE_CAN_ID_EVCC_BMS_CMD, 9, cmd);
  bus.setCycleCount(cycle);
}

function setupPreChargedV2gSession(packVoltageV: number): { bus: PeripheralBus; plant: TestbedPlant } {
  const bus = new PeripheralBus();
  const plant = new TestbedPlant(bus);
  plant.applyStimulus({
    evccInletMode: true,
    vehicleCanBusEnabled: true,
    seccV2gEnabled: true,
    bmsStatusPatch: { packVoltage01V: packVoltageV * 10, targetVoltage01V: packVoltageV * 10 },
  });
  bus.write32(CAN0_BASE + CAN0_CR_OFFSET, CAN0_CR_EN);
  connectSeccTcp(bus);
  bus.write32(GPIO_BASE + GPIO_DIR_OFFSET, (1 << PIN_S2_SWITCH) | (1 << PIN_INLET_LOCK_CMD));
  bus.write32(GPIO_BASE + GPIO_OUT_OFFSET, (1 << PIN_S2_SWITCH) | (1 << PIN_INLET_LOCK_CMD));

  sendPlcTcp(bus, buildV2gExiRequest(V2G_MSG_SUPPORTED_APP_PROTOCOL_REQ, new Array(8).fill(0)));
  sendPlcTcp(bus, buildV2gExiRequest(V2G_MSG_SESSION_SETUP_REQ, new Array(6).fill(0)));
  sendPlcTcp(bus, buildV2gExiRequest(V2G_MSG_SERVICE_DISCOVERY_REQ, [...TEST_V2G_SESSION_ID, 0, 0]));
  sendPlcTcp(
    bus,
    buildV2gExiRequest(V2G_MSG_PAYMENT_SERVICE_SEL_REQ, [...TEST_V2G_SESSION_ID, V2G_PAYMENT_EIM, 0x00, 0x01]),
  );
  sendPlcTcp(bus, buildV2gExiRequest(V2G_MSG_AUTHORIZATION_REQ, [...TEST_V2G_SESSION_ID, 0]));
  sendPlcTcp(
    bus,
    buildV2gExiRequest(V2G_MSG_CHARGE_PARAM_DISCOVERY_REQ, [...TEST_V2G_SESSION_ID, V2G_ETM_DC_EXTENDED, 0, 0, 0, 0, 0, 0]),
  );
  sendPlcTcp(bus, buildV2gExiRequest(V2G_MSG_CABLE_CHECK_REQ, [...TEST_V2G_SESSION_ID, 0, 0, 0]));
  sendPlcTcp(bus, buildV2gExiRequest(V2G_MSG_CABLE_CHECK_REQ, [...TEST_V2G_SESSION_ID, 0, 0, 0]));
  return { bus, plant };
}

function preChargeTo(bus: PeripheralBus, targetV: number): void {
  const steps = Math.max(1, Math.ceil(targetV / 100));
  for (let i = 0; i < steps; i++) {
    sendPlcTcp(bus, buildV2gExiRequest(V2G_MSG_PRE_CHARGE_REQ, [...TEST_V2G_SESSION_ID, 0, 0, 0, ...u16be(targetV), 0, 0]));
  }
}

function startCurrentDemand(bus: PeripheralBus, voltageV: number, currentA: number): void {
  sendPlcTcp(bus, buildV2gExiRequest(V2G_MSG_POWER_DELIVERY_REQ, [...TEST_V2G_SESSION_ID, 0, 0, 0, 0]));
  sendPlcTcp(
    bus,
    buildV2gExiRequest(V2G_MSG_CURRENT_DEMAND_REQ, [
      ...TEST_V2G_SESSION_ID,
      0, 0, 0,
      ...u16be(voltageV),
      ...u16be(currentA),
      0, 0, 0, 0, 0, 0, 0,
    ]),
  );
}

describe('TestbedPlant Protocol Peers, Interlocks & Scheduling Seam', () => {
  it('owns CAN-FD / SLAC / SDP / V2G peers, unified getNextDueCycle, and stimulus presets', () => {
    const bus = new PeripheralBus();
    const plant = new TestbedPlant(bus);

    plant.applyStagePreset('8-2');
    expect(plant.isEvccInletMode()).toBe(true);
    expect(plant.isVehicleCanBusEnabled()).toBe(true);
    expect(plant.isSeccSlacEnabled()).toBe(true);
    expect(plant.isSeccV2gEnabled()).toBe(true);

    // Unified next due cycle returns immediate CAN-FD frame at cycle 0
    expect(plant.getNextDueCycle(0)).toBe(0);

    bus.write32(CAN0_BASE + CAN0_CR_OFFSET, CAN0_CR_EN);
    bus.write32(CAN0_BASE + CAN0_FILT0_ID_OFFSET, 0x110);
    bus.write32(CAN0_BASE + CAN0_FILT0_MASK_OFFSET, CAN0_FILT_EN | 0x7ff);

    plant.advancePeers(0);
    expect(bus.read32(CAN0_BASE + CAN0_SR_OFFSET).value & CAN0_SR_RXNE).toBe(CAN0_SR_RXNE);
    expect(plant.getNextDueCycle(0)).toBe(VEHICLE_CAN_PERIOD_20MS_CYCLES);

    // CP >= 10.5V or duty != 50 unplugs SLAC & drops PLC link
    plant.setPlcLinkUp(true);
    plant.applyStimulus({ evState: 'A' });
    expect(plant.getSeccSlacState().phase).toBe('IDLE');
  });

  it('enforces cross-safety interlocks (premature DC relay close, hot open, premature unlock) and pure getState()', () => {
    const bus = new PeripheralBus();
    const plant = new TestbedPlant(bus);

    plant.applyStimulus({
      evccInletMode: true,
      vehicleCanBusEnabled: true,
      seccV2gEnabled: true,
      seccV2gFaults: { responseDelayMs: 5, injectFailedResponseAt: 'none' },
      bmsStatusPatch: { packVoltage01V: 4000, targetVoltage01V: 4000 },
    });

    // Enable CAN0 and connect TCP to SECC V2G
    bus.write32(CAN0_BASE + CAN0_CR_OFFSET, CAN0_CR_EN);
    connectSeccTcp(bus);
    expect(bus.read32(PLC0_BASE + PLC0_SR_OFFSET).value & PLC0_SR_TCP_CONN).toBe(PLC0_SR_TCP_CONN);

    // S2 ON and INLET_LOCK_CMD ON
    bus.write32(GPIO_BASE + GPIO_DIR_OFFSET, (1 << PIN_S2_SWITCH) | (1 << PIN_INLET_LOCK_CMD));
    bus.write32(GPIO_BASE + GPIO_OUT_OFFSET, (1 << PIN_S2_SWITCH) | (1 << PIN_INLET_LOCK_CMD));

    // Advance V2G through full DC handshake via pure TestbedPlant + PeripheralBus
    sendPlcTcp(bus, buildV2gExiRequest(V2G_MSG_SUPPORTED_APP_PROTOCOL_REQ, new Array(8).fill(0)));
    sendPlcTcp(bus, buildV2gExiRequest(V2G_MSG_SESSION_SETUP_REQ, new Array(6).fill(0)));
    sendPlcTcp(bus, buildV2gExiRequest(V2G_MSG_SERVICE_DISCOVERY_REQ, [...TEST_V2G_SESSION_ID, 0, 0]));
    sendPlcTcp(
      bus,
      buildV2gExiRequest(V2G_MSG_PAYMENT_SERVICE_SEL_REQ, [...TEST_V2G_SESSION_ID, V2G_PAYMENT_EIM, 0x00, 0x01]),
    );
    sendPlcTcp(bus, buildV2gExiRequest(V2G_MSG_AUTHORIZATION_REQ, [...TEST_V2G_SESSION_ID, 0]));
    sendPlcTcp(
      bus,
      buildV2gExiRequest(V2G_MSG_CHARGE_PARAM_DISCOVERY_REQ, [...TEST_V2G_SESSION_ID, V2G_ETM_DC_EXTENDED, 0, 0, 0, 0, 0, 0]),
    );
    sendPlcTcp(bus, buildV2gExiRequest(V2G_MSG_CABLE_CHECK_REQ, [...TEST_V2G_SESSION_ID, 0, 0, 0]));
    sendPlcTcp(bus, buildV2gExiRequest(V2G_MSG_CABLE_CHECK_REQ, [...TEST_V2G_SESSION_ID, 0, 0, 0]));
    sendPlcTcp(bus, buildV2gExiRequest(V2G_MSG_PRE_CHARGE_REQ, [...TEST_V2G_SESSION_ID, 0, 0, 0, ...u16be(400), 0, 0])); // 100V
    expect(plant.getSeccV2gState().phase).toBe('PRE_CHARGE');
    expect(plant.getSeccV2gState().dcBusVoltageV).toBe(100);

    // Early BMS DC relay close before PreCharge voltage matches (100V vs pack 400V)
    writeBmsRelayCmd(bus, true, CAN0_TX_FRAME_CYCLES);
    expect(plant.getSeccV2gState().prematureDcRelayClose).toBe(true);

    // Pure getState() must NOT pop delayed V2G responses into PLC0 RX queue
    const dueBefore = plant.getNextDueCycle(CAN0_TX_FRAME_CYCLES);
    expect(dueBefore).toBeLessThanOrEqual(5 * CYCLES_PER_MS);
    const snapCycle = 5 * CYCLES_PER_MS;
    bus.setCycleCount(snapCycle);
    const pureState = plant.getState();
    expect(pureState.seccV2gState?.responseCount).toBe(0);
    expect(bus.read32(PLC0_BASE + PLC0_SR_OFFSET).value & PLC0_SR_TCP_RXNE).toBe(0);

    // advancePeers delivers queued delayed responses
    plant.advancePeers(snapCycle);
    expect(plant.getState().seccV2gState?.responseCount).toBeGreaterThan(0);

    // Ramp PreCharge from 100V to 400V, start PowerDelivery, enter CurrentDemand (400V, 20A)
    for (let i = 0; i < 3; i++) {
      sendPlcTcp(bus, buildV2gExiRequest(V2G_MSG_PRE_CHARGE_REQ, [...TEST_V2G_SESSION_ID, 0, 0, 0, ...u16be(400), 0, 0]));
    }
    startCurrentDemand(bus, 400, 20);
    expect(plant.getSeccV2gState().phase).toBe('CURRENT_DEMAND');
    expect(plant.getSeccV2gState().dcBusVoltageV).toBe(400);
    expect(plant.getSeccV2gState().dcBusCurrentA).toBe(20);

    // Drop S2 and INLET_LOCK_CMD while HV bus is live (400V / 20A)
    bus.write32(GPIO_BASE + GPIO_OUT_OFFSET, 0);
    expect(plant.getSeccV2gState().hotRelayOpen).toBe(true);
    expect(plant.getSeccV2gState().prematureInletUnlock).toBe(true);
  });

  it('allows safe DC relay close at ±20V boundary, blocks at 21V diff, and trips hotRelayOpen on BMS CAN relay drop under load', () => {
    const within20V = setupPreChargedV2gSession(380);
    preChargeTo(within20V.bus, 400);
    expect(within20V.plant.getSeccV2gState().dcBusVoltageV).toBe(400);
    writeBmsRelayCmd(within20V.bus, true, CAN0_TX_FRAME_CYCLES);
    expect(within20V.plant.getSeccV2gState().prematureDcRelayClose).toBe(false);

    const over20V = setupPreChargedV2gSession(379);
    preChargeTo(over20V.bus, 400);
    writeBmsRelayCmd(over20V.bus, true, CAN0_TX_FRAME_CYCLES);
    expect(over20V.plant.getSeccV2gState().prematureDcRelayClose).toBe(true);

    startCurrentDemand(within20V.bus, 400, 30);
    expect(within20V.plant.getSeccV2gState().dcBusCurrentA).toBe(30);

    // Opening BMS DC relay over CAN while 30A flows trips hotRelayOpen
    writeBmsRelayCmd(within20V.bus, false, CAN0_TX_FRAME_CYCLES * 2);
    expect(within20V.plant.getSeccV2gState().hotRelayOpen).toBe(true);
  });

  it('permits clean teardown and inlet unlock after current ramps below 5A and HV bus discharges below 60V', () => {
    const { bus, plant } = setupPreChargedV2gSession(400);
    preChargeTo(bus, 400);
    writeBmsRelayCmd(bus, true, CAN0_TX_FRAME_CYCLES);
    startCurrentDemand(bus, 400, 20);

    sendPlcTcp(bus, buildV2gExiRequest(V2G_MSG_POWER_DELIVERY_REQ, [...TEST_V2G_SESSION_ID, 1, 0, 0, 0])); // Stop
    const afterStopCycle = CAN0_TX_FRAME_CYCLES + 10 * CYCLES_PER_MS;
    bus.setCycleCount(afterStopCycle);
    plant.advancePeers(afterStopCycle); // 20A - 25A -> 0A
    expect(plant.getSeccV2gState().dcBusCurrentA).toBe(0);

    writeBmsRelayCmd(bus, false, afterStopCycle + CAN0_TX_FRAME_CYCLES);
    sendPlcTcp(bus, buildV2gExiRequest(V2G_MSG_WELDING_DETECTION_REQ, [...TEST_V2G_SESSION_ID, 0, 0, 0]));
    // Decay 50ms: 400V - 5 * 80V = 0V (< 60V)
    const afterDischargeCycle = afterStopCycle + CAN0_TX_FRAME_CYCLES + 50 * CYCLES_PER_MS;
    bus.setCycleCount(afterDischargeCycle);
    plant.advancePeers(afterDischargeCycle);
    expect(plant.getSeccV2gState().dcBusVoltageV).toBe(0);

    bus.write32(GPIO_BASE + GPIO_OUT_OFFSET, 0);
    expect(plant.getSeccV2gState().hotRelayOpen).toBe(false);
    expect(plant.getSeccV2gState().prematureInletUnlock).toBe(false);
  });

  it('enforces the exact >=60V vs <60V inlet unlock guard boundary', () => {
    const at60V = setupPreChargedV2gSession(60);
    preChargeTo(at60V.bus, 60);
    expect(at60V.plant.getSeccV2gState().dcBusVoltageV).toBe(60);
    at60V.bus.write32(GPIO_BASE + GPIO_OUT_OFFSET, 1 << PIN_S2_SWITCH);
    expect(at60V.plant.getSeccV2gState().prematureInletUnlock).toBe(true);

    const at59V = setupPreChargedV2gSession(59);
    preChargeTo(at59V.bus, 59);
    expect(at59V.plant.getSeccV2gState().dcBusVoltageV).toBe(59);
    at59V.bus.write32(GPIO_BASE + GPIO_OUT_OFFSET, 1 << PIN_S2_SWITCH);
    expect(at59V.plant.getSeccV2gState().prematureInletUnlock).toBe(false);
  });

  it('clamps HV bus >=300V under dcContactorWeld during WeldingDetection so unlock stays guarded', () => {
    const { bus, plant } = setupPreChargedV2gSession(400);
    plant.applyStimulus({ seccV2gFaults: { dcContactorWeld: true } });
    preChargeTo(bus, 400);
    sendPlcTcp(bus, buildV2gExiRequest(V2G_MSG_POWER_DELIVERY_REQ, [...TEST_V2G_SESSION_ID, 0, 0, 0, 0]));
    sendPlcTcp(bus, buildV2gExiRequest(V2G_MSG_POWER_DELIVERY_REQ, [...TEST_V2G_SESSION_ID, 1, 0, 0, 0]));
    sendPlcTcp(bus, buildV2gExiRequest(V2G_MSG_WELDING_DETECTION_REQ, [...TEST_V2G_SESSION_ID, 0, 0, 0]));
    const afterWait = 80 * CYCLES_PER_MS;
    bus.setCycleCount(afterWait);
    plant.advancePeers(afterWait);
    expect(plant.getSeccV2gState().dcBusVoltageV).toBeGreaterThanOrEqual(300);

    bus.write32(GPIO_BASE + GPIO_OUT_OFFSET, 1 << PIN_S2_SWITCH);
    expect(plant.getSeccV2gState().prematureInletUnlock).toBe(true);
  });

  it('drops SLAC and PLC0 link on CP >= 10.5V or PWM duty != 5% and applies compound AC/DC stimulus patches cleanly', () => {
    const bus = new PeripheralBus();
    const plant = new TestbedPlant(bus);

    plant.applyStimulus({
      evccInletMode: true,
      vehicleCanBusEnabled: true,
      seccSlacEnabled: true,
      seccSdpEnabled: true,
      seccV2gEnabled: true,
      evState: 'B',
      ppState: '32A',
      evseCpDutyPermille: 50,
      diodeShort: true,
      rcdTrip: true,
      relayWelded: true,
      inletLockStall: true,
      currentMa: 35_000,
      tempC: 90,
      seccSlacFaults: { crosstalkEnabled: true },
      seccSdpFaults: { dropSdpResOnce: true },
      seccV2gFaults: { responseDelayMs: 3, injectFailedResponseAt: 'none' },
      vehicleCanE2eFaults: { corruptCrc: true, freezeAc: false, dropFrames: true },
    });

    const state = plant.getState();
    expect(state.evccInletMode).toBe(true);
    expect(state.evCpVoltageMv).toBe(getEvCpVoltageMv('B'));
    expect(state.ppVoltageMv).toBe(getPpCableVoltageMv('32A'));
    expect(state.evseCpPwmDutyPermille).toBe(50);
    expect(state.diodeShort).toBe(true);
    expect(state.rcdTripped).toBe(true);
    expect(state.pins.relayWelded).toBe(true);
    expect(state.pins.inletLockStalled).toBe(true);
    expect(state.currentMa).toBe(35_000);
    expect(state.tempC).toBe(90);
    expect(state.vehicleCanState?.e2eFaults?.corruptCrc).toBe(true);
    expect(state.vehicleCanState?.e2eFaults?.freezeAc).toBe(false);
    expect(state.vehicleCanState?.e2eFaults?.dropFrames).toBe(true);
    expect(state.seccSlacState?.faults.crosstalkEnabled).toBe(true);
    expect(state.seccSdpState?.faults.dropSdpResOnce).toBe(true);
    expect(state.seccV2gState?.faults.responseDelayMs).toBe(3);

    // SLAC unplug via CP >= 10.5V (State A) clears PLC0_SR_LINK_UP
    bus.write32(PLC0_BASE + PLC0_CR_OFFSET, PLC0_CR_EN);
    plant.setPlcLinkUp(true);
    expect(bus.read32(PLC0_BASE + PLC0_SR_OFFSET).value & PLC0_SR_LINK_UP).toBe(PLC0_SR_LINK_UP);
    plant.applyStimulus({ evState: 'A' });
    expect(plant.getSeccSlacState().phase).toBe('IDLE');
    expect(bus.read32(PLC0_BASE + PLC0_SR_OFFSET).value & PLC0_SR_LINK_UP).toBe(0);

    // SLAC unplug via PWM duty != 5% (e.g. 16% AC) also clears PLC0_SR_LINK_UP
    plant.applyStimulus({ evState: 'B', evseCpDutyPermille: 50 });
    plant.setPlcLinkUp(true);
    expect(bus.read32(PLC0_BASE + PLC0_SR_OFFSET).value & PLC0_SR_LINK_UP).toBe(PLC0_SR_LINK_UP);
    plant.applyStimulus({ evseCpDutyPermille: 160 });
    expect(plant.getSeccSlacState().phase).toBe('IDLE');
    expect(bus.read32(PLC0_BASE + PLC0_SR_OFFSET).value & PLC0_SR_LINK_UP).toBe(0);
  });
});

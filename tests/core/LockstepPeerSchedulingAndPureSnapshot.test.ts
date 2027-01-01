import { describe, expect, it } from 'vitest';
import type { ParsedElf } from '../../src/core/build/ElfParser';
import {
  CAN0_BASE,
  CAN0_CR_EN,
  CAN0_CR_FDF,
  CAN0_CR_OFFSET,
  CAN0_FILT0_ID_OFFSET,
  CAN0_FILT0_MASK_OFFSET,
  CAN0_FILT_EN,
  CYCLES_PER_MS,
  FLASH_BASE,
  FLASH_SIZE,
  PLC0_BASE,
  PLC0_CR_EN,
  PLC0_CR_OFFSET,
  PLC0_SR_OFFSET,
  PLC0_SR_TCP_RXNE,
  PLC0_TCP_CMD_CONNECT,
  PLC0_TCP_CMD_OFFSET,
  PLC0_TCP_CMD_SEND,
  PLC0_TCP_PEER_IP0_OFFSET,
  PLC0_TCP_PEER_PORT_OFFSET,
  PLC0_TCP_TX_FIFO_OFFSET,
  PLC0_TCP_TX_LEN_OFFSET,
  SRAM_SIZE,
} from '../../src/core/simulation/MemoryMap';
import { SECC_PRIMARY_IPV6_WORDS, SECC_PRIMARY_TCP_PORT } from '../../src/core/simulation/SeccSdpModel';
import {
  V2G_EXI_HEADER_BYTE,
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
  V2G_PAYMENT_EIM,
} from '../../src/core/simulation/SeccV2gModel';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';

function lui(rd: number, imm20: number): number {
  return (((imm20 & 0xfffff) << 12) | ((rd & 0x1f) << 7) | 0x37) >>> 0;
}

function addi(rd: number, rs1: number, imm12: number): number {
  return ((((imm12 & 0xfff) << 20) | ((rs1 & 0x1f) << 15) | ((rd & 0x1f) << 7) | 0x13) >>> 0);
}

function andi(rd: number, rs1: number, imm12: number): number {
  return ((((imm12 & 0xfff) << 20) | ((rs1 & 0x1f) << 15) | (7 << 12) | ((rd & 0x1f) << 7) | 0x13) >>> 0);
}

function lw(rd: number, rs1: number, imm12: number): number {
  return ((((imm12 & 0xfff) << 20) | ((rs1 & 0x1f) << 15) | (2 << 12) | ((rd & 0x1f) << 7) | 0x03) >>> 0);
}

function sw(rs2: number, rs1: number, imm12: number): number {
  const imm = imm12 & 0xfff;
  return (
    ((((imm >>> 5) & 0x7f) << 25) |
      ((rs2 & 0x1f) << 20) |
      ((rs1 & 0x1f) << 15) |
      (2 << 12) |
      ((imm & 0x1f) << 7) |
      0x23) >>>
    0
  );
}

function branch(funct3: number, rs1: number, rs2: number, offsetBytes: number): number {
  const imm = offsetBytes & 0x1fff;
  const b12 = (imm >>> 12) & 1;
  const b11 = (imm >>> 11) & 1;
  const b10_5 = (imm >>> 5) & 0x3f;
  const b4_1 = (imm >>> 1) & 0x0f;
  return (
    ((b12 << 31) |
      (b10_5 << 25) |
      ((rs2 & 0x1f) << 20) |
      ((rs1 & 0x1f) << 15) |
      ((funct3 & 0x7) << 12) |
      (b4_1 << 8) |
      (b11 << 7) |
      0x63) >>>
    0
  );
}

function bne(rs1: number, rs2: number, offsetBytes: number): number {
  return branch(1, rs1, rs2, offsetBytes);
}

function beq(rs1: number, rs2: number, offsetBytes: number): number {
  return branch(0, rs1, rs2, offsetBytes);
}

function jal(rd: number, offsetBytes: number): number {
  const imm = offsetBytes & 0x1fffff;
  const b20 = (imm >>> 20) & 1;
  const b10_1 = (imm >>> 1) & 0x3ff;
  const b11 = (imm >>> 11) & 1;
  const b19_12 = (imm >>> 12) & 0xff;
  return (((b20 << 31) | (b10_1 << 21) | (b11 << 20) | (b19_12 << 12) | ((rd & 0x1f) << 7) | 0x6f) >>> 0);
}

function encodeImm32(rd: number, val: number): number[] {
  const v = val | 0;
  const lo = ((v << 20) >> 20);
  const hi = ((v - lo) >>> 12) & 0xfffff;
  return lo === 0 ? [lui(rd, hi)] : [lui(rd, hi), addi(rd, rd, lo)];
}

function buildSyntheticElf(
  instructions: number[],
  lineTable: ParsedElf['lineTable'] = [],
  dataSegments: ParsedElf['segments'] = [],
  symbols: ParsedElf['symbols'] = [],
): ParsedElf {
  const codeBytes = new Uint8Array(instructions.length * 4);
  const view = new DataView(codeBytes.buffer);
  instructions.forEach((insn, idx) => view.setUint32(idx * 4, insn >>> 0, true));

  return {
    entryPoint: FLASH_BASE,
    segments: [
      {
        vaddr: FLASH_BASE,
        paddr: FLASH_BASE,
        filesz: codeBytes.length,
        memsz: codeBytes.length,
        flags: 5,
        data: codeBytes,
      },
      ...dataSegments,
    ],
    sections: [],
    symbols,
    lineTable,
    memoryUsage: {
      flashUsedBytes: codeBytes.length,
      flashTotalBytes: FLASH_SIZE,
      sramUsedBytes: 0,
      sramTotalBytes: SRAM_SIZE,
    },
  };
}

function wrapV2gtp(exi: Uint8Array): Uint8Array {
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

function makeSapReqPacket(): Uint8Array {
  const exi = new Uint8Array(10);
  exi[0] = V2G_EXI_HEADER_BYTE;
  exi[1] = V2G_MSG_SUPPORTED_APP_PROTOCOL_REQ;
  exi[9] = 1; // schemaId
  return wrapV2gtp(exi);
}

const TEST_SESSION_ID = [0x15, 0x11, 0x82, 0x00, 0x00, 0x00, 0x00, 0x01] as const;

function makeExiWithSessionId(msgType: number, len: number): Uint8Array {
  const exi = new Uint8Array(len);
  exi[0] = V2G_EXI_HEADER_BYTE;
  exi[1] = msgType;
  exi.set(TEST_SESSION_ID, 2);
  return exi;
}

function makeCurrentDemandHandshakePackets(): Uint8Array[] {
  const sessionSetup = new Uint8Array(8);
  sessionSetup[0] = V2G_EXI_HEADER_BYTE;
  sessionSetup[1] = V2G_MSG_SESSION_SETUP_REQ;

  const paymentSel = makeExiWithSessionId(V2G_MSG_PAYMENT_SERVICE_SEL_REQ, 13);
  paymentSel[10] = V2G_PAYMENT_EIM;
  paymentSel[12] = 1; // ChargeService ID = 1

  const preCharge = makeExiWithSessionId(V2G_MSG_PRE_CHARGE_REQ, 17);
  // evTargetV = 100V (reaches target in 1 PreCharge request)
  preCharge[13] = 0;
  preCharge[14] = 100;

  const powerDeliveryStart = makeExiWithSessionId(V2G_MSG_POWER_DELIVERY_REQ, 14);
  powerDeliveryStart[10] = 0; // Start

  const currentDemand = makeExiWithSessionId(V2G_MSG_CURRENT_DEMAND_REQ, 22);
  // evTargetV = 400V, evTargetA = 100A
  currentDemand[13] = (400 >>> 8) & 0xff;
  currentDemand[14] = 400 & 0xff;
  currentDemand[15] = (100 >>> 8) & 0xff;
  currentDemand[16] = 100 & 0xff;

  return [
    makeSapReqPacket(),
    wrapV2gtp(sessionSetup),
    wrapV2gtp(makeExiWithSessionId(V2G_MSG_SERVICE_DISCOVERY_REQ, 12)),
    wrapV2gtp(paymentSel),
    wrapV2gtp(makeExiWithSessionId(V2G_MSG_AUTHORIZATION_REQ, 11)),
    wrapV2gtp(makeExiWithSessionId(V2G_MSG_CHARGE_PARAM_DISCOVERY_REQ, 17)),
    wrapV2gtp(makeExiWithSessionId(V2G_MSG_CABLE_CHECK_REQ, 13)),
    wrapV2gtp(makeExiWithSessionId(V2G_MSG_CABLE_CHECK_REQ, 13)),
    wrapV2gtp(preCharge),
    wrapV2gtp(powerDeliveryStart),
    wrapV2gtp(currentDemand),
  ];
}

function makePowerDeliveryStopPacket(): Uint8Array {
  const exi = makeExiWithSessionId(V2G_MSG_POWER_DELIVERY_REQ, 14);
  exi[10] = 1; // Stop
  return wrapV2gtp(exi);
}

function appendPlcConnectAndSend(insns: number[], packets: readonly Uint8Array[]): void {
  insns.push(...encodeImm32(10, PLC0_BASE));
  insns.push(...buildWordStores(10, PLC0_CR_OFFSET, PLC0_CR_EN, 11));
  for (let i = 0; i < 4; i++) {
    insns.push(...buildWordStores(10, PLC0_TCP_PEER_IP0_OFFSET + i * 4, SECC_PRIMARY_IPV6_WORDS[i]!, 11));
  }
  insns.push(...buildWordStores(10, PLC0_TCP_PEER_PORT_OFFSET, SECC_PRIMARY_TCP_PORT, 11));
  insns.push(...buildWordStores(10, PLC0_TCP_CMD_OFFSET, PLC0_TCP_CMD_CONNECT, 11));

  for (const packet of packets) {
    insns.push(...buildWordStores(10, PLC0_TCP_TX_LEN_OFFSET, packet.length, 11));
    for (let off = 0; off < packet.length; off += 4) {
      const word =
        ((packet[off] ?? 0) |
          ((packet[off + 1] ?? 0) << 8) |
          ((packet[off + 2] ?? 0) << 16) |
          ((packet[off + 3] ?? 0) << 24)) >>>
        0;
      insns.push(...buildWordStores(10, PLC0_TCP_TX_FIFO_OFFSET, word, 11));
    }
    insns.push(...buildWordStores(10, PLC0_TCP_CMD_OFFSET, PLC0_TCP_CMD_SEND, 11));
  }
}

function encodeCan0AcceptAllSetup(): number[] {
  return [
    ...encodeImm32(10, CAN0_BASE),
    ...buildWordStores(10, CAN0_FILT0_ID_OFFSET, 0, 11),
    ...buildWordStores(10, CAN0_FILT0_MASK_OFFSET, CAN0_FILT_EN, 11),
    ...buildWordStores(10, CAN0_CR_OFFSET, CAN0_CR_EN | CAN0_CR_FDF, 11),
  ];
}

function buildPlcV2gSendSequenceProgram(packets: readonly Uint8Array[]): ParsedElf {
  const insns: number[] = [];
  appendPlcConnectAndSend(insns, packets);
  insns.push(0x00100073); // EBREAK
  return buildSyntheticElf(insns);
}

function buildWordStores(baseReg: number, offset: number, val: number, scratchReg: number): number[] {
  return [...encodeImm32(scratchReg, val), sw(scratchReg, baseReg, offset)];
}

function buildPlcV2gSendProgram(packet: Uint8Array): ParsedElf {
  const insns: number[] = [];
  appendPlcConnectAndSend(insns, [packet]);
  const txDonePc = FLASH_BASE + insns.length * 4;

  // Poll PLC0_SR & PLC0_SR_TCP_RXNE until ready
  const pollIdx = insns.length;
  insns.push(lw(11, 10, PLC0_SR_OFFSET));
  insns.push(andi(11, 11, PLC0_SR_TCP_RXNE));
  insns.push(beq(11, 0, -8)); // loop back to pollIdx (2 instructions back = -8 bytes)
  const rxReadyPc = FLASH_BASE + insns.length * 4;

  // Idle loop at rxReadyPc
  insns.push(addi(0, 0, 0)); // NOP (line 30)
  insns.push(jal(0, -4)); // loop forever

  const lineTable: ParsedElf['lineTable'] = [
    { address: FLASH_BASE, file: 'src/main.c', line: 10, column: 1, isStmt: true, endSequence: false },
    { address: txDonePc, file: 'src/main.c', line: 20, column: 1, isStmt: true, endSequence: false },
    { address: FLASH_BASE + pollIdx * 4, file: 'src/main.c', line: 25, column: 1, isStmt: true, endSequence: false },
    { address: rxReadyPc, file: 'src/main.c', line: 30, column: 1, isStmt: true, endSequence: false },
  ];

  return buildSyntheticElf(insns, lineTable);
}

describe('Lockstep peer scheduling with breakpoints & pure getSnapshot()', () => {
  it('delivers CAN-FD frames on exact virtual lockstep time when a source breakpoint is active', () => {
    // Enable CAN0 with accept-all filter 0, then spin in a loop.
    const insns: number[] = [...encodeCan0AcceptAllSetup()];
    const loopPc = FLASH_BASE + insns.length * 4;
    insns.push(addi(0, 0, 0)); // NOP
    insns.push(jal(0, -4)); // spin forever

    const lineTable: ParsedElf['lineTable'] = [
      { address: FLASH_BASE, file: 'src/main.c', line: 1, column: 1, isStmt: true, endSequence: false },
      { address: loopPc, file: 'src/main.c', line: 10, column: 1, isStmt: true, endSequence: false },
      // Unreachable breakpoint target line to keep breakpointAddresses non-empty.
      { address: FLASH_BASE + 0x2000, file: 'src/main.c', line: 99, column: 1, isStmt: true, endSequence: false },
    ];
    const elf = buildSyntheticElf(insns, lineTable);

    const run = (withBreakpoint: boolean) => {
      const session = new SimulationSession();
      session.loadElf(elf);
      session.applyTestbedStimulus({ vehicleCanBusEnabled: true });
      if (withBreakpoint) {
        session.setBreakpoints([{ file: 'src/main.c', line: 99 }]);
      }
      session.step(510_000);
      return session.getCanFrameLog().map((e) => ({ cycle: e.cycle, id: e.id, direction: e.direction }));
    };

    const withoutBp = run(false);
    const withBp = run(true);

    expect(withoutBp.length).toBeGreaterThan(0);
    // Exact parity: 20ms and 50ms periodic frames arrive at the exact same cycles.
    expect(withBp).toEqual(withoutBp);
    expect(withBp.some((e) => e.cycle === 20 * CYCLES_PER_MS)).toBe(true);
    expect(withBp.some((e) => e.cycle === 50 * CYCLES_PER_MS)).toBe(true);
  });

  it('delivers delayed SECC V2G responses on exact virtual lockstep time when a source breakpoint is active', () => {
    const delayMs = 5;
    const elf = buildPlcV2gSendProgram(makeSapReqPacket());

    const run = (withBreakpoint: boolean) => {
      const session = new SimulationSession();
      session.loadElf(elf);
      session.applyTestbedStimulus({
        seccV2gEnabled: true,
        seccV2gFaults: { responseDelayMs: delayMs },
      });
      if (withBreakpoint) {
        // Break on line 30 right after PLC0_SR_TCP_RXNE becomes set in firmware.
        session.setBreakpoints([{ file: 'src/main.c', line: 30 }]);
      }
      const res = session.step(100_000);
      const tx = session.getPlcFrameLog().find((e) => e.direction === 'TX' && e.transport === 'TCP');
      const rx = session.getPlcFrameLog().find((e) => e.direction === 'RX' && e.transport === 'TCP');
      return { res, txCycle: tx?.cycle, rxCycle: rx?.cycle };
    };

    const withoutBp = run(false);
    const withBp = run(true);

    expect(withoutBp.txCycle).toBeDefined();
    expect(withoutBp.rxCycle).toBe(withoutBp.txCycle! + delayMs * CYCLES_PER_MS);
    expect(withBp.res.status).toBe('paused');
    expect(withBp.res.stopReason).toBe('breakpoint');
    expect(withBp.txCycle).toBe(withoutBp.txCycle);
    expect(withBp.rxCycle).toBe(withoutBp.rxCycle);
    // Firmware must observe TCP_RXNE right after the delay, not after maxCycles expires.
    expect(withBp.res.cyclesExecuted).toBeLessThan(80_000);
  });

  it('shares lockstep peer scheduling across stepInstruction() and source steps (stepInto / stepOver)', () => {
    const delayMs = 1;
    const elf = buildPlcV2gSendProgram(makeSapReqPacket());

    // 1. stepInstruction advances CAN-FD and delayed V2G on exact lockstep cycles.
    const sInstr = new SimulationSession();
    sInstr.loadElf(elf);
    sInstr.applyTestbedStimulus({
      vehicleCanBusEnabled: true,
      seccV2gEnabled: true,
      seccV2gFaults: { responseDelayMs: delayMs },
    });
    // Advance until right after TX send via breakpoints, then single-step across delay boundary.
    sInstr.setBreakpoints([{ file: 'src/main.c', line: 20 }]);
    const atTx = sInstr.step(5_000);
    expect(atTx.stopReason).toBe('breakpoint');
    const txEntry = sInstr.getPlcFrameLog().find((e) => e.direction === 'TX' && e.transport === 'TCP')!;
    const targetCycle = txEntry.cycle + delayMs * CYCLES_PER_MS;

    // Step across CAN0 0ms? Check initial CAN-FD was delivered at cycle 0.
    // Step instruction-by-instruction until targetCycle.
    while (sInstr.getSnapshot().cycleCount < targetCycle) {
      sInstr.stepInstruction();
    }
    const rxAtTarget = sInstr.getPlcFrameLog().find((e) => e.direction === 'RX' && e.transport === 'TCP');
    expect(rxAtTarget?.cycle).toBe(targetCycle);

    // 2. stepOver / stepInto deliver CAN-FD frames while advancing source lines.
    const insns: number[] = [
      ...encodeCan0AcceptAllSetup(),
      // Loop 110_000 times (~220_000 cycles) before reaching line 30 (> 20ms).
      ...encodeImm32(12, 110_000),
    ];
    const loopStartIdx = insns.length;
    insns.push(addi(12, 12, -1));
    insns.push(bne(12, 0, -4));
    const afterLoopPc = FLASH_BASE + insns.length * 4;
    insns.push(addi(0, 0, 0));
    insns.push(jal(0, -4));

    const sourceElf = buildSyntheticElf(insns, [
      { address: FLASH_BASE, file: 'src/main.c', line: 10, column: 1, isStmt: true, endSequence: false },
      { address: FLASH_BASE + loopStartIdx * 4, file: 'src/main.c', line: 20, column: 1, isStmt: true, endSequence: false },
      { address: afterLoopPc, file: 'src/main.c', line: 30, column: 1, isStmt: true, endSequence: false },
      { address: FLASH_BASE + 0x2000, file: 'src/main.c', line: 99, column: 1, isStmt: true, endSequence: false },
    ]);

    for (const mode of ['over', 'into'] as const) {
      const sStep = new SimulationSession();
      sStep.loadElf(sourceElf);
      sStep.applyTestbedStimulus({ vehicleCanBusEnabled: true });
      sStep.setBreakpoints([{ file: 'src/main.c', line: 20 }]);
      sStep.step(10_000);
      // Move breakpoint off the loop back-edge so the source step traverses all 220k cycles.
      sStep.setBreakpoints([{ file: 'src/main.c', line: 99 }]);
      const stepRes = mode === 'over' ? sStep.stepOver(250_000) : sStep.stepInto(250_000);
      expect(stepRes.status).toBe('paused');
      expect(sStep.getSnapshot().location?.line).toBe(30);
      expect(sStep.getCanFrameLog().some((e) => e.cycle === 20 * CYCLES_PER_MS)).toBe(true);
    }

    // 4. stepOver / stepInto also deliver delayed SECC V2G responses at exact lockstep cycles.
    for (const mode of ['over', 'into'] as const) {
      const sV2g = new SimulationSession();
      sV2g.loadElf(elf);
      sV2g.applyTestbedStimulus({
        seccV2gEnabled: true,
        seccV2gFaults: { responseDelayMs: delayMs },
      });
      sV2g.setBreakpoints([{ file: 'src/main.c', line: 25 }]);
      sV2g.step(5_000);
      const tx = sV2g.getPlcFrameLog().find((e) => e.direction === 'TX' && e.transport === 'TCP')!;
      sV2g.setBreakpoints([{ file: 'src/main.c', line: 30 }]);
      const stepRes = mode === 'over' ? sV2g.stepOver(50_000) : sV2g.stepInto(50_000);
      expect(stepRes.status).toBe('paused');
      expect(stepRes.stopReason).toBe('breakpoint');
      const rx = sV2g.getPlcFrameLog().find((e) => e.direction === 'RX' && e.transport === 'TCP');
      expect(rx?.cycle).toBe(tx.cycle + delayMs * CYCLES_PER_MS);
    }
  });

  it('delivers CAN-FD frames during cpuHung and keeps V2G-to-CAN tick ordering identical with/without breakpoints', () => {
    // 1. cpuHung path pumps peer schedules on exact lockstep cycles.
    const canInsns: number[] = [...encodeCan0AcceptAllSetup()];
    canInsns.push(addi(0, 0, 0));
    canInsns.push(jal(0, -4));
    const canElf = buildSyntheticElf(canInsns);
    const sHung = new SimulationSession();
    sHung.loadElf(canElf);
    sHung.applyTestbedStimulus({ vehicleCanBusEnabled: true });
    sHung.step(100);
    sHung.setCpuHang(true);
    sHung.step(210_000);
    expect(sHung.getCanFrameLog().some((e) => e.cycle === 20 * CYCLES_PER_MS)).toBe(true);

    // 2. POWER_DELIVERY_STOPPED with responseDelayMs === 0 emits identical BMS current on 20ms CAN frames.
    const stopInsns: number[] = [...encodeCan0AcceptAllSetup()];
    appendPlcConnectAndSend(stopInsns, [
      ...makeCurrentDemandHandshakePackets(),
      makePowerDeliveryStopPacket(),
    ]);
    const stopLoopPc = FLASH_BASE + stopInsns.length * 4;
    stopInsns.push(addi(0, 0, 0));
    stopInsns.push(jal(0, -4));
    const stopElf = buildSyntheticElf(stopInsns, [
      { address: FLASH_BASE, file: 'src/main.c', line: 1, column: 1, isStmt: true, endSequence: false },
      { address: stopLoopPc, file: 'src/main.c', line: 50, column: 1, isStmt: true, endSequence: false },
      { address: FLASH_BASE + 0x2000, file: 'src/main.c', line: 99, column: 1, isStmt: true, endSequence: false },
    ]);

    const runStop = (withBreakpoint: boolean) => {
      const s = new SimulationSession();
      s.loadElf(stopElf);
      s.applyTestbedStimulus({ seccV2gEnabled: true, vehicleCanBusEnabled: true });
      if (withBreakpoint) {
        s.setBreakpoints([{ file: 'src/main.c', line: 99 }]);
      }
      s.step(210_000);
      return {
        bmsCurrent: s.getVehicleCanState().bms.packCurrent01A,
        bmsFrames: s
          .getCanFrameLog()
          .filter((e) => e.id === 0x120)
          .map((e) => ({ cycle: e.cycle, dataBytes: e.dataBytes })),
      };
    };

    const withoutBp = runStop(false);
    const withBp = runStop(true);
    expect(withoutBp.bmsFrames.some((e) => e.cycle === 20 * CYCLES_PER_MS)).toBe(true);
    expect(withBp.bmsFrames).toEqual(withoutBp.bmsFrames);
    expect(withBp.bmsCurrent).toBe(withoutBp.bmsCurrent);
    // After 20ms in POWER_DELIVERY_STOPPED (2 x 10ms ticks of -25A each from 100A -> 50A = 500 x 0.1A).
    expect(withoutBp.bmsCurrent).toBe(500);
  });

  it('keeps getSnapshot() strictly pure without mutating BMS current, PLC RX queue, or V2G state', () => {
    const elf = buildPlcV2gSendSequenceProgram(makeCurrentDemandHandshakePackets());
    const session = new SimulationSession();
    session.loadElf(elf);
    session.applyTestbedStimulus({ seccV2gEnabled: true });

    // Advance into CURRENT_DEMAND with dcBusCurrentA === 100 while vehicleCanBus is disabled.
    const halted = session.step(10_000);
    expect(halted.status).toBe('halted');
    expect(session.getSeccV2gState().phase).toBe('CURRENT_DEMAND');
    expect(session.getSeccV2gState().dcBusCurrentA).toBe(100);

    // Re-enable vehicleCanBus (resets BMS packCurrent01A to 0).
    // Calling getSnapshot() must NOT pump SECC V2G or overwrite BMS current.
    session.applyTestbedStimulus({ vehicleCanBusEnabled: true });
    expect(session.getVehicleCanState().bms.packCurrent01A).toBe(0);

    const plcLogLenBefore = session.getPlcFrameLog().length;
    const canLogLenBefore = session.getCanFrameLog().length;
    const v2gStateBefore = session.getSeccV2gState();

    const snap1 = session.getSnapshot();
    const snap2 = session.getSnapshot();
    const snap3 = session.getSnapshot();

    expect(snap1.vehicleCanState?.bms.packCurrent01A).toBe(0);
    expect(snap2).toEqual(snap1);
    expect(snap3).toEqual(snap1);
    expect(session.getPlcFrameLog().length).toBe(plcLogLenBefore);
    expect(session.getCanFrameLog().length).toBe(canLogLenBefore);
    expect(session.getVehicleCanState().bms.packCurrent01A).toBe(0);
    expect(session.getSeccV2gState()).toEqual(v2gStateBefore);

    // Also verify repeated getSnapshot() while a delayed V2G TCP response is pending
    // leaves PLC RX queue and V2G responseCount untouched.
    const pendingSession = new SimulationSession();
    pendingSession.loadElf(buildPlcV2gSendProgram(makeSapReqPacket()));
    pendingSession.applyTestbedStimulus({
      seccV2gEnabled: true,
      seccV2gFaults: { responseDelayMs: 5 },
    });
    pendingSession.setBreakpoints([{ file: 'src/main.c', line: 20 }]);
    pendingSession.step(5_000);
    const pendingLogBefore = pendingSession.getPlcFrameLog().length;
    const pendingV2gBefore = pendingSession.getSeccV2gState();
    const pSnap1 = pendingSession.getSnapshot();
    const pSnap2 = pendingSession.getSnapshot();
    expect(pSnap2).toEqual(pSnap1);
    expect(pendingSession.getPlcFrameLog().length).toBe(pendingLogBefore);
    expect(pendingSession.getSeccV2gState()).toEqual(pendingV2gBefore);
  });
});

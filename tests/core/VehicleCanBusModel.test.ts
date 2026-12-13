import { describe, expect, it } from 'vitest';
import {
  VEHICLE_CAN_ID_BMS_STATUS,
  VEHICLE_CAN_ID_EVCC_BMS_CMD,
  VEHICLE_CAN_ID_EVCC_OBC_CMD,
  VEHICLE_CAN_ID_OBC_STATUS,
  VEHICLE_CAN_ID_VCU_STATUS,
  VehicleCanBusModel,
  decodeEvccBmsCmdFrame,
  decodeEvccObcCmdFrame,
  encodeBmsStatusFrame,
  encodeObcStatusFrame,
  encodeVcuStatusFrame,
} from '../../src/core/simulation/VehicleCanBusModel';
import { CYCLES_PER_MS, FLASH_BASE, SRAM_BASE } from '../../src/core/simulation/MemoryMap';
import { PeripheralBus } from '../../src/core/simulation/Peripherals';
import { Rv32imCore } from '../../src/core/simulation/Rv32imCore';

describe('VehicleCanBusModel (VCU/BMS/OBC DBC Matrix)', () => {
  it('encodes 0x110 VCU_Status with GearPos, ChargePermission, and Motorola BE VehicleSpeed_01kph', () => {
    const frame = encodeVcuStatusFrame({
      gearPos: 2, // N
      chargePermission: true,
      vehicleSpeed01Kph: 0x1234, // 466.0 km/h
    });

    expect(frame.id).toBe(VEHICLE_CAN_ID_VCU_STATUS);
    expect(frame.dlc).toBe(9); // 12B
    expect(frame.fdf).toBe(true);
    expect(frame.brs).toBe(true);
    // Byte[3]: bits[1:0] gearPos=2, bit[2] chargePermission=1 => 0b110 = 0x06
    expect(frame.data[3]).toBe(0x06);
    // Byte[4..5]: Motorola Big-Endian 0x1234 -> [0x12, 0x34]
    expect(frame.data[4]).toBe(0x12);
    expect(frame.data[5]).toBe(0x34);
  });

  it('encodes 0x120 BMS_Status with mixed Intel LE, Motorola BE, and -400.0A current offset', () => {
    const frame = encodeBmsStatusFrame({
      packVoltage01V: 3925, // 392.5 V -> 0x0F55 LE: [0x55, 0x0F]
      packCurrent01A: -150, // -15.0 A -> raw = -150 + 4000 = 3850 = 0x0F0A LE: [0x0A, 0x0F]
      targetVoltage01V: 4000, // 400.0 V -> 0x0FA0 BE: [0x0F, 0xA0]
      maxChargeCurrent01A: 320, // 32.0 A -> 0x0140 LE: [0x40, 0x01]
      dcRelayState: 1, // CLOSED
      bmsFault: true,
    });

    expect(frame.id).toBe(VEHICLE_CAN_ID_BMS_STATUS);
    expect(frame.dlc).toBe(10); // 16B
    // PackVoltage LE
    expect(frame.data[3]).toBe(0x55);
    expect(frame.data[4]).toBe(0x0f);
    // PackCurrent LE (-15.0A + 400.0A = 385.0A -> 3850 = 0x0F0A)
    expect(frame.data[5]).toBe(0x0a);
    expect(frame.data[6]).toBe(0x0f);
    // TargetVoltage BE (4000 = 0x0FA0)
    expect(frame.data[7]).toBe(0x0f);
    expect(frame.data[8]).toBe(0xa0);
    // MaxChargeCurrent LE (320 = 0x0140)
    expect(frame.data[9]).toBe(0x40);
    expect(frame.data[10]).toBe(0x01);
    // Byte[11]: dcRelayState=1 | (bmsFault=1 << 2) = 0x05
    expect(frame.data[11]).toBe(0x05);
  });

  it('encodes 0x130 OBC_Status with -40 C temperature offset and clamping boundaries', () => {
    const cold = encodeObcStatusFrame({
      obcState: 1,
      acPresentCurrent01A: 0,
      obcTempC: -40,
    });
    expect(cold.id).toBe(VEHICLE_CAN_ID_OBC_STATUS);
    expect(cold.dlc).toBe(9);
    expect(cold.data[6]).toBe(0); // -40 + 40 = 0

    const belowMin = encodeObcStatusFrame({
      obcState: 0,
      acPresentCurrent01A: 0,
      obcTempC: -60,
    });
    expect(belowMin.data[6]).toBe(0); // clamped to 0

    const hot = encodeObcStatusFrame({
      obcState: 3,
      acPresentCurrent01A: 325, // 32.5 A = 0x0145 LE
      obcTempC: 95, // 95 + 40 = 135
    });
    expect(hot.data[3]).toBe(3);
    expect(hot.data[4]).toBe(0x45);
    expect(hot.data[5]).toBe(0x01);
    expect(hot.data[6]).toBe(135);

    const aboveMax = encodeObcStatusFrame({
      obcState: 0,
      acPresentCurrent01A: 0,
      obcTempC: 250,
    });
    expect(aboveMax.data[6]).toBe(255); // clamped to 255 (+215 C)
  });

  it('decodes 0x210 EVCC_OBC_Cmd and 0x220 EVCC_BMS_Cmd accurately', () => {
    const obcBytes = new Uint8Array(12);
    obcBytes[3] = 0x01; // ObcEnable = 1
    obcBytes[4] = 0x40; // MaxAcCurrent_01A = 320 (0x0140 LE)
    obcBytes[5] = 0x01;
    const obcCmd = decodeEvccObcCmdFrame({
      id: VEHICLE_CAN_ID_EVCC_OBC_CMD,
      dlc: 9,
      fdf: true,
      brs: true,
      data: obcBytes,
    });
    expect(obcCmd).toEqual({
      obcEnable: true,
      maxAcCurrent01A: 320,
    });

    const bmsBytes = new Uint8Array(12);
    bmsBytes[3] = 0x05; // ChargeMode=1 (AC) | DcRelayReq=1 (bit2)
    bmsBytes[4] = 0x0f; // EvseMaxVoltage_01V = 4000 (0x0FA0 BE)
    bmsBytes[5] = 0xa0;
    bmsBytes[6] = 0x90; // EvseMaxCurrent_01A = 400 (0x0190 LE)
    bmsBytes[7] = 0x01;
    bmsBytes[8] = 0xf4; // EvsePresentV_01V = 500 (0x01F4 LE)
    bmsBytes[9] = 0x01;
    const bmsCmd = decodeEvccBmsCmdFrame({
      id: VEHICLE_CAN_ID_EVCC_BMS_CMD,
      dlc: 9,
      fdf: true,
      brs: true,
      data: bmsBytes,
    });
    expect(bmsCmd).toEqual({
      chargeMode: 1,
      dcRelayReq: true,
      evseMaxVoltage01V: 4000,
      evseMaxCurrent01A: 400,
      evsePresentV01V: 500,
    });
  });

  it('schedules 0x110/0x120 every 20 ms and 0x130 every 50 ms deterministically', () => {
    const bus = new VehicleCanBusModel();
    const emitted: Array<{ cycle: number; id: number }> = [];
    const emit = (cycle: number) => {
      for (const frame of bus.collectDueTxFrames(cycle)) {
        emitted.push({ cycle, id: frame.id });
      }
    };

    emit(0);
    emit(19 * CYCLES_PER_MS);
    emit(20 * CYCLES_PER_MS);
    emit(40 * CYCLES_PER_MS);
    emit(50 * CYCLES_PER_MS);

    expect(emitted).toEqual([
      { cycle: 0, id: VEHICLE_CAN_ID_VCU_STATUS },
      { cycle: 0, id: VEHICLE_CAN_ID_BMS_STATUS },
      { cycle: 0, id: VEHICLE_CAN_ID_OBC_STATUS },
      { cycle: 20 * CYCLES_PER_MS, id: VEHICLE_CAN_ID_VCU_STATUS },
      { cycle: 20 * CYCLES_PER_MS, id: VEHICLE_CAN_ID_BMS_STATUS },
      { cycle: 40 * CYCLES_PER_MS, id: VEHICLE_CAN_ID_VCU_STATUS },
      { cycle: 40 * CYCLES_PER_MS, id: VEHICLE_CAN_ID_BMS_STATUS },
      { cycle: 50 * CYCLES_PER_MS, id: VEHICLE_CAN_ID_OBC_STATUS },
    ]);
  });

  it('triggers unaligned_access HardFault on Rv32imCore when strictAlignment is enabled', () => {
    const core = new Rv32imCore(new PeripheralBus());
    core.setStrictAlignment(true);
    // Program:
    // lui x1, 0x20000  (x1 = SRAM_BASE)
    // addi x1, x1, 1   (x1 = SRAM_BASE + 1, unaligned!)
    // lw x2, 0(x1)     (unaligned 32-bit load -> HardFault!)
    const program = new Uint32Array([
      0x200000b7, // lui x1, 0x20000
      0x00108093, // addi x1, x1, 1
      0x0000a103, // lw x2, 0(x1)
      0x00100073, // ebreak
    ]);
    core.loadSegment(FLASH_BASE, new Uint8Array(program.buffer));
    core.reset(FLASH_BASE);
    const res = core.step(10);
    expect(res.status).toBe('fault');
    const fault = core.getFaultState();
    expect(fault?.kind).toBe('unaligned_access');
    expect(fault?.faultAddress).toBe(SRAM_BASE + 1);
  });
});

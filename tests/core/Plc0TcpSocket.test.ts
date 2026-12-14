import { describe, expect, it } from 'vitest';
import {
  PLC0_BASE,
  PLC0_CR_EN,
  PLC0_CR_OFFSET,
  PLC0_SR_OFFSET,
  PLC0_SR_TCP_CONN,
  PLC0_SR_TCP_RXNE,
  PLC0_TCP_CMD_CLOSE,
  PLC0_TCP_CMD_CONNECT,
  PLC0_TCP_CMD_OFFSET,
  PLC0_TCP_CMD_SEND,
  PLC0_TCP_PEER_IP0_OFFSET,
  PLC0_TCP_PEER_PORT_OFFSET,
  PLC0_TCP_RX_FIFO_OFFSET,
  PLC0_TCP_RX_LEN_OFFSET,
  PLC0_TCP_TX_FIFO_OFFSET,
  PLC0_TCP_TX_LEN_OFFSET,
} from '../../src/core/simulation/MemoryMap';
import { PeripheralBus } from '../../src/core/simulation/Peripherals';
import { BUILD_STAGE_2_OVERLAY_FILES } from '../../src/core/starter/systemOverlay';

describe('PLC0 TCP Socket Registers', () => {
  it('exposes TCP_TX_LEN, TCP_TX_FIFO, TCP_RX_LEN, TCP_RX_FIFO and TCP_CMD constants in <mcu.h>', () => {
    const mcuH = BUILD_STAGE_2_OVERLAY_FILES['system/include/mcu.h']!;
    expect(mcuH).toContain('TCP_TX_LEN;');
    expect(mcuH).toContain('TCP_TX_FIFO;');
    expect(mcuH).toContain('TCP_RX_LEN;');
    expect(mcuH).toContain('TCP_RX_FIFO;');
    expect(mcuH).toContain('#define PLC0_TCP_CMD_CONNECT');
    expect(mcuH).toContain('#define PLC0_TCP_CMD_SEND');
    expect(mcuH).toContain('#define PLC0_TCP_CMD_CLOSE');
  });

  it('connects, sends TCP payload, receives TCP payload, and closes cleanly', () => {
    const bus = new PeripheralBus();
    bus.write32(PLC0_BASE + PLC0_CR_OFFSET, PLC0_CR_EN);
    bus.setPlcLinkUp(true);

    const txPayloads: Uint8Array[] = [];
    let connectedPeer: { ip: number[]; port: number } | null = null;
    let closedCount = 0;

    bus.setOnPlcTcpConnect((ip, port) => {
      connectedPeer = { ip: [...ip], port };
    });
    bus.setOnPlcTcpTxPayload((payload) => {
      txPayloads.push(new Uint8Array(payload));
    });
    bus.setOnPlcTcpClose(() => {
      closedCount += 1;
    });

    // Configure peer IPv6 and port 15118
    bus.write32(PLC0_BASE + PLC0_TCP_PEER_IP0_OFFSET, 0xfe800000);
    bus.write32(PLC0_BASE + PLC0_TCP_PEER_IP0_OFFSET + 4, 0x00000000);
    bus.write32(PLC0_BASE + PLC0_TCP_PEER_IP0_OFFSET + 8, 0x025056ff);
    bus.write32(PLC0_BASE + PLC0_TCP_PEER_IP0_OFFSET + 12, 0xfe151182);
    bus.write32(PLC0_BASE + PLC0_TCP_PEER_PORT_OFFSET, 15118);

    // Connect
    bus.write32(PLC0_BASE + PLC0_TCP_CMD_OFFSET, PLC0_TCP_CMD_CONNECT);
    expect(bus.read32(PLC0_BASE + PLC0_SR_OFFSET).value & PLC0_SR_TCP_CONN).toBe(PLC0_SR_TCP_CONN);
    expect(connectedPeer).toEqual({
      ip: [0xfe800000, 0x00000000, 0x025056ff, 0xfe151182],
      port: 15118,
    });

    // Send 10-byte payload (3 words, LSB first)
    const msg = new Uint8Array([0x01, 0xfe, 0x80, 0x01, 0x00, 0x00, 0x00, 0x02, 0xaa, 0xbb]);
    bus.write32(PLC0_BASE + PLC0_TCP_TX_LEN_OFFSET, msg.length);
    for (let i = 0; i < msg.length; i += 4) {
      const w =
        ((msg[i] ?? 0) |
          ((msg[i + 1] ?? 0) << 8) |
          ((msg[i + 2] ?? 0) << 16) |
          ((msg[i + 3] ?? 0) << 24)) >>>
        0;
      bus.write32(PLC0_BASE + PLC0_TCP_TX_FIFO_OFFSET, w);
    }
    bus.write32(PLC0_BASE + PLC0_TCP_CMD_OFFSET, PLC0_TCP_CMD_SEND);
    expect(txPayloads).toHaveLength(1);
    expect(Array.from(txPayloads[0]!)).toEqual(Array.from(msg));

    // Receive 6-byte payload
    const rxMsg = new Uint8Array([0x01, 0xfe, 0x80, 0x01, 0x11, 0x22]);
    expect(bus.injectPlcTcpRxPayload(rxMsg)).toBe(true);
    expect(bus.read32(PLC0_BASE + PLC0_SR_OFFSET).value & PLC0_SR_TCP_RXNE).toBe(PLC0_SR_TCP_RXNE);
    expect(bus.read32(PLC0_BASE + PLC0_TCP_RX_LEN_OFFSET).value).toBe(6);

    const readBytes: number[] = [];
    const wordCount = Math.ceil(6 / 4);
    for (let i = 0; i < wordCount; i += 1) {
      const w = bus.read32(PLC0_BASE + PLC0_TCP_RX_FIFO_OFFSET).value;
      readBytes.push(w & 0xff, (w >>> 8) & 0xff, (w >>> 16) & 0xff, (w >>> 24) & 0xff);
    }
    expect(readBytes.slice(0, 6)).toEqual(Array.from(rxMsg));
    expect(bus.read32(PLC0_BASE + PLC0_SR_OFFSET).value & PLC0_SR_TCP_RXNE).toBe(0);

    // Close
    bus.write32(PLC0_BASE + PLC0_TCP_CMD_OFFSET, PLC0_TCP_CMD_CLOSE);
    expect(bus.read32(PLC0_BASE + PLC0_SR_OFFSET).value & PLC0_SR_TCP_CONN).toBe(0);
    expect(closedCount).toBe(1);
  });

  it('drops TCP connection when link goes down', () => {
    const bus = new PeripheralBus();
    bus.write32(PLC0_BASE + PLC0_CR_OFFSET, PLC0_CR_EN);
    bus.setPlcLinkUp(true);
    bus.write32(PLC0_BASE + PLC0_TCP_PEER_PORT_OFFSET, 15118);
    bus.write32(PLC0_BASE + PLC0_TCP_CMD_OFFSET, PLC0_TCP_CMD_CONNECT);
    expect(bus.read32(PLC0_BASE + PLC0_SR_OFFSET).value & PLC0_SR_TCP_CONN).toBe(PLC0_SR_TCP_CONN);

    bus.setPlcLinkUp(false);
    expect(bus.read32(PLC0_BASE + PLC0_SR_OFFSET).value & PLC0_SR_TCP_CONN).toBe(0);
  });
});

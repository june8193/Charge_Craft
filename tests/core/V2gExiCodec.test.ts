import { describe, expect, it } from 'vitest';
import { createDefaultBuildConfiguration, createDefaultMakefile } from '../../src/core/build/BuildConfig';
import { BuildEngine } from '../../src/core/build/BuildEngine';
import { SimulationSession } from '../../src/core/simulation/SimulationSession';
import {
  getPublicSystemHeadersForStage,
  getSystemOverlayFilesForStage,
} from '../../src/core/starter/systemOverlay';
import { WorkspaceVfs } from '../../src/core/vfs/WorkspaceVfs';
import { NativeCompilerToolchain } from '../../src/main/CompilerToolchain';

describe('<v2g_exi.h> Read-only System EXI Codec', () => {
  it('exposes system/include/v2g_exi.h starting at stage 7-2', () => {
    expect(getPublicSystemHeadersForStage('7-1')['system/include/v2g_exi.h']).toBeUndefined();
    expect(getPublicSystemHeadersForStage('7-2')['system/include/v2g_exi.h']).toBeDefined();
    expect(getPublicSystemHeadersForStage('ch7-cert')['system/include/v2g_exi.h']).toBeDefined();
  });

  it('compiles with clang and round-trips all 6 ISO 15118-2 EIM messages', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const mainC = `#include <stdint.h>
#include <mcu.h>
#include <v2g_exi.h>

static void uart_put_hex(uint8_t b) {
  const char hex[] = "0123456789ABCDEF";
  while ((UART0->SR & 1u) == 0u) {}
  UART0->TXDR = (uint8_t)hex[(b >> 4) & 0xFu];
  while ((UART0->SR & 1u) == 0u) {}
  UART0->TXDR = (uint8_t)hex[b & 0xFu];
}

static void uart_puts(const char *s) {
  while (*s != '\\0') {
    while ((UART0->SR & 1u) == 0u) {}
    UART0->TXDR = (uint8_t)*s++;
  }
}

int main(void) {
  uint8_t buf[128];
  int len;
  uint8_t mtype = 0;

  v2g_supported_app_protocol_req_t sap_req = {1u, 2u, 0u, 1u, 1u};
  len = v2g_exi_encode_supported_app_protocol_req(&sap_req, buf, sizeof(buf));
  v2g_supported_app_protocol_req_t sap_dec;
  if (len <= 0 || v2g_exi_decode_msg_type(buf, (uint32_t)len, &mtype) != 0 ||
      mtype != V2G_MSG_SUPPORTED_APP_PROTOCOL_REQ ||
      v2g_exi_decode_supported_app_protocol_req(buf, (uint32_t)len, &sap_dec) != 0 ||
      sap_dec.version_major != 2u || sap_dec.schema_id != 1u) {
    uart_puts("FAIL_SAP");
    return 0;
  }

  v2g_session_setup_req_t ss_req = {{0x02u, 0xCCu, 0x00u, 0x00u, 0x00u, 0x01u}};
  len = v2g_exi_encode_session_setup_req(&ss_req, buf, sizeof(buf));
  v2g_session_setup_req_t ss_dec;
  if (len <= 0 || v2g_exi_decode_session_setup_req(buf, (uint32_t)len, &ss_dec) != 0 ||
      ss_dec.evcc_id[1] != 0xCCu || ss_dec.evcc_id[5] != 0x01u) {
    uart_puts("FAIL_SS");
    return 0;
  }

  uint8_t sid[8] = {0x15u, 0x11u, 0x82u, 0x00u, 0x00u, 0x00u, 0x00u, 0x01u};
  v2g_service_discovery_req_t sd_req;
  for (int i = 0; i < 8; i++) sd_req.session_id[i] = sid[i];
  sd_req.service_scope_present = 0u;
  sd_req.service_category = 0u;
  len = v2g_exi_encode_service_discovery_req(&sd_req, buf, sizeof(buf));
  v2g_service_discovery_req_t sd_dec;
  if (len <= 0 || v2g_exi_decode_service_discovery_req(buf, (uint32_t)len, &sd_dec) != 0 ||
      sd_dec.session_id[0] != 0x15u || sd_dec.session_id[7] != 0x01u) {
    uart_puts("FAIL_SD");
    return 0;
  }

  v2g_payment_service_selection_req_t pss_req;
  for (int i = 0; i < 8; i++) pss_req.session_id[i] = sid[i];
  pss_req.selected_payment_option = V2G_PAYMENT_EIM;
  pss_req.selected_service_id = 1u;
  len = v2g_exi_encode_payment_service_selection_req(&pss_req, buf, sizeof(buf));
  v2g_payment_service_selection_req_t pss_dec;
  if (len <= 0 || v2g_exi_decode_payment_service_selection_req(buf, (uint32_t)len, &pss_dec) != 0 ||
      pss_dec.selected_payment_option != V2G_PAYMENT_EIM || pss_dec.selected_service_id != 1u) {
    uart_puts("FAIL_PSS");
    return 0;
  }

  v2g_authorization_req_t auth_req;
  for (int i = 0; i < 8; i++) auth_req.session_id[i] = sid[i];
  auth_req.gen_challenge_present = 0u;
  len = v2g_exi_encode_authorization_req(&auth_req, buf, sizeof(buf));
  v2g_authorization_req_t auth_dec;
  if (len <= 0 || v2g_exi_decode_authorization_req(buf, (uint32_t)len, &auth_dec) != 0 ||
      auth_dec.session_id[2] != 0x82u) {
    uart_puts("FAIL_AUTH");
    return 0;
  }

  v2g_charge_parameter_discovery_req_t cpd_req;
  for (int i = 0; i < 8; i++) cpd_req.session_id[i] = sid[i];
  cpd_req.requested_energy_transfer_mode = V2G_ETM_DC_EXTENDED;
  cpd_req.ev_max_voltage_v = 500u;
  cpd_req.ev_max_current_a = 125u;
  cpd_req.ev_max_power_kw = 60u;
  len = v2g_exi_encode_charge_parameter_discovery_req(&cpd_req, buf, sizeof(buf));
  v2g_charge_parameter_discovery_req_t cpd_dec;
  if (len <= 0 || v2g_exi_decode_charge_parameter_discovery_req(buf, (uint32_t)len, &cpd_dec) != 0 ||
      cpd_dec.ev_max_voltage_v != 500u || cpd_dec.ev_max_current_a != 125u ||
      cpd_dec.requested_energy_transfer_mode != V2G_ETM_DC_EXTENDED) {
    uart_puts("FAIL_CPD");
    return 0;
  }

  uart_puts("EXI_OK");
  uart_put_hex((uint8_t)len);
  return 0;
}
`;

    const buildConfig = createDefaultBuildConfiguration();
    const vfs = new WorkspaceVfs({
      overlayFiles: getSystemOverlayFilesForStage('7-2'),
      playerFiles: [
        { path: 'src/main.c', content: mainC, mtimeSeq: 1 },
        { path: 'Makefile', content: createDefaultMakefile(buildConfig), mtimeSeq: 1 },
      ],
    });

    const build = await engine.buildVerify(vfs, '7-2', buildConfig);
    expect(build.ok, build.ok ? '' : build.rawLog).toBe(true);
    if (!build.ok) return;

    const session = new SimulationSession();
    session.loadElf(build.elf);
    session.step(50000);
    expect(session.getUartOutput()).toMatch(/^EXI_OK/);
  }, 30_000);
});

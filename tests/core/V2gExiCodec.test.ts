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

  it('compiles with clang and round-trips all 6 DC power-phase EXI messages', async () => {
    const engine = new BuildEngine(new NativeCompilerToolchain());
    const mainC = `#include <stdint.h>
#include <mcu.h>
#include <v2g_exi.h>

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
  uint8_t sid[8] = {0x15u, 0x11u, 0x82u, 0x00u, 0x00u, 0x00u, 0x00u, 0x01u};

  v2g_cable_check_req_t cc_req;
  for (int i = 0; i < 8; i++) cc_req.session_id[i] = sid[i];
  cc_req.dc_ev_ready = 1u;
  cc_req.dc_ev_error_code = 0u;
  cc_req.ev_soc = 35u;
  len = v2g_exi_encode_cable_check_req(&cc_req, buf, sizeof(buf));
  v2g_cable_check_req_t cc_req_dec;
  if (len <= 0 || v2g_exi_decode_msg_type(buf, (uint32_t)len, &mtype) != 0 ||
      mtype != V2G_MSG_CABLE_CHECK_REQ ||
      v2g_exi_decode_cable_check_req(buf, (uint32_t)len, &cc_req_dec) != 0 ||
      cc_req_dec.dc_ev_ready != 1u || cc_req_dec.ev_soc != 35u) {
    uart_puts("FAIL_CC_REQ");
    return 0;
  }

  v2g_cable_check_res_t cc_res;
  for (int i = 0; i < 8; i++) cc_res.session_id[i] = sid[i];
  cc_res.response_code = V2G_RC_OK;
  cc_res.evse_processing = V2G_PROC_ONGOING;
  cc_res.evse_isolation_status = V2G_ISOLATION_VALID;
  cc_res.evse_status_code = V2G_EVSE_STATUS_ISOLATION_MONITORING;
  len = v2g_exi_encode_cable_check_res(&cc_res, buf, sizeof(buf));
  v2g_cable_check_res_t cc_res_dec;
  if (len <= 0 || v2g_exi_decode_cable_check_res(buf, (uint32_t)len, &cc_res_dec) != 0 ||
      cc_res_dec.evse_processing != V2G_PROC_ONGOING ||
      cc_res_dec.evse_isolation_status != V2G_ISOLATION_VALID) {
    uart_puts("FAIL_CC_RES");
    return 0;
  }

  v2g_pre_charge_req_t pc_req;
  for (int i = 0; i < 8; i++) pc_req.session_id[i] = sid[i];
  pc_req.dc_ev_ready = 1u;
  pc_req.dc_ev_error_code = 0u;
  pc_req.ev_soc = 35u;
  pc_req.ev_target_voltage_v = 400u;
  pc_req.ev_target_current_a = 1u;
  len = v2g_exi_encode_pre_charge_req(&pc_req, buf, sizeof(buf));
  v2g_pre_charge_req_t pc_req_dec;
  if (len <= 0 || v2g_exi_decode_pre_charge_req(buf, (uint32_t)len, &pc_req_dec) != 0 ||
      pc_req_dec.ev_target_voltage_v != 400u || pc_req_dec.ev_target_current_a != 1u) {
    uart_puts("FAIL_PC_REQ");
    return 0;
  }

  v2g_pre_charge_res_t pc_res;
  for (int i = 0; i < 8; i++) pc_res.session_id[i] = sid[i];
  pc_res.response_code = V2G_RC_OK;
  pc_res.evse_isolation_status = V2G_ISOLATION_VALID;
  pc_res.evse_status_code = V2G_EVSE_STATUS_READY;
  pc_res.evse_present_voltage_v = 395u;
  len = v2g_exi_encode_pre_charge_res(&pc_res, buf, sizeof(buf));
  v2g_pre_charge_res_t pc_res_dec;
  if (len <= 0 || v2g_exi_decode_pre_charge_res(buf, (uint32_t)len, &pc_res_dec) != 0 ||
      pc_res_dec.evse_present_voltage_v != 395u) {
    uart_puts("FAIL_PC_RES");
    return 0;
  }

  v2g_power_delivery_req_t pd_req;
  for (int i = 0; i < 8; i++) pd_req.session_id[i] = sid[i];
  pd_req.charge_progress = V2G_CHARGE_PROGRESS_START;
  pd_req.dc_ev_ready = 1u;
  pd_req.dc_ev_error_code = 0u;
  pd_req.ev_soc = 36u;
  len = v2g_exi_encode_power_delivery_req(&pd_req, buf, sizeof(buf));
  v2g_power_delivery_req_t pd_req_dec;
  if (len <= 0 || v2g_exi_decode_power_delivery_req(buf, (uint32_t)len, &pd_req_dec) != 0 ||
      pd_req_dec.charge_progress != V2G_CHARGE_PROGRESS_START) {
    uart_puts("FAIL_PD_REQ");
    return 0;
  }

  v2g_power_delivery_res_t pd_res;
  for (int i = 0; i < 8; i++) pd_res.session_id[i] = sid[i];
  pd_res.response_code = V2G_RC_OK;
  pd_res.evse_isolation_status = V2G_ISOLATION_VALID;
  pd_res.evse_status_code = V2G_EVSE_STATUS_READY;
  len = v2g_exi_encode_power_delivery_res(&pd_res, buf, sizeof(buf));
  v2g_power_delivery_res_t pd_res_dec;
  if (len <= 0 || v2g_exi_decode_power_delivery_res(buf, (uint32_t)len, &pd_res_dec) != 0 ||
      pd_res_dec.response_code != V2G_RC_OK) {
    uart_puts("FAIL_PD_RES");
    return 0;
  }

  v2g_current_demand_req_t cd_req;
  for (int i = 0; i < 8; i++) cd_req.session_id[i] = sid[i];
  cd_req.dc_ev_ready = 1u;
  cd_req.dc_ev_error_code = 0u;
  cd_req.ev_soc = 50u;
  cd_req.ev_target_voltage_v = 410u;
  cd_req.ev_target_current_a = 100u;
  cd_req.ev_max_voltage_limit_v = 500u;
  cd_req.ev_max_current_limit_a = 125u;
  cd_req.charging_complete = 0u;
  len = v2g_exi_encode_current_demand_req(&cd_req, buf, sizeof(buf));
  v2g_current_demand_req_t cd_req_dec;
  if (len <= 0 || v2g_exi_decode_current_demand_req(buf, (uint32_t)len, &cd_req_dec) != 0 ||
      cd_req_dec.ev_target_voltage_v != 410u || cd_req_dec.ev_target_current_a != 100u ||
      cd_req_dec.ev_max_current_limit_a != 125u) {
    uart_puts("FAIL_CD_REQ");
    return 0;
  }

  v2g_current_demand_res_t cd_res;
  for (int i = 0; i < 8; i++) cd_res.session_id[i] = sid[i];
  cd_res.response_code = V2G_RC_OK;
  cd_res.evse_isolation_status = V2G_ISOLATION_VALID;
  cd_res.evse_status_code = V2G_EVSE_STATUS_READY;
  cd_res.evse_present_voltage_v = 410u;
  cd_res.evse_present_current_a = 98u;
  cd_res.evse_current_limit_achieved = 0u;
  cd_res.evse_voltage_limit_achieved = 0u;
  cd_res.evse_power_limit_achieved = 0u;
  len = v2g_exi_encode_current_demand_res(&cd_res, buf, sizeof(buf));
  v2g_current_demand_res_t cd_res_dec;
  if (len <= 0 || v2g_exi_decode_current_demand_res(buf, (uint32_t)len, &cd_res_dec) != 0 ||
      cd_res_dec.evse_present_voltage_v != 410u || cd_res_dec.evse_present_current_a != 98u) {
    uart_puts("FAIL_CD_RES");
    return 0;
  }

  v2g_welding_detection_req_t wd_req;
  for (int i = 0; i < 8; i++) wd_req.session_id[i] = sid[i];
  wd_req.dc_ev_ready = 0u;
  wd_req.dc_ev_error_code = 0u;
  wd_req.ev_soc = 80u;
  len = v2g_exi_encode_welding_detection_req(&wd_req, buf, sizeof(buf));
  v2g_welding_detection_req_t wd_req_dec;
  if (len <= 0 || v2g_exi_decode_welding_detection_req(buf, (uint32_t)len, &wd_req_dec) != 0 ||
      wd_req_dec.ev_soc != 80u) {
    uart_puts("FAIL_WD_REQ");
    return 0;
  }

  v2g_welding_detection_res_t wd_res;
  for (int i = 0; i < 8; i++) wd_res.session_id[i] = sid[i];
  wd_res.response_code = V2G_RC_OK;
  wd_res.evse_isolation_status = V2G_ISOLATION_VALID;
  wd_res.evse_status_code = V2G_EVSE_STATUS_SHUTDOWN;
  wd_res.evse_present_voltage_v = 12u;
  len = v2g_exi_encode_welding_detection_res(&wd_res, buf, sizeof(buf));
  v2g_welding_detection_res_t wd_res_dec;
  if (len <= 0 || v2g_exi_decode_welding_detection_res(buf, (uint32_t)len, &wd_res_dec) != 0 ||
      wd_res_dec.evse_present_voltage_v != 12u) {
    uart_puts("FAIL_WD_RES");
    return 0;
  }

  v2g_session_stop_req_t st_req;
  for (int i = 0; i < 8; i++) st_req.session_id[i] = sid[i];
  st_req.charging_session = V2G_SESSION_TERMINATE;
  len = v2g_exi_encode_session_stop_req(&st_req, buf, sizeof(buf));
  v2g_session_stop_req_t st_req_dec;
  if (len <= 0 || v2g_exi_decode_session_stop_req(buf, (uint32_t)len, &st_req_dec) != 0 ||
      st_req_dec.charging_session != V2G_SESSION_TERMINATE) {
    uart_puts("FAIL_ST_REQ");
    return 0;
  }

  v2g_session_stop_res_t st_res;
  for (int i = 0; i < 8; i++) st_res.session_id[i] = sid[i];
  st_res.response_code = V2G_RC_OK;
  len = v2g_exi_encode_session_stop_res(&st_res, buf, sizeof(buf));
  v2g_session_stop_res_t st_res_dec;
  if (len <= 0 || v2g_exi_decode_session_stop_res(buf, (uint32_t)len, &st_res_dec) != 0 ||
      st_res_dec.response_code != V2G_RC_OK) {
    uart_puts("FAIL_ST_RES");
    return 0;
  }

  uart_puts("DC_EXI_OK");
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
    expect(session.getUartOutput()).toBe('DC_EXI_OK');
  }, 30_000);
});

// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { WorkbenchShell } from '../../src/renderer/workbench/WorkbenchShell';
import { createInMemoryWorkspaceBridge } from '../../src/main/workspaceService';

describe('Floating Datasheet, Mission Briefing, 3-Tier Hints, Tech Tree & Deep-Link', () => {
  it('toggles floating Datasheet, persists open state across remount, displays 3 tabs, memory map, GPIO bitfields, locked TOC, and keyword search', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const { unmount } = render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('floating-main-editor')).toBeInTheDocument();
    });

    expect(screen.queryByTestId('floating-datasheet')).not.toBeInTheDocument();

    // Open Docs & Help from bottom launcher bar
    fireEvent.click(screen.getByRole('button', { name: 'Docs & Help' }));
    const datasheetWin = await screen.findByTestId('floating-datasheet');
    expect(datasheetWin).toBeInTheDocument();
    expect(datasheetWin).toHaveTextContent('Docs & Reference Manual');

    // 4 main tabs
    expect(screen.getByRole('tab', { name: 'Virtual MCU Datasheet' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'IEC 61851-1 & Testbed Spec' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'C & Build Guide' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Concepts & Help' })).toBeInTheDocument();

    // Locked TOC entries visible with lock icon
    expect(screen.getByText(/UART0/i)).toBeInTheDocument();

    // Memory map addresses visible in default section
    expect(screen.getByText('0x0800_0000')).toBeInTheDocument();
    expect(screen.getByText('0x2000_0000')).toBeInTheDocument();
    expect(screen.getByText('0x4000_0000')).toBeInTheDocument();

    // Keyword search for BSRR jumps/filters to GPIO section and renders 32-bit bitfield table
    const searchInput = screen.getByPlaceholderText(/키워드·레지스터 검색/i);
    fireEvent.change(searchInput, { target: { value: 'BSRR' } });
    fireEvent.click(screen.getByRole('button', { name: /3\. GPIO/i }));

    expect(screen.getByText(/0x4000_100C/)).toBeInTheDocument();
    expect(screen.getByText('15:0')).toBeInTheDocument();
    expect(screen.getByText('31:16')).toBeInTheDocument();
    expect(screen.getAllByText(/CONTACTOR_COIL/i).length).toBeGreaterThanOrEqual(1);

    // Persists open state across remount
    unmount();
    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('floating-datasheet')).toBeInTheDocument();
    });

    // Close button hides Docs & Reference Manual
    fireEvent.click(screen.getByRole('button', { name: /Close Docs & Help/i }));
    expect(screen.queryByTestId('floating-datasheet')).not.toBeInTheDocument();
  });

  it('shows stage 1-1 mission briefing as floating window, checklist, independent toggleable hints, and 5-chapter Tech Tree overlay', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    render(<WorkbenchShell bridge={bridge} />);

    const briefingWin = await screen.findByTestId('mission-briefing-panel');
    expect(briefingWin).toBeInTheDocument();

    expect(briefingWin).toHaveTextContent('1-1. 비트와 LED');
    expect(briefingWin).toHaveTextContent(/gpio_init_outputs\(\)/i);
    expect(briefingWin).not.toHaveTextContent('무패널티 3단계 힌트');
    expect(screen.getByText('힌트')).toBeInTheDocument();

    // Independent toggle: open hint 1 -> re-click collapses it
    const hint1Btn = screen.getByRole('button', { name: /힌트 1단계/i });
    expect(hint1Btn).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(hint1Btn);
    expect(hint1Btn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('hint-card-1')).toHaveTextContent(/DIR\(\+0x00\)/i);

    // Tier 1 deep-link opens Datasheet to GPIO
    fireEvent.click(screen.getByRole('button', { name: /해당 매뉴얼 열기/i }));
    expect(await screen.findByTestId('floating-datasheet')).toBeInTheDocument();
    expect(screen.getByText(/0x4000_100C/)).toBeInTheDocument();

    // Re-clicking hint 1 collapses hint-card-1
    fireEvent.click(hint1Btn);
    expect(hint1Btn).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('hint-card-1')).not.toBeInTheDocument();

    // Opening hint 2 only shows hint-card-2 without hint-card-1
    const hint2Btn = screen.getByRole('button', { name: /힌트 2단계/i });
    fireEvent.click(hint2Btn);
    expect(screen.queryByTestId('hint-card-1')).not.toBeInTheDocument();
    expect(screen.getByTestId('hint-card-2').textContent).toMatch(/DIR|BSRR/);

    // Clicking hint card header collapses it
    fireEvent.click(screen.getByTestId('hint-card-header-2'));
    expect(screen.queryByTestId('hint-card-2')).not.toBeInTheDocument();

    // Opening hint 2 & 3, then clicking '모두 접기' collapses all
    fireEvent.click(hint2Btn);
    fireEvent.click(screen.getByRole('button', { name: /힌트 3단계/i }));
    expect(screen.getByTestId('hint-card-2')).toBeInTheDocument();
    expect(screen.getByTestId('hint-card-3').textContent).toMatch(/의사코드/);
    fireEvent.click(screen.getByRole('button', { name: '모두 접기' }));
    expect(screen.queryByTestId('hint-card-2')).not.toBeInTheDocument();
    expect(screen.queryByTestId('hint-card-3')).not.toBeInTheDocument();

    // Floating window minimize/restore via bottom launcher & maximize
    fireEvent.click(screen.getByRole('button', { name: /Maximize Briefing/i }));
    expect(screen.getByTestId('mission-briefing-panel')).toHaveAttribute('data-maximized', 'true');

    fireEvent.click(screen.getByRole('button', { name: /Minimize Briefing/i }));
    expect(screen.queryByTestId('mission-briefing-panel')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Briefing$/i }));
    expect(await screen.findByTestId('mission-briefing-panel')).toBeInTheDocument();

    // Switch to [3. Tech Tree & Cert] overlay
    fireEvent.click(screen.getByRole('button', { name: /3\. Tech Tree & Cert/i }));
    const techTree = await screen.findByTestId('tech-tree-overlay');
    expect(techTree).toBeInTheDocument();
    expect(screen.getByText(/Chapter 1\./i)).toBeInTheDocument();
    expect(screen.getByText(/Chapter 5\./i)).toBeInTheDocument();
    expect(screen.getByText(/Final EVSE Cert/i)).toBeInTheDocument();
  });

  it('opens floating Datasheet to the referenced manual section when clicking a diagnostic card deep-link', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    vi.spyOn(bridge, 'buildProject').mockResolvedValue({
      ok: false,
      failedStage: 'preprocess',
      rawLog: 'src/main.c:1:10: fatal error: \'mcu.h\' file not found',
      diagnostics: [
        {
          stage: 'preprocess',
          stageLabel: '전처리',
          severity: 'error',
          message: "'mcu.h' file not found",
          explanation: 'mcu.h 헤더는 스테이지 1-3에서 해금됩니다.',
          file: 'src/main.c',
          line: 1,
          column: 10,
          manualSectionId: 'mcu-gpio',
        },
      ],
    });

    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('floating-main-editor')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /^Build$/i }));
    const manualLink = await screen.findByTestId('diagnostic-manual-link-0');
    fireEvent.click(manualLink);

    expect(await screen.findByTestId('floating-datasheet')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /3\. GPIO — 범용 입출력/i })).toBeInTheDocument();
    expect(screen.getByText(/0x4000_100C/)).toBeInTheDocument();
  });

  it('shows hover tooltip preview for MMIO register symbols in the editor and jumps to Datasheet section on click', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const initial = await bridge.loadWorkspace({ width: 1280, height: 800 });
    await bridge.saveWorkspace({
      playerFiles: [
        {
          path: 'src/main.c',
          content: 'void test_fn(void) {\n  GPIO->BSRR = 1u;\n  EXTI->SR = 1u;\n}\n',
          mtimeSeq: 1,
        },
      ],
      stageProgress: {
        ...initial.stageProgress,
        '1-1': { status: 'cleared' },
        '4-2': { status: 'not_started' },
      },
      layout: {
        ...initial.layout,
        activeStageId: '4-2',
      },
    });

    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('codemirror-editor')).toBeInTheDocument();
    });

    expect(screen.queryByTestId('floating-datasheet')).not.toBeInTheDocument();

    const editorHost = screen.getByTestId('codemirror-editor');
    const targetNode = Array.from(editorHost.querySelectorAll('.cm-line span, .cm-line')).find((el) =>
      el.textContent?.includes('EXTI'),
    );
    expect(targetNode).toBeTruthy();

    fireEvent.mouseMove(targetNode!, { clientX: 10, clientY: 10 });

    const tooltip = await screen.findByTestId('editor-symbol-tooltip');
    expect(tooltip).toHaveTextContent('EXTI->SR');
    expect(tooltip).toHaveTextContent('0x4000_6004');

    fireEvent.click(screen.getByTestId('editor-symbol-jump'));

    expect(await screen.findByTestId('floating-datasheet')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /8\. EXTI — 외부 안전 인터럽트/i })).toBeInTheDocument();
  });

  it('displays Concepts & Help tab with stage/all filter, locked TOC, 5-section card, deep-link, and 4-tab unified search', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('floating-main-editor')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Docs & Help' }));
    expect(await screen.findByTestId('floating-datasheet')).toBeInTheDocument();

    // Switch to Concepts & Help tab
    const conceptsTab = screen.getByRole('tab', { name: 'Concepts & Help' });
    fireEvent.click(conceptsTab);
    expect(conceptsTab).toHaveAttribute('aria-selected', 'true');

    // Stage filter ('현재 스테이지 핵심') vs '전체'
    const stageFilterBtn = screen.getByRole('button', { name: '현재 스테이지 핵심' });
    const allFilterBtn = screen.getByRole('button', { name: '전체' });
    expect(stageFilterBtn).toBeInTheDocument();
    expect(allFilterBtn).toBeInTheDocument();

    // Default '현재 스테이지 핵심' shows Stage 1-1 terms and hides locked future terms
    expect(screen.getByRole('button', { name: /BSRR \(Bit Set\/Reset Register\)/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /UART0/i })).not.toBeInTheDocument();

    // Switch to '전체' -> locked UART0 appears disabled with 🔒
    fireEvent.click(allFilterBtn);
    const lockedUartBtn = screen.getByRole('button', { name: /🔒 UART0/i });
    expect(lockedUartBtn).toBeDisabled();

    // Select BSRR concept -> 5-section detail card
    fireEvent.click(screen.getByRole('button', { name: /BSRR \(Bit Set\/Reset Register\)/i }));
    const card = screen.getByTestId('concept-detail-card');
    expect(card).toHaveTextContent('한 줄 요약');
    expect(card).toHaveTextContent('쉬운 비유');
    expect(card).toHaveTextContent('Charge Craft에서는?');
    expect(card).toHaveTextContent('간단 예시');

    // Deep-link to related technical manual section (GPIO)
    const relatedLink = screen.getByRole('button', { name: /관련 기술 문서 열기/i });
    fireEvent.click(relatedLink);
    expect(screen.getByRole('tab', { name: 'Virtual MCU Datasheet' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByRole('heading', { name: /3\. GPIO — 범용 입출력/i })).toBeInTheDocument();
    expect(screen.getByText(/0x4000_100C/)).toBeInTheDocument();

    // 4-tab unified search: searching 'volatile' finds concept & navigates to Concepts & Help on click
    const searchInput = screen.getByPlaceholderText(/키워드·레지스터 검색/i);
    fireEvent.change(searchInput, { target: { value: 'volatile' } });
    const volatileConceptResult = screen.getByRole('button', { name: /volatile 키워드/i });
    fireEvent.click(volatileConceptResult);
    expect(screen.getByRole('tab', { name: 'Concepts & Help' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByTestId('concept-detail-card')).toHaveTextContent('volatile 키워드');
  });
});

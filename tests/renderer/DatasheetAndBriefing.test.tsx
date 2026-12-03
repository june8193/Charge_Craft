// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { WorkbenchShell } from '../../src/renderer/workbench/WorkbenchShell';
import { createInMemoryWorkspaceBridge } from '../../src/main/workspaceService';

describe('Floating Datasheet, Mission Briefing, 3-Tier Hints, Tech Tree & Deep-Link', () => {
  it('toggles floating Datasheet, persists open state across remount, displays 3 tabs, memory map, GPIO bitfields, locked TOC, and keyword search', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const { unmount } = render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument();
    });

    expect(screen.queryByTestId('docs-sidebar-pane')).not.toBeInTheDocument();

    // Open Docs & Help from Activity Bar
    fireEvent.click(screen.getByTestId('activity-bar-docs'));
    const datasheetPane = await screen.findByTestId('docs-sidebar-pane');
    expect(datasheetPane).toBeInTheDocument();
    expect(datasheetPane).toHaveTextContent('DOCS & HELP');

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
      expect(screen.getByTestId('docs-sidebar-pane')).toBeInTheDocument();
    });

    // Re-clicking active Docs & Help icon collapses left sidebar
    fireEvent.click(screen.getByTestId('activity-bar-docs'));
    expect(screen.queryByTestId('docs-sidebar-pane')).not.toBeInTheDocument();
  });

  it('shows stage 1-1 mission briefing in left sidebar Briefing view, checklist, independent toggleable hints, and 5-chapter Tech Tree overlay', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('activity-bar-briefing'));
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
    expect(await screen.findByTestId('docs-sidebar-pane')).toBeInTheDocument();
    expect(screen.getByText(/0x4000_100C/)).toBeInTheDocument();

    // Switch back to Briefing to test hint collapse
    fireEvent.click(screen.getByTestId('activity-bar-briefing'));
    const hint1BtnAfter = screen.getByRole('button', { name: /힌트 1단계/i });
    fireEvent.click(hint1BtnAfter);
    expect(hint1BtnAfter).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(hint1BtnAfter);
    expect(hint1BtnAfter).toHaveAttribute('aria-expanded', 'false');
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
      expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /^Build$/i }));
    const manualLink = await screen.findByTestId('diagnostic-manual-link-0');
    fireEvent.click(manualLink);

    expect(await screen.findByTestId('docs-sidebar-pane')).toBeInTheDocument();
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

    expect(screen.queryByTestId('docs-sidebar-pane')).not.toBeInTheDocument();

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

    expect(await screen.findByTestId('docs-sidebar-pane')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /8\. EXTI — 외부 안전 인터럽트/i })).toBeInTheDocument();
  });

  it('displays Concepts & Help tab with stage/all filter, locked TOC, 5-section card, deep-link, and 4-tab unified search', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('activity-bar-docs'));
    expect(await screen.findByTestId('docs-sidebar-pane')).toBeInTheDocument();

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

  it('shows inline term hover tooltip, click popover with deep-links, dismisses via x/Esc/outside, and opens stage concepts from briefing', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('activity-bar-briefing'));
    const briefingWin = await screen.findByTestId('mission-briefing-panel');

    // Stage 1-1 briefing has inline concept triggers (e.g. GPIO / BSRR / MMIO)
    const termButtons = briefingWin.querySelectorAll<HTMLButtonElement>('[data-concept-id]');
    expect(termButtons.length).toBeGreaterThan(0);

    // Hovering a term shows lightweight summary tooltip
    const gpioTerm = briefingWin.querySelector<HTMLButtonElement>('[data-concept-id="concept-gpio"]');
    expect(gpioTerm).not.toBeNull();
    fireEvent.mouseEnter(gpioTerm!);
    const tooltip = await screen.findByTestId('inline-concept-tooltip');
    expect(tooltip).toHaveTextContent(/GPIO/i);
    fireEvent.mouseLeave(gpioTerm!);
    expect(screen.queryByTestId('inline-concept-tooltip')).not.toBeInTheDocument();

    // Clicking a term opens pinned popover with summary, analogy, and 2 deep-link buttons
    fireEvent.click(gpioTerm!);
    const popover = await screen.findByTestId('inline-concept-popover');
    expect(popover).toHaveTextContent('한 줄 요약');
    expect(popover).toHaveTextContent('쉬운 비유');
    expect(within(popover).getByRole('button', { name: /Concepts & Help에서 자세히 보기/i })).toBeInTheDocument();
    expect(within(popover).getByRole('button', { name: /관련 기술 문서/i })).toBeInTheDocument();

    // Close via Esc key
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('inline-concept-popover')).not.toBeInTheDocument();

    // Re-open and close via × button
    fireEvent.click(gpioTerm!);
    expect(await screen.findByTestId('inline-concept-popover')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('inline-concept-popover-close'));
    expect(screen.queryByTestId('inline-concept-popover')).not.toBeInTheDocument();

    // Re-open and close via outside click
    fireEvent.click(gpioTerm!);
    expect(await screen.findByTestId('inline-concept-popover')).toBeInTheDocument();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByTestId('inline-concept-popover')).not.toBeInTheDocument();

    // Deep-link to 'Concepts & Help에서 자세히 보기' closes popover and opens Concepts & Help
    fireEvent.click(gpioTerm!);
    const popover2 = await screen.findByTestId('inline-concept-popover');
    fireEvent.click(within(popover2).getByRole('button', { name: /Concepts & Help에서 자세히 보기/i }));
    expect(screen.queryByTestId('inline-concept-popover')).not.toBeInTheDocument();
    expect(await screen.findByTestId('docs-sidebar-pane')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Concepts & Help' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('concept-detail-card')).toHaveTextContent('GPIO');

    // Switch to '전체' filter, then switch to Virtual MCU Datasheet and verify inline terms exist in manual paragraphs
    fireEvent.click(screen.getByRole('button', { name: '전체' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Virtual MCU Datasheet' }));
    const datasheetWin = screen.getByTestId('docs-sidebar-pane');
    const manualTerms = datasheetWin.querySelectorAll('[data-concept-id]');
    expect(manualTerms.length).toBeGreaterThan(0);

    // Switch back to Briefing and click '이 스테이지 핵심 용어 보기' -> opens Concepts & Help with '현재 스테이지 핵심' active
    fireEvent.click(screen.getByTestId('activity-bar-briefing'));
    const briefingWin2 = await screen.findByTestId('mission-briefing-panel');
    fireEvent.click(within(briefingWin2).getByRole('button', { name: /이 스테이지 핵심 용어 보기/i }));
    expect(screen.getByRole('tab', { name: 'Concepts & Help' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('button', { name: '현재 스테이지 핵심' })).toHaveClass('is-active');

    // Switch back to Briefing and click '관련 기술 문서 →' in inline popover -> jumps directly to related technical manual section
    fireEvent.click(screen.getByTestId('activity-bar-briefing'));
    const briefingWin3 = await screen.findByTestId('mission-briefing-panel');
    const gpioTerm2 = briefingWin3.querySelector<HTMLButtonElement>('[data-concept-id="concept-gpio"]')!;
    fireEvent.click(gpioTerm2);
    const popover3 = await screen.findByTestId('inline-concept-popover');
    fireEvent.click(within(popover3).getByRole('button', { name: /관련 기술 문서/i }));
    expect(screen.queryByTestId('inline-concept-popover')).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Virtual MCU Datasheet' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('heading', { name: /3\. GPIO — 범용 입출력/i })).toBeInTheDocument();
  });

  it('highlights inline concept terms inside DiagnosticsDrawer error cards without triggering card navigation', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    vi.spyOn(bridge, 'buildProject').mockResolvedValue({
      ok: false,
      failedStage: 'compile',
      rawLog: 'src/main.c:1:1: error: MMIO register volatile mismatch',
      diagnostics: [
        {
          stage: 'compile',
          stageLabel: '컴파일',
          severity: 'error',
          message: 'MMIO 접근에 volatile이 필요합니다.',
          explanation: 'GPIO 레지스터 접근 시 최적화로 생략될 수 있습니다.',
          file: 'src/main.c',
          line: 1,
          column: 1,
          manualSectionId: 'c-volatile-o2',
        },
      ],
    });

    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /^Build$/i }));
    const diagCard = await screen.findByTestId('diagnostic-card-0');
    const mmioTerm = diagCard.querySelector<HTMLButtonElement>('[data-concept-id="concept-mmio"]');
    expect(mmioTerm).not.toBeNull();

    fireEvent.click(mmioTerm!);
    const popover = await screen.findByTestId('inline-concept-popover');
    expect(popover).toHaveTextContent('MMIO');
  });
});

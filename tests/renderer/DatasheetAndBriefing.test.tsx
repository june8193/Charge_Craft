// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { WorkbenchShell } from '../../src/renderer/workbench/WorkbenchShell';
import { MissionBriefingPanel } from '../../src/renderer/workbench/MissionBriefingPanel';
import { CurriculumRegistry } from '../../src/core/curriculum/CurriculumRegistry';
import { createInMemoryWorkspaceBridge } from '../../src/main/workspaceService';
import { expectAccessibleResponsiveTable } from './tableA11yAssertions';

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

    // Left sidebar shows TOC only (no inline manual content in sidebar)
    expect(datasheetPane.querySelector('.cc-ds-content')).toBeNull();
    expect(screen.queryByText('0x0800_0000')).not.toBeInTheDocument();

    // Clicking a TOC item opens the manual section as an editor doc tab in PaneWorkspace
    fireEvent.click(within(datasheetPane).getByRole('button', { name: /1\. 메모리 맵/i }));
    const editorDocView = await screen.findByTestId('editor-doc-view-primary');
    expect(editorDocView).toHaveTextContent('0x0800_0000');
    expect(editorDocView).toHaveTextContent('0x2000_0000');
    expect(editorDocView).toHaveTextContent('0x4000_0000');

    // Keyword search for BSRR jumps/filters TOC to GPIO section; clicking opens GPIO doc tab in editor
    const searchInput = screen.getByPlaceholderText(/키워드·레지스터 검색/i);
    fireEvent.change(searchInput, { target: { value: 'BSRR' } });
    fireEvent.click(within(datasheetPane).getByRole('button', { name: /3\. GPIO/i }));

    const gpioDocView = await screen.findByTestId('editor-doc-view-primary');
    expect(gpioDocView).toHaveTextContent(/0x4000_100C/);
    expect(gpioDocView).toHaveTextContent('15:0');
    expect(gpioDocView).toHaveTextContent('31:16');
    expect(gpioDocView).not.toHaveTextContent(/S2_SWITCH|INLET_LOCK_CMD|STATUS_LED|FAULT_LED|INLET_LOCK_FB/i);

    // Persists open sidebar & open doc tab across remount
    unmount();
    render(<WorkbenchShell bridge={bridge} />);
    await waitFor(() => {
      expect(screen.getByTestId('docs-sidebar-pane')).toBeInTheDocument();
      expect(screen.getByTestId('editor-doc-view-primary')).toHaveTextContent(/0x4000_100C/);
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

    const briefingWin = await screen.findByTestId('mission-briefing-panel');
    expect(briefingWin).toBeInTheDocument();

    expect(briefingWin).toHaveTextContent('0-1. 첫 LED 켜기');
    expect(briefingWin).toHaveTextContent(/tutorial_turn_on_status_led\(\)/i);
    expect(briefingWin).not.toHaveTextContent('무패널티 3단계 힌트');
    expect(screen.getByText('힌트')).toBeInTheDocument();
    expect(briefingWin.querySelector('.cc-hint-empty')).toBeNull();
    expect(
      screen.queryByText(/필요한 힌트 버튼을 클릭해 확인하고, 다시 클릭해 접을 수 있습니다/),
    ).not.toBeInTheDocument();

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
    expect(screen.getByTestId('hint-card-2').textContent).toMatch(/Pin 1|비트/);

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

    // Switch to Tech Tree & Cert overlay
    fireEvent.click(screen.getByRole('button', { name: 'Tech Tree & Cert' }));
    const techTree = await screen.findByTestId('tech-tree-overlay');
    expect(techTree).toBeInTheDocument();
    expect(screen.getByText(/Chapter 0\./i)).toBeInTheDocument();
    expect(screen.getByText(/Chapter 1\./i)).toBeInTheDocument();
    expect(screen.getByText(/Chapter 5\./i)).toBeInTheDocument();
    expect(screen.getByText(/Ch 5 AC Cert/i)).toBeInTheDocument();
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

    fireEvent.click(screen.getByTestId('sandbox-run-btn'));
    const manualLink = await screen.findByTestId('diagnostic-manual-link-0');
    fireEvent.click(manualLink);

    expect(await screen.findByTestId('docs-sidebar-pane')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /3\. GPIO — 범용 입출력/i })).toBeInTheDocument();
    expect(screen.getByText(/0x4000_100C/)).toBeInTheDocument();
  });

  it('does not show manual symbol tooltip on hover or navigate to Datasheet on Ctrl+click', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const initial = await bridge.loadWorkspace({ width: 1280, height: 800 });
    await bridge.saveWorkspace({
      playerFiles: [
        {
          path: 'src/main.c',
          content: '#define STATUS_LED 1\nvoid test_fn(void) {\n  GPIO->BSRR = STATUS_LED;\n  EXTI->SR = 1u;\n}\n',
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
    for (const sym of ['GPIO', 'STATUS_LED', 'EXTI']) {
      const targetNode = Array.from(editorHost.querySelectorAll('.cm-line span, .cm-line')).find((el) =>
        el.textContent?.includes(sym),
      );
      expect(targetNode).toBeTruthy();

      fireEvent.mouseMove(targetNode!, { clientX: 10, clientY: 10 });
      expect(screen.queryByTestId('editor-symbol-tooltip')).not.toBeInTheDocument();

      fireEvent.mouseDown(targetNode!, { clientX: 10, clientY: 10, ctrlKey: true });
      expect(screen.queryByTestId('docs-sidebar-pane')).not.toBeInTheDocument();
    }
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

    // Switch to '전체' filter, then switch to Virtual MCU Datasheet, open a section tab, and verify inline terms exist in manual paragraphs
    fireEvent.click(screen.getByRole('button', { name: '전체' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Virtual MCU Datasheet' }));
    const datasheetWin = screen.getByTestId('docs-sidebar-pane');
    fireEvent.click(within(datasheetWin).getByRole('button', { name: /1\. 메모리 맵/i }));
    const docView = await screen.findByTestId('editor-doc-view-primary');
    const manualTerms = docView.querySelectorAll('[data-concept-id]');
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

    fireEvent.click(screen.getByTestId('sandbox-run-btn'));
    const diagCard = await screen.findByTestId('diagnostic-card-0');
    const mmioTerm = diagCard.querySelector<HTMLButtonElement>('[data-concept-id="concept-mmio"]');
    expect(mmioTerm).not.toBeNull();

    fireEvent.click(mmioTerm!);
    const popover = await screen.findByTestId('inline-concept-popover');
    expect(popover).toHaveTextContent('MMIO');
  });

  it('renders doc tab side-by-side with C code in split pane as static datasheet without live MMIO values', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    const initial = await bridge.loadWorkspace({ width: 1280, height: 800 });
    await bridge.saveWorkspace({
      ...initial,
      layout: {
        ...initial.layout,
        editor: {
          ...initial.layout.editor,
          primaryPane: {
            tabs: [{ kind: 'file', path: 'src/main.c' }],
            activeTabIndex: 0,
          },
          secondaryPane: {
            tabs: [{ kind: 'doc', tab: 'datasheet', sectionId: 'mcu-gpio' }],
            activeTabIndex: 0,
          },
          activePane: 'primary',
        },
      },
    });
    render(<WorkbenchShell bridge={bridge} />);

    expect(await screen.findByTestId('codemirror-editor')).toBeInTheDocument();
    expect(await screen.findByTestId('editor-pane-secondary')).toBeInTheDocument();
    const secondaryDocView = screen.getByTestId('editor-doc-view-secondary');
    expect(secondaryDocView).toHaveTextContent(/0x4000_100C/);
    expect(screen.queryByTestId('ds-live-DIR')).not.toBeInTheDocument();
    expect(secondaryDocView).not.toHaveTextContent(/Live:/);
    expect(within(secondaryDocView).queryByRole('columnheader', { name: 'Live' })).not.toBeInTheDocument();
    expect(secondaryDocView.querySelector('[data-bitfield-active], .is-bitfield-active')).toBeNull();
  });

  it('renders collapsible 4-item datasheet reading guide and register table header tooltips on register sections', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('activity-bar-docs'));
    const docsPane = await screen.findByTestId('docs-sidebar-pane');

    // Non-register section (Memory Map) should not render the datasheet reading guide
    fireEvent.click(within(docsPane).getByRole('button', { name: /1\. 메모리 맵/i }));
    const memMapView = await screen.findByTestId('editor-doc-view-primary');
    expect(within(memMapView).queryByRole('button', { name: /데이터시트 읽는 법/i })).not.toBeInTheDocument();

    // Register section (GPIO) renders collapsible guide & table header tooltips
    fireEvent.click(within(docsPane).getByRole('button', { name: /3\. GPIO/i }));
    const gpioView = await screen.findByTestId('editor-doc-view-primary');

    const guideToggle = within(gpioView).getByRole('button', { name: /데이터시트 읽는 법/i });
    expect(guideToggle.textContent).not.toContain('📖');
    expect(guideToggle.querySelector('svg[data-icon="docs"][aria-hidden="true"]')).not.toBeNull();
    expect(guideToggle).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(guideToggle);
    expect(guideToggle).toHaveAttribute('aria-expanded', 'true');
    const guideBody = within(gpioView).getByTestId('datasheet-reading-guide-body');
    expect(guideBody).toHaveTextContent(/주소.*오프셋|오프셋/);
    expect(guideBody).toHaveTextContent(/_/);
    expect(guideBody).toHaveTextContent(/Access/);
    expect(guideBody).toHaveTextContent(/Reset/);
    expect(guideBody).toHaveTextContent(/Bits 31\.\.0/);

    // Collapse back
    fireEvent.click(guideToggle);
    expect(guideToggle).toHaveAttribute('aria-expanded', 'false');
    expect(within(gpioView).queryByTestId('datasheet-reading-guide-body')).not.toBeInTheDocument();

    // Register table headers have descriptive title tooltips
    const bitsHeader = within(gpioView).getAllByRole('columnheader', { name: 'Bits (31..0)' })[0];
    const accessHeader = within(gpioView).getAllByRole('columnheader', { name: 'Access' })[0];
    const resetHeader = within(gpioView).getAllByRole('columnheader', { name: 'Reset' })[0];
    expect(bitsHeader.getAttribute('title')).toBeTruthy();
    expect(accessHeader.getAttribute('title')).toBeTruthy();
    expect(resetHeader.getAttribute('title')).toBeTruthy();
  });

  it('renders static 32-bit GPIO bit layout diagrams under DIR, OUT, IN, and BSRR without toggle buttons or hex/C snippet output', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('activity-bar-docs'));
    const docsPane = await screen.findByTestId('docs-sidebar-pane');
    fireEvent.click(within(docsPane).getByRole('button', { name: /3\. GPIO/i }));

    const gpioView = await screen.findByTestId('editor-doc-view-primary');

    for (const regName of ['DIR', 'OUT', 'IN'] as const) {
      const diagram = within(gpioView).getByTestId(`gpio-bit-diagram-${regName}`);
      expect(diagram).toHaveTextContent('31:16 RESERVED');
      expect(diagram).toHaveTextContent(`15:3 ${regName}[15:3]`);
      expect(diagram).toHaveTextContent('Bit 2');
      expect(diagram).toHaveTextContent('Bit 1');
      expect(diagram).toHaveTextContent('Bit 0');
      expect(within(diagram).queryAllByRole('button')).toHaveLength(0);
      expect(diagram.querySelector('[aria-pressed]')).toBeNull();
      expect(within(diagram).queryByTestId(`gpio-bit-diagram-${regName}-hex`)).not.toBeInTheDocument();
      expect(within(diagram).queryByTestId(`gpio-bit-diagram-${regName}-code`)).not.toBeInTheDocument();
    }

    const bsrrDiagram = within(gpioView).getByTestId('gpio-bit-diagram-BSRR');
    expect(bsrrDiagram).toHaveTextContent('31:16 BR[15:0] (Bit Reset)');
    expect(bsrrDiagram).toHaveTextContent('15:0 BS[15:0] (Bit Set)');
    expect(within(bsrrDiagram).queryAllByRole('button')).toHaveLength(0);
    expect(bsrrDiagram.querySelector('[aria-pressed]')).toBeNull();
    expect(within(bsrrDiagram).queryByTestId('gpio-bit-diagram-BSRR-hex')).not.toBeInTheDocument();
    expect(within(bsrrDiagram).queryByTestId('gpio-bit-diagram-BSRR-code')).not.toBeInTheDocument();
  });

  it('opens GPIO datasheet and stage essential C syntax guide directly from MissionBriefingPanel shortcuts', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument();
    });

    const briefing = await screen.findByTestId('mission-briefing-panel');

    // Click GPIO datasheet shortcut -> opens Docs & Help to Virtual MCU Datasheet -> mcu-gpio
    fireEvent.click(within(briefing).getByRole('button', { name: /GPIO 데이터시트 바로가기/i }));
    expect(await screen.findByTestId('docs-sidebar-pane')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Virtual MCU Datasheet' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByTestId('editor-doc-view-primary')).toHaveTextContent(/3\. GPIO — 범용 입출력/);

    // Switch back to Briefing and click essential C syntax guide shortcut -> opens C & Build Guide -> c-basics
    fireEvent.click(screen.getByTestId('activity-bar-briefing'));
    const briefingAgain = await screen.findByTestId('mission-briefing-panel');
    fireEvent.click(within(briefingAgain).getByRole('button', { name: /필수 C 문법 가이드/i }));
    expect(await screen.findByTestId('docs-sidebar-pane')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'C & Build Guide' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByTestId('editor-doc-view-primary')).toHaveTextContent(/0\. 임베디드 C 기초 문법/);
  });

  it('provides a deep-link button in mcu-gpio that opens the Testbed I/O & pin assignment section in the editor doc tab', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('activity-bar-docs'));
    const docsPane = await screen.findByTestId('docs-sidebar-pane');
    fireEvent.click(within(docsPane).getByRole('button', { name: /3\. GPIO/i }));

    const gpioView = await screen.findByTestId('editor-doc-view-primary');
    const deeplinkBtn = within(gpioView).getByRole('button', { name: /Testbed I\/O 및 핀 배정/i });
    fireEvent.click(deeplinkBtn);

    const testbedView = await screen.findByTestId('editor-doc-view-primary');
    expect(testbedView).toHaveTextContent(/1\. Testbed I\/O 및 핀 배정/);
    expect(testbedView).toHaveTextContent(/Pin 0 \(S2_SWITCH, Output\)/);
  });

  it('renders dynamic datasheet quick-link label and deep-link matching stage defaultManualSectionId', () => {
    const registry = new CurriculumRegistry();
    const cases = [
      { stageId: '0-1', expectedLabel: 'GPIO 데이터시트 바로가기', expectedSectionId: 'mcu-gpio' },
      { stageId: '1-4', expectedLabel: 'UART0 데이터시트 바로가기', expectedSectionId: 'mcu-uart0' },
      { stageId: '1-5', expectedLabel: 'ADC0 데이터시트 바로가기', expectedSectionId: 'mcu-adc0' },
      { stageId: '2-3', expectedLabel: 'TIM0 데이터시트 바로가기', expectedSectionId: 'mcu-tim0' },
      { stageId: '4-2', expectedLabel: 'CAN-FD DBC 규격서 바로가기', expectedSectionId: 'can-dbc-matrix' },
    ] as const;

    for (const testCase of cases) {
      const stage = registry.getStage(testCase.stageId)!;
      const onOpenManualSection = vi.fn();
      const { unmount } = render(
        <MissionBriefingPanel
          stage={stage}
          isCleared={false}
          onOpenManualSection={onOpenManualSection}
          onOpenStageConcepts={() => {}}
        />,
      );

      const quickLinkBtn = screen.getByTestId('briefing-gpio-doc-btn');
      expect(quickLinkBtn).toHaveTextContent(testCase.expectedLabel);
      fireEvent.click(quickLinkBtn);
      expect(onOpenManualSection).toHaveBeenCalledWith(testCase.expectedSectionId);
      unmount();
    }
  });

  it('provides semantic captions, th[scope="col"], keyboard-scrollable labelled regions, and defers lower register cards', async () => {
    const bridge = createInMemoryWorkspaceBridge();
    render(<WorkbenchShell bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByTestId('docked-workbench-shell')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('activity-bar-docs'));
    const docsPane = await screen.findByTestId('docs-sidebar-pane');

    // Memory map table (1. 메모리 맵)
    fireEvent.click(within(docsPane).getByRole('button', { name: /1\. 메모리 맵/i }));
    const memView = await screen.findByTestId('editor-doc-view-primary');
    const memTable = memView.querySelector('table')!;
    expectAccessibleResponsiveTable(memTable, 6, { captionIncludes: '메모리 맵' });

    // Register bitfield tables (3. GPIO has 4 register cards)
    fireEvent.click(within(docsPane).getByRole('button', { name: /3\. GPIO/i }));
    const gpioView = await screen.findByTestId('editor-doc-view-primary');
    const regCards = Array.from(gpioView.querySelectorAll('.cc-ds-reg-card'));
    expect(regCards.length).toBeGreaterThanOrEqual(4);
    // Above-the-fold first two register cards stay eager; lower cards (idx >= 2) are deferred
    expect(regCards[0]).not.toHaveClass('cc-offscreen-deferred');
    expect(regCards[1]).not.toHaveClass('cc-offscreen-deferred');
    for (let i = 2; i < regCards.length; i += 1) {
      expect(regCards[i]).toHaveClass('cc-offscreen-deferred');
    }

    const firstRegTable = regCards[0].querySelector('table')!;
    expectAccessibleResponsiveTable(firstRegTable, 5);
  });
});

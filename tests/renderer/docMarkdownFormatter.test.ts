import { describe, expect, it } from 'vitest';
import type {
  ManualSection,
  ResolvedConceptEntry,
} from '../../src/core/curriculum/CurriculumRegistry';
import {
  formatConceptEntryToMarkdown,
  formatManualSectionToMarkdown,
} from '../../src/renderer/workbench/docMarkdownFormatter';

describe('docMarkdownFormatter', () => {
  it('formats manual section with paragraphs, fenced code examples, memory map table, and register bitfield tables', () => {
    const section: ManualSection = {
      id: 'mcu-gpio',
      tabId: 'mcu',
      title: '3. GPIO — 범용 입출력',
      unlocked: true,
      summary: 'GPIO 핀 방향과 출력을 제어합니다.',
      keywords: ['GPIO', 'DIR', 'OUT'],
      paragraphs: ['첫 번째 본문 단락입니다.', '두 번째 본문 단락입니다.'],
      mermaidDiagrams: [
        {
          label: 'GPIO 상태 전이도',
          code: 'stateDiagram-v2\n  [*] --> Input\n  Input --> Output : DIR=1',
        },
      ],
      codeExamples: [
        {
          label: 'C 예제',
          code: 'GPIO->DIR |= (1u << 1);\nGPIO->OUT |= (1u << 1);',
        },
        {
          label: 'Makefile 설정',
          code: 'CFLAGS += -Wall -O2',
        },
      ],
      memoryMap: [
        {
          baseAddress: '0x4000_1000',
          endAddress: '0x4000_1FFF',
          name: 'GPIO0',
          size: '4 KB',
          permissions: 'RW',
          description: 'Pin | Status\nControl',
        },
      ],
      registers: [
        {
          name: 'DIR',
          baseAddress: '0x4000_1000',
          offset: '+0x00',
          address: '0x4000_1000',
          access: 'RW',
          resetValue: '0x0000_0000',
          summary: '핀 입출력 방향 설정',
          bitfields: [
            {
              bits: '1',
              name: 'STATUS_DIR',
              access: 'RW',
              resetValue: '0',
              description: '1=Output | 0=Input',
            },
          ],
        },
      ],
    };

    const md = formatManualSectionToMarkdown(section);

    expect(md).toContain('# 3. GPIO — 범용 입출력');
    expect(md).toContain('GPIO 핀 방향과 출력을 제어합니다.');
    expect(md).toContain('첫 번째 본문 단락입니다.\n\n두 번째 본문 단락입니다.');
    expect(md).toContain(
      '## GPIO 상태 전이도\n```mermaid\nstateDiagram-v2\n  [*] --> Input\n  Input --> Output : DIR=1\n```',
    );
    expect(md).toContain('## C 예제\n```c\nGPIO->DIR |= (1u << 1);\nGPIO->OUT |= (1u << 1);\n```');
    expect(md).toContain('## Makefile 설정\n```makefile\nCFLAGS += -Wall -O2\n```');
    expect(md).toContain('## Memory Map');
    expect(md).toContain('| Base | End | Region | Size | Attr | Description |');
    expect(md).toContain('| 0x4000_1000 | 0x4000_1FFF | GPIO0 | 4 KB | RW | Pin \\| Status Control |');
    expect(md).toContain('## Registers');
    expect(md).toContain('### DIR (0x4000_1000, Offset +0x00, Access: RW, Reset: 0x0000_0000)');
    expect(md).toContain('핀 입출력 방향 설정');
    expect(md).toContain('| Bits (31..0) | Field | Access | Reset | Description |');
    expect(md).toContain('| 1 | STATUS_DIR | RW | 0 | 1=Output \\| 0=Input |');
  });

  it('formats concept entry into structured Markdown sections', () => {
    const concept: ResolvedConceptEntry = {
      id: 'concept-mmio',
      title: 'MMIO (Memory-Mapped I/O)',
      category: '임베디드 기초',
      unlockedFromStage: '0-1',
      shortSummary: '주변장치 레지스터를 메모리 주소로 접근하는 방식입니다.',
      analogy: '우체국 사서함 번호로 각 장치에 편지를 보내는 것과 같습니다.',
      inGameContext: '0x4000_1000 주소에 값을 써서 LED를 켭니다.',
      example: '*(volatile uint32_t *)0x40001004 |= (1u << 1);',
      relatedManualSectionId: 'mcu-gpio',
      unlocked: true,
      displayTitle: 'MMIO (Memory-Mapped I/O)',
      unlockMilestone: 'Stage 0-1',
      matchPatterns: ['MMIO'],
      stageIds: ['0-1'],
    };

    const md = formatConceptEntryToMarkdown(concept);

    expect(md).toContain('# MMIO (Memory-Mapped I/O) (임베디드 기초)');
    expect(md).toContain('## 한 줄 요약\n주변장치 레지스터를 메모리 주소로 접근하는 방식입니다.');
    expect(md).toContain('## 쉬운 비유\n우체국 사서함 번호로 각 장치에 편지를 보내는 것과 같습니다.');
    expect(md).toContain('## Charge Craft에서는?\n0x4000_1000 주소에 값을 써서 LED를 켭니다.');
    expect(md).toContain('## 간단 예시\n```c\n*(volatile uint32_t *)0x40001004 |= (1u << 1);\n```');
  });
});

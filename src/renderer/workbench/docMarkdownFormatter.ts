import type {
  ManualSection,
  ResolvedConceptEntry,
} from '../../core/curriculum/CurriculumRegistry';

function escapeTableCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
}

function formatCodeBlock(label: string, code: string): string {
  const lang = /makefile/i.test(label) ? 'makefile' : 'c';
  return `## ${label}\n\`\`\`${lang}\n${code}\n\`\`\``;
}

function formatMarkdownTable(headers: readonly string[], rows: readonly (readonly string[])[]): string {
  const headerRow = `| ${headers.map(escapeTableCell).join(' | ')} |`;
  const separatorRow = `| ${headers.map(() => '---').join(' | ')} |`;
  const bodyRows = rows.map((row) => `| ${row.map(escapeTableCell).join(' | ')} |`);
  return [headerRow, separatorRow, ...bodyRows].join('\n');
}

/**
 * Formats an unlocked manual section into structured Markdown for AI chatbot reference,
 * excluding runtime live register values and interactive UI helpers.
 */
export function formatManualSectionToMarkdown(section: ManualSection): string {
  const blocks: string[] = [`# ${section.title}`, section.summary];

  for (const paragraph of section.paragraphs) {
    blocks.push(paragraph);
  }

  if (section.mermaidDiagrams) {
    for (const diagram of section.mermaidDiagrams) {
      blocks.push(`## ${diagram.label}\n\`\`\`mermaid\n${diagram.code}\n\`\`\``);
    }
  }

  if (section.codeExamples) {
    for (const example of section.codeExamples) {
      blocks.push(formatCodeBlock(example.label, example.code));
    }
  }

  if (section.memoryMap && section.memoryMap.length > 0) {
    const table = formatMarkdownTable(
      ['Base', 'End', 'Region', 'Size', 'Attr', 'Description'],
      section.memoryMap.map((region) => [
        region.baseAddress,
        region.endAddress,
        region.name,
        region.size,
        region.permissions,
        region.description,
      ]),
    );
    blocks.push(`## Memory Map\n${table}`);
  }

  if (section.registers && section.registers.length > 0) {
    const regParts = section.registers.map((reg) => {
      const heading = `### ${reg.name} (${reg.address}, Offset ${reg.offset}, Access: ${reg.access}, Reset: ${reg.resetValue})`;
      const table = formatMarkdownTable(
        ['Bits (31..0)', 'Field', 'Access', 'Reset', 'Description'],
        reg.bitfields.map((bf) => [
          bf.bits,
          bf.name,
          bf.access,
          bf.resetValue,
          bf.description,
        ]),
      );
      return `${heading}\n${reg.summary}\n\n${table}`;
    });
    blocks.push(`## Registers\n\n${regParts.join('\n\n')}`);
  }

  return blocks.join('\n\n');
}

/**
 * Formats an unlocked concept glossary card into structured Markdown.
 */
export function formatConceptEntryToMarkdown(concept: ResolvedConceptEntry): string {
  return [
    `# ${concept.title} (${concept.category})`,
    `## 한 줄 요약\n${concept.shortSummary}`,
    `## 쉬운 비유\n${concept.analogy}`,
    `## Charge Craft에서는?\n${concept.inGameContext}`,
    `## 간단 예시\n\`\`\`c\n${concept.example}\n\`\`\``,
  ].join('\n\n');
}

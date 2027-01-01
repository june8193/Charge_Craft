import { expect } from 'vitest';

export function expectAccessibleResponsiveTable(
  table: HTMLTableElement,
  expectedColumnCount: number,
  options?: { captionIncludes?: string },
): void {
  expect(table).not.toBeNull();
  const caption = table.querySelector('caption');
  expect(caption).not.toBeNull();
  expect(caption!.id).toBeTruthy();
  if (options?.captionIncludes) {
    expect(caption!.textContent).toContain(options.captionIncludes);
  } else {
    expect(caption!.textContent?.trim().length).toBeGreaterThan(0);
  }

  const headers = Array.from(table.querySelectorAll('thead th'));
  expect(headers).toHaveLength(expectedColumnCount);
  for (const th of headers) {
    expect(th).toHaveAttribute('scope', 'col');
  }

  const wrapper = table.parentElement!;
  expect(wrapper).toHaveAttribute('role', 'region');
  expect(wrapper).toHaveAttribute('tabindex', '0');
  expect(wrapper).toHaveAttribute('aria-labelledby', caption!.id);
  expect(wrapper).toHaveClass('cc-table-wrap');
  expect(table).toHaveClass('cc-responsive-table');

  const firstRowCells = Array.from(table.querySelectorAll('tbody tr:first-child td'));
  expect(firstRowCells).toHaveLength(expectedColumnCount);
  for (let i = 0; i < firstRowCells.length; i += 1) {
    expect(firstRowCells[i]).toHaveAttribute('data-label', headers[i].textContent?.trim());
  }
}

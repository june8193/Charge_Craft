import { findParentNodeClosestToPos, type Editor } from '@tiptap/core';
import type { Schema } from '@tiptap/pm/model';
import { TextSelection, type Transaction } from '@tiptap/pm/state';
import { deleteRow as pmDeleteRow, isInTable } from '@tiptap/pm/tables';

function promoteTableFirstRowToHeader(
  tr: Transaction,
  schema: Schema,
  tablePos: number,
): void {
  const tableHeaderType = schema.nodes.tableHeader;
  const tableCellType = schema.nodes.tableCell;
  if (!tableHeaderType || !tableCellType) {
    return;
  }

  const tableNode = tr.doc.nodeAt(tablePos);
  if (!tableNode || tableNode.type.name !== 'table' || tableNode.childCount === 0) {
    return;
  }

  const firstRow = tableNode.child(0);
  for (let i = 0; i < firstRow.childCount; i += 1) {
    if (firstRow.child(i).type === tableHeaderType) {
      return;
    }
  }

  let cellPos = tablePos + 2;
  for (let i = 0; i < firstRow.childCount; i += 1) {
    const cell = firstRow.child(i);
    if (cell.type === tableCellType) {
      tr.setNodeMarkup(cellPos, tableHeaderType, cell.attrs);
    }
    cellPos += cell.nodeSize;
  }
}

function keepSelectionInsideTable(tr: Transaction, tablePos: number): void {
  const tableNode = tr.doc.nodeAt(tablePos);
  if (!tableNode || tableNode.type.name !== 'table') {
    return;
  }
  const currentTable = findParentNodeClosestToPos(
    tr.selection.$from,
    (node) => node.type.name === 'table',
  );
  if (currentTable?.pos === tablePos) {
    return;
  }
  const targetPos = Math.min(tablePos + 1, tr.doc.content.size);
  tr.setSelection(TextSelection.near(tr.doc.resolve(targetPos), 1));
}

/**
 * Inserts a body row above the active body row, or right below the header row when cursor is in row 0,
 * preserving GFM Markdown's single-header-row invariant.
 */
export function addTableRowBeforeSafely(editor: Editor): boolean {
  if (editor.isActive('tableHeader')) {
    return editor.chain().focus().addRowAfter().run();
  }
  return editor.chain().focus().addRowBefore().run();
}

/**
 * Deletes the active table row, keeps selection inside the remaining table, and promotes the new top row
 * to tableHeader in a single ProseMirror transaction.
 */
export function deleteTableRowPreservingHeader(editor: Editor): boolean {
  const { state } = editor;
  if (!isInTable(state)) {
    return false;
  }
  const table = findParentNodeClosestToPos(
    state.selection.$from,
    (node) => node.type.name === 'table',
  );

  return pmDeleteRow(state, (tr) => {
    if (table) {
      const mappedTablePos = tr.mapping.map(table.pos);
      promoteTableFirstRowToHeader(tr, state.schema, mappedTablePos);
      keepSelectionInsideTable(tr, mappedTablePos);
    }
    editor.view.dispatch(tr);
    editor.view.focus();
  });
}

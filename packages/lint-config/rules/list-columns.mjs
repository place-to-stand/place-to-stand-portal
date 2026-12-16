import { findAttr, jsxName } from './utils.mjs'

const TABLE_MD = 'docs/design-system/components/table.md'

/**
 * table.md "Columns": a list table takes its heads from `ListColumnHeads`, so
 * each person can hide, order and resize them. A stacked (`stack`) table
 * that writes its own `SortableTableHead` is a list built by hand. Short
 * settings tables are switched off by file in next.mjs.
 */
export const listColumns = {
  meta: {
    type: 'problem',
    docs: { description: 'List tables take their heads from ListColumnHeads' },
    schema: [],
    messages: {
      hand: `${TABLE_MD} "Columns": a list's heads come from ListColumnHeads and a column definition (lib/list-columns), so each person can choose, order and resize them. Add the list to LIST_VIEWS and render <ListColumnHeads>, with <ListColumnsMenu> in the filter bar's columns slot.`,
    },
  },
  create(context) {
    return {
      JSXElement(node) {
        if (jsxName(node.openingElement.name) !== 'Table') return
        if (!findAttr(node.openingElement, 'stack')) return
        const visit = n => {
          if (!n || typeof n !== 'object') return
          if (
            n.type === 'JSXElement' &&
            jsxName(n.openingElement.name) === 'SortableTableHead'
          ) {
            context.report({ node: n.openingElement, messageId: 'hand' })
            return
          }
          for (const key of Object.keys(n)) {
            if (key === 'parent') continue
            const child = n[key]
            if (Array.isArray(child)) child.forEach(visit)
            else if (child && typeof child.type === 'string') visit(child)
          }
        }
        node.children.forEach(visit)
      },
    }
  },
}

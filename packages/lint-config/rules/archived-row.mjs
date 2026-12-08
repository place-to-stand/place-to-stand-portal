/**
 * table.md: an archived row is dimmed by one shared class,
 * `ARCHIVED_ROW_CLASS` (`@/lib/table/archived-row`), so every archive list
 * looks the same. The class fades the cells and keeps the select box and the
 * Restore button sharp.
 *
 * A `<TableRow>` that renders a Restore row action (`<RecordRowAction
 * kind='restore'>`) lists an archived record, so its `className` must name
 * `ARCHIVED_ROW_CLASS`. A row that dims itself with its own `opacity-*`
 * class is flagged too: that is how archive lists drifted apart.
 */

import { attrValue, findAttr, jsxName, names, rawStrings } from './utils.mjs'

const TABLE_MD = 'docs/design-system/components/table.md'
const CLASS = 'ARCHIVED_ROW_CLASS'
const OPACITY = /(?:^|[\s:\]])opacity-/

/** True when a Restore row action sits anywhere under the node. */
function hasRestore(node) {
  if (!node || typeof node !== 'object') return false
  if (
    node.type === 'JSXOpeningElement' &&
    jsxName(node.name) === 'RecordRowAction'
  ) {
    const kind = findAttr(node, 'kind')
    const value = kind && attrValue(kind)
    if (value && value.type === 'Literal' && value.value === 'restore')
      return true
  }
  for (const key of Object.keys(node)) {
    if (key === 'parent' || key === 'loc' || key === 'range') continue
    const child = node[key]
    if (Array.isArray(child)) {
      if (child.some(hasRestore)) return true
    } else if (child && typeof child.type === 'string' && hasRestore(child)) {
      return true
    }
  }
  return false
}

export const archivedRow = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Archived table rows use the one shared ARCHIVED_ROW_CLASS',
    },
    schema: [],
    messages: {
      missing: `${TABLE_MD}: this row has a Restore action, so it lists an archived record. Dim it like every other archive list: className={${CLASS}} (or cn(…, isArchived && ${CLASS})) from @/lib/table/archived-row.`,
      handRolled: `${TABLE_MD}: don't dim a table row with your own opacity class. Archived rows use ${CLASS} from @/lib/table/archived-row, so every archive list looks the same.`,
    },
  },
  create(context) {
    return {
      JSXElement(node) {
        if (jsxName(node.openingElement.name) !== 'TableRow') return
        const attr = findAttr(node.openingElement, 'className')
        const value = attr ? attrValue(attr) : null
        if (
          value &&
          rawStrings(value).some(({ value: v }) => OPACITY.test(v))
        ) {
          context.report({ node: attr, messageId: 'handRolled' })
          return
        }
        if (!node.children.some(hasRestore)) return
        if (value && names(value).has(CLASS)) return
        context.report({ node: node.openingElement, messageId: 'missing' })
      },
    }
  },
}

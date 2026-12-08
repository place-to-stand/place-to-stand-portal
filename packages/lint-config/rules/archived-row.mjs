/**
 * table.md: an archived row is dimmed by one shared class,
 * `ARCHIVED_ROW_CLASS` (`@/lib/table/archived-row`), so every archive list
 * looks the same. The class fades the cells and keeps the select box and the
 * Restore button sharp.
 *
 * A `<TableRow>` that renders a Restore row action (`<RecordRowAction>` whose
 * `kind` can be 'restore', literal or in a conditional) lists an archived
 * record, so its `className` must apply `ARCHIVED_ROW_CLASS`, and not behind
 * a negated test (`!isArchived && …`). Such a row may not dim itself with its
 * own `opacity-*` class either: that is how archive lists drifted apart.
 * Rows without Restore (a dragged row fading) are left alone.
 *
 * A sheet's record card (`SheetRecordRow`, `CompanyRecordRow`, …) shows an
 * archived record with its `archived` prop (`ARCHIVED_RECORD_CLASS`), never
 * its own `opacity-*` class.
 */

import {
  attrValue,
  findAttr,
  jsxName,
  names,
  rawStrings,
  staticStrings,
} from './utils.mjs'

const TABLE_MD = 'docs/design-system/components/table.md'
const CLASS = 'ARCHIVED_ROW_CLASS'
/** A bare or `[&>td]:`-style opacity below 100, not a state variant. */
const OPACITY = /(?:^|\s)(?:\[[^\]]*\]:)?opacity-(?!100\b)\d/

function children(node) {
  const out = []
  for (const key of Object.keys(node)) {
    if (key === 'parent' || key === 'loc' || key === 'range') continue
    const child = node[key]
    if (Array.isArray(child)) out.push(...child)
    else if (child && typeof child.type === 'string') out.push(child)
  }
  return out
}

/** True when a Restore row action sits anywhere under the node. */
function hasRestore(node) {
  if (!node || typeof node !== 'object') return false
  if (
    node.type === 'JSXOpeningElement' &&
    jsxName(node.name) === 'RecordRowAction'
  ) {
    const kind = findAttr(node, 'kind')
    const value = kind && attrValue(kind)
    if (value && staticStrings(value).some(s => s.value === 'restore')) {
      return true
    }
  }
  return children(node).some(hasRestore)
}

const isClass = node => node?.type === 'Identifier' && node.name === CLASS
/**
 * `!isArchived`, `!row.deletedAt`: a test that is true for active rows. A
 * double `!!` and other names (`!isActive`) are left alone.
 */
const negated = node =>
  node?.type === 'UnaryExpression' &&
  node.operator === '!' &&
  !(
    node.argument.type === 'UnaryExpression' && node.argument.operator === '!'
  ) &&
  [...names(node.argument)].some(n => /archiv|deleted/i.test(n))

/** True when the class is applied only when a negated test holds. */
function negatedUse(node) {
  if (!node || typeof node !== 'object') return false
  if (
    node.type === 'LogicalExpression' &&
    node.operator === '&&' &&
    isClass(node.right) &&
    negated(node.left)
  ) {
    return true
  }
  if (
    node.type === 'ConditionalExpression' &&
    negated(node.test) &&
    isClass(node.consequent)
  ) {
    return true
  }
  return children(node).some(negatedUse)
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
      negated: `${TABLE_MD}: ${CLASS} is applied behind a negated test, so it dims the active rows and leaves the archived ones sharp. Apply it when the row is archived: cn(…, isArchived && ${CLASS}).`,
      handRolled: `${TABLE_MD}: don't dim an archived row with your own opacity class. Use ${CLASS} from @/lib/table/archived-row, so every archive list looks the same.`,
      recordCard: `${TABLE_MD}: don't dim a sheet record card with your own opacity class. An archived record passes archived={…} (SheetRecordRow and every *RecordRow), which applies ARCHIVED_RECORD_CLASS.`,
    },
  },
  create(context) {
    return {
      JSXElement(node) {
        const element = jsxName(node.openingElement.name)
        if (/RecordRow$/.test(element)) {
          const attr = findAttr(node.openingElement, 'className')
          const value = attr ? attrValue(attr) : null
          if (value && rawStrings(value).some(s => OPACITY.test(s.value))) {
            context.report({ node: attr, messageId: 'recordCard' })
          }
          return
        }
        if (element !== 'TableRow') return
        if (!node.children.some(hasRestore)) return
        const attr = findAttr(node.openingElement, 'className')
        const value = attr ? attrValue(attr) : null
        if (value && rawStrings(value).some(s => OPACITY.test(s.value))) {
          context.report({ node: attr, messageId: 'handRolled' })
          return
        }
        if (!value || !names(value).has(CLASS)) {
          context.report({ node: node.openingElement, messageId: 'missing' })
          return
        }
        if (negatedUse(value)) {
          context.report({ node: attr, messageId: 'negated' })
        }
      },
    }
  },
}

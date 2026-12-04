/**
 * House rules that say "use the component": a Save is never gated on
 * isDirty (rule 6), archive acts at once with Undo (no confirm), list
 * filters are FilterSelect (docs/design-system/README.md). Each message quotes
 * its rule and says what to write instead.
 */
import {
  BUTTONISH,
  README,
  attrValue,
  findAttr,
  jsxName,
  names,
  staticStrings,
} from './utils.mjs'

/**
 * Archive never asks first: it acts at once and its toast offers Undo
 * (`useArchivedToast`). Only a record that has no restore (a lead update)
 * confirms with ArchiveConfirmDialog, and an archive Undo can't fully
 * reverse asks through `useArchiveConfirm`, the one other file allowed.
 */
const NO_RESTORE_FILES = /(lead-update-item|use-archive-confirm)\.tsx$/

export const archiveConfirm = {
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Archive acts at once, with Undo in its toast',
    },
    schema: [],
    messages: {
      archive: `Archive never confirms first: archive at once and show the toast with Undo (useArchivedToast, @/components/table/use-archived-toast), which runs the list's own restore. Only a record with no restore (a lead update) asks, with ArchiveConfirmDialog (docs/design-system/components/dialog.md).`,
    },
  },
  create(context) {
    const file = context.filename ?? context.getFilename()
    if (/archive-confirm-dialog\.tsx$|\/design-system\//.test(file)) return {}
    const noRestore = NO_RESTORE_FILES.test(file)
    return {
      JSXOpeningElement(node) {
        const name = jsxName(node.name)
        if (name === 'ArchiveConfirmDialog') {
          if (!noRestore) context.report({ node, messageId: 'archive' })
          return
        }
        if (name !== 'ConfirmDialog') return
        const title = findAttr(node, 'title')
        if (!title) return
        const texts = staticStrings(attrValue(title))
        if (texts.some(({ value }) => /^\s*Archive\b/.test(value))) {
          context.report({ node, messageId: 'archive' })
        }
      },
    }
  },
}

const DIRTY_NAMES = [
  'isDirty',
  'hasChanges',
  'hasUnsavedChanges',
  'dirty',
  'isPristine',
]

/** Rule 6: Save is always enabled. */
export const saveNotGatedOnDirty = {
  meta: {
    type: 'problem',
    docs: { description: 'House rule 6: never gate Save on isDirty' },
    schema: [],
    messages: {
      dirty: `House rule 6 (${README}): "Sheet and dialog Save is always enabled. Never gate Save on isDirty or has-changes." Disable it only while saving or when a real validation precondition fails. (An inline editor outside a sheet may: say so in an eslint-disable comment.)`,
    },
  },
  create(context) {
    return {
      JSXOpeningElement(node) {
        if (!BUTTONISH.test(jsxName(node.name))) return
        const attr = findAttr(node, 'disabled')
        if (!attr) return
        // Only a Save: a submit button or one labelled "Save…". (Other
        // actions may wait for a save, e.g. sending an invoice, rule 8.)
        const type = findAttr(node, 'type')
        const isSubmit = type && attrValue(type)?.value === 'submit'
        const label = staticStrings(node.parent)
          .map(s => s.value)
          .join(' ')
        if (!isSubmit && !/\bSav(e|ing)\b/.test(label)) return
        const used = names(attrValue(attr))
        if (DIRTY_NAMES.some(n => used.has(n)))
          context.report({ node: attr, messageId: 'dirty' })
      },
    }
  },
}

const FILTER_CONTAINERS = /^(FilterBar|FilterSheet\w*|TableToolbar\w*)$/

/** List filters are FilterSelect (a searchable combobox), never a plain Select. */
export const filterSelect = {
  meta: {
    type: 'problem',
    docs: { description: 'Every list filter is FilterSelect' },
    schema: [],
    messages: {
      select: `List filters (${README}, Surfaces → FilterBar): "Every list filter is FilterSelect … a single-choice filter is a searchable combobox, however short its list … Never a plain Select in a filter bar." Use FilterSelect from components/table-toolbar/filter-select.tsx.`,
    },
  },
  create(context) {
    const filename = context.filename
    const filterFile =
      /filter/i.test(filename.split('/').pop() ?? '') &&
      !/filter-select\.tsx$/.test(filename)
    return {
      ImportDeclaration(node) {
        if (!filterFile) return
        if (
          /(^@placetostand\/ui\/select$|\/components\/ui\/select$)/.test(
            String(node.source.value)
          )
        ) {
          context.report({ node, messageId: 'select' })
        }
      },
      JSXOpeningElement(node) {
        if (jsxName(node.name) !== 'Select') return
        let parent = node.parent && node.parent.parent
        while (parent) {
          if (
            parent.type === 'JSXElement' &&
            FILTER_CONTAINERS.test(jsxName(parent.openingElement.name))
          ) {
            context.report({ node, messageId: 'select' })
            return
          }
          parent = parent.parent
        }
      },
    }
  },
}

const FILTER_MD = 'docs/design-system/components/filter.md'

/**
 * The controls a filter bar may hold. Each one shows a pick and a Reset at
 * once (`useOptimisticFilterValue` / `useFilterResetAt` in
 * components/table-toolbar/optimistic-filter.tsx) and writes the URL through
 * the page's `useListParams` update, never its own router call.
 */
export const OPTIMISTIC_FILTER_CONTROLS = new Set([
  'SearchInput',
  'FilterSelect',
  'FilterCombobox',
  'PersonSelector',
  'ClientSelector',
  'DateRangePicker',
])
const OPTIMISTIC_HOOKS = new Set([
  'useOptimisticFilterValue',
  'useFilterResetAt',
])

/** The JSX elements a child expression renders directly (through ?:, &&, fragments). */
function renderedElements(node, out = []) {
  if (!node) return out
  switch (node.type) {
    case 'JSXElement':
      out.push(node)
      break
    case 'JSXFragment':
      for (const child of node.children) renderedElements(child, out)
      break
    case 'JSXExpressionContainer':
      renderedElements(node.expression, out)
      break
    case 'ConditionalExpression':
      renderedElements(node.consequent, out)
      renderedElements(node.alternate, out)
      break
    case 'LogicalExpression':
      renderedElements(node.right, out)
      break
  }
  return out
}

/**
 * Filters are optimistic (Dec 2026, PR #447: the person picker had been left
 * waiting on the server since #372). A filter bar holds only the optimistic
 * controls, and those controls keep using the shared hook.
 */
export const optimisticFilters = {
  meta: {
    type: 'problem',
    docs: { description: 'Filter bars hold only optimistic filter controls' },
    schema: [],
    messages: {
      control: `${FILTER_MD}: "Filters are optimistic: a pick, a × and Reset show in the field at once." <{{name}}> isn't one of the optimistic filter controls (${[...OPTIMISTIC_FILTER_CONTROLS].join(', ')}). Use one, or make {{name}} use useOptimisticFilterValue and add it to OPTIMISTIC_FILTER_CONTROLS in packages/lint-config/rules/house-rules.mjs.`,
      hook: `${FILTER_MD}: {{name}} is a filter control, so it shows picks and Reset at once through useOptimisticFilterValue or useFilterResetAt (components/table-toolbar/optimistic-filter.tsx). Without it the field waits for the page to reload.`,
      router: `${FILTER_MD}: {{name}} is a filter control: it writes the URL through the caller's useListParams update (passed in as onChange / onSelect / onNavigate), which builds on a filter still loading. Its own router call would drop that one.`,
    },
  },
  create(context) {
    const definedControls = []
    let usesHook = false
    const routerCalls = []
    const checkChildren = (children, container) => {
      for (const child of children) {
        for (const element of renderedElements(child)) {
          const name = jsxName(element.openingElement.name)
          if (!/^[A-Z]/.test(name)) continue
          if (OPTIMISTIC_FILTER_CONTROLS.has(name)) continue
          context.report({
            node: element.openingElement,
            messageId: 'control',
            data: { name, container },
          })
        }
      }
    }
    return {
      JSXElement(node) {
        const container = jsxName(node.openingElement.name)
        if (container !== 'FilterBar') return
        checkChildren(node.children, container)
        const search = findAttr(node.openingElement, 'search')
        if (search?.value) checkChildren([search.value], container)
      },
      'FunctionDeclaration, VariableDeclarator'(node) {
        const name = node.id?.name
        if (name && OPTIMISTIC_FILTER_CONTROLS.has(name)) {
          definedControls.push({ name, node })
        }
      },
      CallExpression(node) {
        if (node.callee.type !== 'Identifier') return
        if (OPTIMISTIC_HOOKS.has(node.callee.name)) usesHook = true
        if (node.callee.name === 'useRouter') routerCalls.push(node)
      },
      'Program:exit'() {
        for (const { name, node } of definedControls) {
          if (!usesHook) {
            context.report({ node, messageId: 'hook', data: { name } })
          }
          for (const call of routerCalls) {
            context.report({ node: call, messageId: 'router', data: { name } })
          }
        }
      },
    }
  },
}

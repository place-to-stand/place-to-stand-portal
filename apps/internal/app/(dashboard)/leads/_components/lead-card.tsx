'use client'

import {
  memo,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from 'react'
import { defaultAnimateLayoutChanges, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  CalendarDays,
  CheckCircle,
  Globe,
  Mail,
  MessageSquareText,
  Phone,
  type LucideIcon,
} from 'lucide-react'

import { CardAssigneeAvatars } from '@/components/cards/card-assignee-avatars'
import { AnchorRow } from './lead-card-anchor-row'
import type { CardEdgeMoves } from '@/components/table/record-context-menu'

import { LeadContextMenu } from './lead-context-menu'
import { ENTITY_ACCENTS, ENTITY_ICONS } from '@/lib/entity-accents'
import { moveCardFocusFrom } from '@/lib/keyboard/list-focus'
import { Tooltip, TooltipContent, TooltipTrigger } from '@pts/ui/tooltip'
import {
  getLeadSourceLabel,
  type LeadSourceTypeValue,
} from '@/lib/leads/constants'
import type { LeadRecord } from '@/lib/leads/types'
import { BOARD_CARD_GHOST_CLASS } from '@/components/board/board-drag'
import {
  BOARD_CARD_SELECTED_CLASS,
  useSelectableCard,
} from '@/components/board/board-selection'
import { cn } from '@/lib/utils'
import { formatPhoneUS } from '@/lib/utils/phone-format'

/**
 * Glyph for the card's top-right source mark; the label lives in the tooltip.
 * The mark sits in a 20px box so it centers on the same axis as the 20px
 * assignee avatar pinned bottom-right.
 */
const LEAD_SOURCE_ICONS: Record<LeadSourceTypeValue, LucideIcon> = {
  REFERRAL: ENTITY_ICONS.lead,
  WEBSITE: Globe,
  EVENT: CalendarDays,
}

type LeadCardProps = {
  lead: LeadRecord
  columnId: string
  canManage: boolean
  onEditLead: (lead: LeadRecord) => void
  disableDropTransition?: boolean
  isActive?: boolean
  /** Send to top / bottom in the card's menu. */
  move?: CardEdgeMoves
}

export const LeadCard = memo(function LeadCard({
  lead,
  columnId,
  canManage,
  onEditLead,
  disableDropTransition = false,
  isActive = false,
  move,
}: LeadCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: lead.id,
    data: {
      type: 'lead',
      columnId,
    },
    disabled: !canManage,
    animateLayoutChanges: args => {
      if (!disableDropTransition) {
        return defaultAnimateLayoutChanges(args)
      }
      return false
    },
  })

  const listenersMap = listeners ?? {}
  const draggableKeyDown = (
    listenersMap as {
      onKeyDown?: (event: KeyboardEvent<HTMLDivElement>) => void
    }
  ).onKeyDown
  const card = useSelectableCard(lead.id, () => onEditLead(lead), listeners)
  const [isMounted, setIsMounted] = useState(false)

  useEffect(() => {
    setIsMounted(true)
  }, [])

  const cleanedAttributes = useMemo(() => {
    if (!attributes) {
      return {}
    }

    const { ['aria-describedby']: _omitDescribedBy, ...rest } = attributes
    void _omitDescribedBy
    return rest
  }, [attributes])

  const shouldDisableTransition = disableDropTransition && !isDragging
  const style: CSSProperties = {
    transform: transform ? CSS.Transform.toString(transform) : undefined,
    transition: shouldDisableTransition
      ? 'none'
      : isDragging
        ? undefined
        : transition,
  }

  return (
    <LeadContextMenu
      lead={lead}
      onEdit={card.open}
      canManage={canManage}
      move={move}
    >
      <div
        ref={setNodeRef}
        style={style}
        data-flip-id={lead.id}
        {...(isMounted ? attributes : cleanedAttributes)}
        {...listenersMap}
        // dnd-kit's attributes set this too; stated so the focus rule sees it.
        tabIndex={0}
        role='button'
        {...card.props}
        onKeyDown={event => {
          draggableKeyDown?.(event)
          if (event.defaultPrevented) {
            return
          }
          if (moveCardFocusFrom(event)) {
            return
          }
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            card.open()
          }
        }}
        className={cn(
          'group bg-card focus-visible:border-ring focus-visible:ring-ring/50 rounded-lg border p-4 text-left shadow-sm transition-[color,background-color,border-color,box-shadow] focus-visible:ring-[3px] focus-visible:outline-none focus-visible:ring-inset',
          canManage ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer',
          // A touch drag starts on press-and-hold; keep iOS from selecting the
          // card's text or opening its callout menu first.
          canManage &&
            'pointer-coarse:select-none pointer-coarse:[-webkit-touch-callout:none]',
          isDragging && BOARD_CARD_GHOST_CLASS,
          isActive && !isDragging && 'border-primary/50 bg-primary/5 shadow-md',
          !isActive && !isDragging && ENTITY_ACCENTS.lead.card,
          card.selected && !isDragging && BOARD_CARD_SELECTED_CLASS
        )}
      >
        <LeadCardContent lead={lead} />
        {card.note}
      </div>
    </LeadContextMenu>
  )
})

function LeadCardContent({ lead }: { lead: LeadRecord }) {
  const assigneeDisplay =
    lead.assigneeName ?? lead.assigneeEmail ?? 'Unassigned'
  const companyDisplay = lead.companyName?.trim()
  const sourceLabel = lead.sourceType
    ? getLeadSourceLabel(lead.sourceType)
    : null
  const sourceDetail = lead.sourceDetail?.trim()
  const SourceIcon = lead.sourceType ? LEAD_SOURCE_ICONS[lead.sourceType] : null
  const sourceSummary = sourceLabel
    ? sourceDetail
      ? `${sourceLabel} · ${sourceDetail}`
      : sourceLabel
    : null
  const openTasksLabel = `${lead.openTaskCount} open ${lead.openTaskCount === 1 ? 'task' : 'tasks'}`
  const updatesLabel = `${lead.updateCount} ${lead.updateCount === 1 ? 'update' : 'updates'}`

  const sourceMark =
    SourceIcon && sourceSummary ? (
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            role='img'
            aria-label={sourceSummary}
            className='text-muted-foreground inline-flex size-5 shrink-0 items-center justify-center'
          >
            <SourceIcon className='size-4' aria-hidden />
          </span>
        </TooltipTrigger>
        <TooltipContent side='top'>{sourceSummary}</TooltipContent>
      </Tooltip>
    ) : null

  // Same 20px box and tooltip as the source mark so the two sit on one axis
  // top-right; a labelled badge in the meta column cost every converted card
  // a row.
  const convertedMark = lead.convertedToClientId ? (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          role='img'
          aria-label='Made a client'
          className='text-success inline-flex size-5 shrink-0 items-center justify-center'
        >
          <CheckCircle className='size-4' aria-hidden />
        </span>
      </TooltipTrigger>
      <TooltipContent side='top'>Made a client</TooltipContent>
    </Tooltip>
  ) : null

  return (
    <>
      <div className='flex items-start justify-between gap-3'>
        <div className='min-w-0 space-y-0.5'>
          <h3 className='text-foreground line-clamp-2 text-sm leading-snug font-semibold'>
            {lead.contactName}
          </h3>
          {companyDisplay ? (
            <p className='text-muted-foreground text-xs font-medium'>
              {companyDisplay}
            </p>
          ) : null}
        </div>
        {convertedMark || sourceMark ? (
          <div className='flex shrink-0 items-center gap-1'>
            {convertedMark}
            {sourceMark}
          </div>
        ) : null}
      </div>
      {/* Same shape as the task card: meta stacks down the left, the
          assignee avatar pins bottom-right without costing a row. */}
      <div className='mt-4 flex items-end justify-between gap-3'>
        <div className='flex min-w-0 flex-1 flex-col gap-2'>
          {lead.contactEmail ? (
            <div className='text-muted-foreground flex flex-wrap items-center gap-2 text-xs'>
              <AnchorRow
                icon={Mail}
                value={lead.contactEmail}
                href={`mailto:${lead.contactEmail}`}
              />
            </div>
          ) : null}
          {lead.contactPhone ? (
            <div className='text-muted-foreground flex flex-wrap items-center gap-2 text-xs'>
              <AnchorRow
                icon={Phone}
                value={formatPhoneUS(lead.contactPhone)}
                href={`tel:${lead.contactPhone}`}
              />
            </div>
          ) : null}
          {/* Same icon row as the task card (comments / attachments / hours):
              linked open tasks and logged updates, hidden when there are none. */}
          {lead.openTaskCount > 0 || lead.updateCount > 0 ? (
            <div className='text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-2 text-xs'>
              {lead.openTaskCount > 0 ? (
                <span
                  className='inline-flex items-center gap-1'
                  aria-label={openTasksLabel}
                >
                  <ENTITY_ICONS.task className='h-3.5 w-3.5' aria-hidden />
                  {lead.openTaskCount}
                </span>
              ) : null}
              {lead.updateCount > 0 ? (
                <span
                  className='inline-flex items-center gap-1'
                  aria-label={updatesLabel}
                >
                  <MessageSquareText className='h-3.5 w-3.5' aria-hidden />
                  {lead.updateCount}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
        <CardAssigneeAvatars
          assignees={
            lead.assigneeId
              ? [
                  {
                    id: lead.assigneeId,
                    name: assigneeDisplay,
                    avatarUrl: lead.assigneeAvatarUrl ?? null,
                  },
                ]
              : []
          }
        />
      </div>
    </>
  )
}

export function LeadCardPreview({ lead }: { lead: LeadRecord }) {
  return (
    <div
      className={cn(
        'bg-card w-full rounded-lg border p-4 shadow-sm',
        ENTITY_ACCENTS.lead.cardStatic
      )}
    >
      <LeadCardContent lead={lead} />
    </div>
  )
}

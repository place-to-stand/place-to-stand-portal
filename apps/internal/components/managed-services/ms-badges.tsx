import { Badge } from '@placetostand/ui/badge'

import {
  MS_FINDING_STATUS_LABELS,
  MS_FINDING_STATUS_TINTS,
  MS_OCCURRENCE_LABELS,
  MS_OCCURRENCE_TINTS,
  MS_RATING_LABELS,
  MS_RATING_TINTS,
  msSeverityLabel,
  msSeverityTint,
} from '@/lib/managed-services/constants'
import type {
  MsFindingStatus,
  MsOccurrenceKind,
  MsRating,
} from '@/lib/managed-services/types'

/** A run's or job's rating. Jobs store it lowercase, runs uppercase. */
export function MsRatingBadge({ rating }: { rating: string }) {
  const key = rating.toUpperCase() as MsRating
  return (
    <Badge variant='outline' className={MS_RATING_TINTS[key]}>
      {MS_RATING_LABELS[key] ?? rating}
    </Badge>
  )
}

export function MsFindingStatusBadge({ status }: { status: MsFindingStatus }) {
  return (
    <Badge variant='outline' className={MS_FINDING_STATUS_TINTS[status]}>
      {MS_FINDING_STATUS_LABELS[status]}
    </Badge>
  )
}

export function MsOccurrenceBadge({ kind }: { kind: MsOccurrenceKind }) {
  return (
    <Badge variant='outline' className={MS_OCCURRENCE_TINTS[kind]}>
      {MS_OCCURRENCE_LABELS[kind]}
    </Badge>
  )
}

export function MsSeverityBadge({ severity }: { severity: string }) {
  return (
    <Badge variant='outline' className={msSeverityTint(severity)}>
      {msSeverityLabel(severity)}
    </Badge>
  )
}

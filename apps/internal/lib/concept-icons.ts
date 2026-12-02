import {
  CodeXml,
  GitPullRequest,
  HeartPulse,
  History,
  ListChecks,
  MessageCircle,
  Paperclip,
  ScanSearch,
  ScrollText,
  ShieldAlert,
  Waypoints,
  type LucideIcon,
} from 'lucide-react'

/**
 * One icon per non-entity concept, so a task card's comment count and the
 * task sheet's Comments heading show the same thing. Entities (task, lead,
 * company…) live in `ENTITY_ICONS`; these are the things records carry.
 */
export const CONCEPT_ICONS = {
  comment: MessageCircle,
  attachment: Paperclip,
  activity: History,
  // Managed services: one per runner job, plus the parts of a report.
  statusJob: GitPullRequest,
  logTraceJob: HeartPulse,
  securityScanJob: ScanSearch,
  followUp: ListChecks,
  connection: Waypoints,
  report: ScrollText,
  // Report areas (health reuses the log trace job's icon).
  codeArea: CodeXml,
  intrusionArea: ShieldAlert,
} as const satisfies Record<string, LucideIcon>

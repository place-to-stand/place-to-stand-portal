// The ? explanations in a run's sidebar: keep them short.

export const RUN_HEALTH_HELP = (
  <>
    <p>How complete this run was:</p>
    <ul>
      <li>files reviewed, and any that weren’t</li>
      <li>services that failed or reported a problem</li>
    </ul>
  </>
)

export const TIMELINE_HELP = (
  <ul>
    <li>Collect: read GitHub, Vercel, Supabase and PostHog.</li>
    <li>Code review: reviewers read the code.</li>
    <li>Flag checks: flagged findings confirmed or dismissed.</li>
    <li>Write-ups: the report written.</li>
  </ul>
)

export const MODELS_HELP = <p>Models used per job</p>

export const COST_HELP = <p>Token usage</p>

export const CODE_SCANNED_HELP = (
  <ul>
    <li>Full codebase: every relevant file.</li>
    <li>Changed files: only files changed since the last scan.</li>
  </ul>
)

export const WORKFLOW_RUN_HELP = <p>Vercel deployment</p>

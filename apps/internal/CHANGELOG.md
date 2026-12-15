# What's new

What changed in the portal, newest week first. The portal shows this file under
What's new in the user menu and Ctrl K, so write for the people who use it, not
for developers.

Add a line only when a change alters how people use the portal: something new
they can do, a step that is gone or works differently, or something they now
find in a different place. Leave out anything that doesn't change what they do:
looks and layout (alignment, spacing, sizes, colors, wording), bug fixes that
make a thing work the way it already should, speed, and anything nobody can see
(dependencies, migrations, lint, tests). Those pull requests say
`Changelog: none`. One change, one short line: what people can now do, not how
it looks.

Format: a `## Week of <Month> <day>, <year>` heading (the Monday), then one
`- **Area:** change` line per change, each on a single line of at most 200
characters, with no other Markdown (the dialog shows it as plain text). The
tests check this, and the Changelog check fails a pull request that changes the
apps or the shared UI packages without a new line here, unless its description
says `Changelog: none`.

## Week of December 14, 2026

- **Managed services:** Connect Resend and set each project's sending domains; health reports then flag failed or bounced emails, failing domains, spam complaints and delays.
- **Managed services:** Claude can now make tasks from findings, or link findings to a task it already made, so they leave To review like the Make tasks button.
- **Managed services:** Claude can decide findings for you, one or several at once (false positive, accepted risk, fixed in production, reopen) with a reason; the finding shows it was via Claude.

## Week of December 7, 2026

- **Tasks:** the Planning panel and its worker dispatch are gone from the task sheet, and task cards no longer show a worker badge.
- **Managed services:** Setup tests services again when a contract's projects change, says Test again when a test is out of date, and lists what the latest run couldn't reach.
- **Managed services:** A task made from findings lists them. Open one from the task to mark it fixed.
- **Managed services:** Claude can list the findings left to review, and shows each finding's task.
- **Managed services:** findings show their task and assignee, and tasked findings leave To review.
- **Managed services:** Make tasks can put the selected findings in one task per project, or one task for all.
- **Managed services:** a running report can be stopped with Cancel run; it's recorded as cancelled by you.
- **Managed services:** a report's run details have ? tooltips explaining what each one means.
- **Managed services:** a report's Findings can be sorted by severity, and Actions → View/download full report shows the report with Copy and Download.
- **Managed services:** a run's sheet shows its run health (files reviewed, what wasn't, service issues) and a timeline of how long each phase took.
- **Managed services:** the reports list shows what's left to review, what's new, what was resolved and any checks that didn't finish, in place of the findings total and summary.
- **Send feedback:** the panel stays open while you click around the portal and open sheets beneath it, and you can drag it out of the way by its header.
- **Send feedback:** add several screenshots to one report, paste or drop in images, and mark up or remove each. The panel steps aside while you get the page ready for the next shot.
- **Feedback:** reports show every picture sent, and Turn into task attaches all of them.
- **Feedback:** sort the list by any column, see who handled which report on the new Activity tab, and find reports whose task is done under Task done.
- **Managed services:** a run's details show the reports run, the code scanned, who started it, the commits it read, what changed files compared against and verdicts reused.
- **Managed services:** a run warns when a check didn't finish and when GitHub, Vercel, Supabase or PostHog had problems while it ran.
- **Managed services:** the Pull request reviews setting moved from Services to Findings in a contract's Setup.
- **Managed services:** every finding has a number (#14) that stays the same across reports; search the Findings list by it.
- **Managed services:** a finding shows which repository or service it was found in, with a link to open it.
- **Managed services:** deciding findings from a report keeps the report open; Refresh updates its ratings and lists.
- **Managed services:** decide several findings at once or turn them into tasks: tick them in a report or on Findings, then Decide or Make tasks.
- **Managed services:** pick an assignee and due date for tasks made from findings, one at a time or with Make tasks on several.
- **Managed services:** a report lists findings marked Fixed in production too, so every finding behind an area's rating is listed.

## Week of November 30, 2026

- **Sign in:** staff set up an authenticator app and enter its code when they sign in; clients can turn it on under Security. Admins reset a lost phone from the person's sheet.
- **Managed services:** run reports and schedules pick areas (Code, Intrusion, Health; all three is a full report), and Code can scan changed files or the whole codebase.
- **Managed services:** a new report shows as New, with a badge in the sidebar and on its contract, until you click Start review or decide a finding.
- **Managed services:** an accepted risk can have its own review date instead of the contract's default.
- **Monthly close:** Open a payee in Payouts to send to see their payroll hours by client, like origination and closer.
- **Managed services:** decide a finding as Fixed in production (the next scan confirms it), Accepted risk (ignored until it expires, set per contract in Setup) or False positive.
- **Managed services:** reports are In review, Reviewed or Archived; the latest report's grade updates as you decide findings, and lists the findings still to review.
- **Managed services:** turn a finding into a task, and save a decision's reason as a memory. Memories can now be edited and archived.
- **Managed services:** agents connected to the portal (Claude, ChatGPT) can read contracts, runs, reports and findings, with links back to each, to turn them into tasks.
- **Managed services:** contracts can now cover our own internal projects, and Connect shows how to make each token and its permissions, with a replace-by date every 90 days.
- **Settings:** Business takes a light-mode and a dark-mode logo and icon (SVG preferred). The app follows your theme; sign-in and emails use the dark one, invoices the light one.
- **Send feedback:** the panel is bigger, and the screenshot shows full width so you can read it before opening it.
- **Feedback:** web addresses in a report's message are links that open in a new tab.
- **Managed services:** a new admin section under Work to monitor client projects on a schedule: start a contract from a company, connect its services, then review each run's findings.
- **Projects:** tasks no longer need accepting. The Review tab is now Archive and lists the project's archived tasks; finished tasks stay in Done.
- **Feedback:** a new Feedback list, and a Feedback tab on each project, collects bugs, requests and questions sent from a project's website, with a marked-up screenshot.
- **Feedback:** turn a report into a task, close it or mark it as spam. Each project chooses in Edit project whether it takes feedback, and from which websites.
- **Send feedback:** report a portal bug, request or question from the user menu or Ctrl K, with a screenshot of the page you can draw on.
- **Submissions:** each one is New until you turn it into a lead, close it or mark it as spam. Turn into lead makes the lead from the submission and opens it.
- **Submissions and Feedback:** close or reopen one from its sheet, or tick rows to close several. The buttons on each row are gone.
- **Archive:** archiving happens at once, with Undo in the toast for 8 seconds. It still asks first for a person who can sign in or a former client.
- **Tasks:** paste a screenshot or file into an open task to attach it.
- **Keyboard:** move through lists and boards with the arrow keys and press Enter to open. Press ? to see every shortcut.
- **Recent items:** the records you opened lately, at the top of Ctrl K and in a new Home widget.
- **Lists:** hover the icon beside a count (people on a company, projects on a client) to see those records.

## Week of November 23, 2026

- **Submissions:** contact form messages that look like spam get a Spam badge and send no emails. Not spam sends the emails they missed; Mark as spam and a Spam filter are there too.

## Week of November 16, 2026

- **What's new:** this list, in the user menu and Ctrl K. A dot on your photo means there's something you haven't seen.
- **@mentions:** type @ in a task description, comment, lead note or lead update to mention a teammate. They get a notification.
- **Editor:** nested bullets (Tab and Shift+Tab), and pasted Markdown turns into formatting.
- **Boards:** select cards with Shift-click or ⌘-click, then set an assignee, set a due date, archive or drag them together.
- **Boards:** right-click a task for Set due date, Send to top and Send to bottom. Leads have Send to top and Send to bottom too.
- **Boards:** Mark as done on task cards.
- **Notifications:** you hear about what others do on your tasks and leads, not your own changes. Archive replaces Clear, so nothing is lost.
- **Help:** Get help in the user menu and Ctrl K shows who built the portal and how to reach them.
- **Reference:** one page with tabs for System health, roles and permissions, notifications, emails, PDFs and chat messages.
- **Account:** your profile, connections and preferences open in one sheet from the user menu.
- **Settings:** a Business tab for the name, logo, address, email senders and time zone.
- **Integrations:** if Google, GitHub, Vercel or Supabase stops accepting your connection, the portal tells you and offers Reconnect.
- **Updates:** an open portal reloads itself after a new release, so nobody works on an old version.

## Week of November 9, 2026

- **Boards:** task and lead boards have a filter bar and status lanes.
- **Ctrl K:** search every record and open its sheet.
- **Tags:** add reusable tags to companies.
- **Lists:** sort any column. Users and Clients have their own pages.
- **Sheets:** warn before you save over someone else's change, and show who else has the record open. Undo and redo work in every sheet.
- **Right-click menus:** set the assignee from the menu.

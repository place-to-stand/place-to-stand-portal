# What's new

What changed in the portal, newest week first. The portal shows this file under
What's new in the user menu and Ctrl K, so write for the people who use it, not
for developers: one line per change, plain words, no PR numbers. Leave out
changes nobody can see (dependencies, lint, tests).

Format: a `## Week of <Month> <day>, <year>` heading (the Monday), then one
`- **Area:** change` line per change, each on a single line, with no other
Markdown (the dialog shows it as plain text). The tests check this, and the
Changelog check fails a pull request that changes the apps without a new line
here, unless its description says `Changelog: none`.

## Week of November 30, 2026

- **Settings:** Business takes a light-mode and a dark-mode version of the logo and the icon. Each shows where it fits: the app follows your theme, sign-in and email headers use the dark one, invoice PDFs the light one, and the icon becomes the browser tab icon. SVGs are preferred: the app shows them as they are, and emails and PDFs get a sharp PNG copy.
- **Managed services:** a new admin-only section under Work for monitoring client projects. Start a contract from a company and its projects, connect GitHub, Vercel, Supabase and PostHog with read-only tokens (kept in Supabase Vault and tested on save), set a schedule, review a first report, then activate it. Each contract shows its runs, findings by area (code, intrusion, health), memory and upcoming runs for the next two weeks.
- **Projects:** tasks no longer need accepting. A project's Review tab is now Archive, next to Activity, and lists the project's archived tasks. Every finished task stays in Done.
- **Send feedback:** the thanks after sending now shows in the feedback panel itself, with a Close button, instead of a note in the corner that closed on its own.
- **Send feedback:** the thank-you after sending is just the thanks; the "Open in Feedback" link is gone.
- **Companies:** the Origination and Closer photos sit in the middle of the row, level with the other columns, instead of a little high.
- **Toasts:** the Undo button lines up with the toast's title, and archiving a feedback report names the report in the toast instead of a bare "Open feedback".
- **Submissions:** each submission is New until you turn it into a lead, close it or mark it as spam, and the list shows who did. Turn into lead makes a new lead from the name, email and message (using the person already on file for that email), then opens it, and the submission shows its lead as a card. Filter the list by state.
- **Feedback:** a report opens in the same two-column layout as a submission: the report on the left, and its task card, state and session on the right. The task shows its report as a card too.
- **Leads:** a lead made from a website submission shows that submission as a card.
- **Sheets:** every record card in a sheet now has two lines: the name, then a detail such as a job title, who a lead is assigned to, a project's task count or a task's project. A record with no detail says what it lacks ("Unassigned", "No job title").
- **Submissions and Feedback lists:** the New dot and the close/reopen buttons on each row are gone. The State column says what each row is; close or reopen from the sheet, or tick rows to close several.
- **Feedback:** a project's feedback settings (Take feedback, the portal's own feedback, website allowlist, widget key) moved to Edit project and save with the project. The Feedback tab now shows just the reports. Only an internal project can take the portal's own feedback, and the switch shows only while no other project has it. The widget key sits above the website allowlist, with a Copy button.
- **Archive:** archiving no longer asks first. It happens at once, and the toast has an Undo button for 8 seconds, everywhere you can archive. It still asks for a person who can sign in or a former client, because Undo can't switch their access back on.
- **Tasks:** paste a screenshot or file into an open task to attach it, as well as dropping it there.
- **Keyboard:** walk lists and boards with the arrow keys and press Enter to open. Down arrow starts at the first row. Press ? to see every shortcut.
- **Recent items:** the records you opened lately, at the top of Ctrl K and in a new Home widget. They're kept in your browser.
- **Lists:** hover the icon beside a count (people on a company, projects on a client) to see the records, as well as the number.
- **Logo:** the logo matches the new website: a solid frame, and the square spins when you hover it.
- **Leads:** Archiving a lead from its sheet now closes it and keeps you on the board, instead of sometimes jumping to the Archive tab with the lead open again.
- **Archive:** archiving a person, task, project, invoice, hour block or submission from its sheet now closes it and keeps you on the list, with the Undo toast. Before, the page could reload (losing the toast) or jump to the Archive tab with the record open again.
- **Reference:** opening Reference from the sidebar no longer flashes an empty gray page first.
- **Fixes:** keyboard shortcut keys, the logo and a few small labels are back to their usual size after a library update shrank their line height.
- **Feedback:** a new Feedback list (and a Feedback tab on each project) collects bugs, requests and questions sent from a project's website, with a marked-up screenshot and a link to the visitor's session. Each report is New until you turn it into a task, close it or mark it as spam, and the list shows who did. Tick several to close or archive them together. Each project chooses whether it takes feedback and from which websites.
- **Send feedback:** report a portal bug, request or question from the user menu or Ctrl K. A screenshot of the page comes attached (switch it off if you like) and you can draw, point, box, write or hide things on it, then move or resize what you added. Bug reports can carry the page's console errors and failed requests, shown on the report. Pick the project these land in from Edit project.
- **User menu:** split into your own settings and Help (Get help, What's new, Send feedback, Keyboard shortcuts), the same groups as Ctrl K.

## Week of November 23, 2026

- **Submissions:** contact form messages that look like spam (sales pitches, bots) get a Spam badge, send no emails and don't count as unacknowledged. Not spam on the submission sends the emails it missed; Mark as spam and the new Spam filter are there too.

## Week of November 16, 2026

- **What's new:** this list, in the user menu and Ctrl K. A dot on your photo means there's something you haven't seen.
- **@mentions:** type @ in a task description, comment, lead note or lead update to mention a teammate. They get a notification.
- **Comments:** the portal asks before it throws away a comment or lead update you haven't posted.
- **Editor:** nested bullets, with Indent and Outdent in the list menu or Tab and Shift+Tab. Pasted Markdown turns into formatting, and comments keep highlights, checklists and headings.
- **Boards:** select cards with Shift-click or ⌘-click, then set an assignee, set a due date, archive or drag them together.
- **Boards:** right-click a task for Set due date, Send to top and Send to bottom. Leads have Send to top and Send to bottom too.
- **Boards:** Mark as done on task cards, and you can drag the next card while the last one is still saving.
- **Notifications:** you hear about what others do on your tasks and leads, not your own changes. Archive replaces Clear, so nothing is lost.
- **Help:** Get help in the user menu and Ctrl K shows who built the portal and how to reach them.
- **Reference:** one page with tabs for System health, roles and permissions, notifications, emails, PDFs and chat messages.
- **Account:** your profile, connections and preferences open in one sheet from the user menu.
- **Settings:** a Business tab for the name, logo, address, email senders and time zone. Invoices show the business address and phone.
- **Integrations:** if Google, GitHub, Vercel or Supabase stops accepting your connection, the portal tells you and offers Reconnect.
- **Companies:** the "+N" after a company's tags shows the hidden tags.
- **Updates:** an open portal reloads itself after a new release, so nobody works on an old version.
- **Fixes:** saving a lead no longer reloads the page, links to archived tasks open, and comments and updates written by AI show "via Claude".

## Week of November 9, 2026

- **Boards:** task and lead boards sit in the page frame with a filter bar, and use status lanes. Dragging is smoother.
- **Ctrl K:** search every record and open its sheet.
- **Tags:** add reusable tags to companies.
- **Lists:** sort any column. Users and Clients have their own pages.
- **Sheets:** warn before you save over someone else's change, and show who else has the record open. Undo and redo work in every sheet.
- **Sheets:** opening a record that's already open goes back to it instead of opening it twice.
- **Right-click menus:** set the assignee from the menu.
- **Phones:** a one-row toolbar and a menu button.
- **Invoices:** the paid alert posts as soon as Stripe confirms payment.
- **Fixes:** dark mode stays on after a refresh, and avatar photos load at once.

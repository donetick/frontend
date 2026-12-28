# Donetick household flow audit

27 December 2026 · Discussion draft · [Open the illustrated report](donetick-flow-audit.pdf)

**I would hold a wider rollout until edits preserve dates and owners, and invitations distinguish waiting guests from active members. The app can currently confirm a change, then silently reverse it when someone edits the title.**

Start with findings 01–03. Then make the first handoff and the paid offer clear before spending more to attract households. The most useful growth test is whether a second person completes shared work and comes back.

Blocker means the app can silently undo work or leave it with someone who cannot act. High means a common action is hard to find, interpret or trust. Medium means a narrower issue with a recovery path. Reach is a judgment based on the steps people must take. No percentage of users or revenue impact was measured.

## Findings at a glance

| ID | Priority | What happened | PDF page |
| --- | --- | --- | --- |
| 01 | Blocker | A rename can undo a due-date change | 2 |
| 02 | Blocker | A rename can reverse a handoff | 3 |
| 03 | Blocker | A waiting guest can get real work | 4 |
| 04 | High | “Give to someone else” offers only me | 5 |
| 05 | High | The third person meets a surprise limit | 6 |
| 06 | High | A saved reminder looks deliverable | 7 |
| 07 | High | Get started leads to a sign-in form | 8 |
| 08 | High | The invitation loses its context | 9 |
| 09 | High | The invitation disappears after task one | 10 |
| 10 | High | Two open screens disagree about the work | 11 |
| 11 | High | The same task changes shape and meaning | 12 |
| 12 | High | Success messages intercept navigation | 13 |
| 13 | Medium | The calendar and row menus need context | 14 |
| 14 | Medium | Done becomes Archived immediately | 15 |

## 01 · A rename can undo a due-date change

**Blocker** · Scheduling · [Screenshots on page 2](donetick-flow-audit.pdf#page=2)

Open a task due today, go back, then choose Schedule → Tomorrow from its row. Reopen it immediately and change only the title. Home initially says “Tomorrow” but detail says “Today.” The rename saves the old date. This happened twice, once from Today and once from Home.

For task 8 the stored due time changed from 29 Dec 04:59 UTC to 28 Dec 04:59 UTC on rename. That moves the deadline from Monday night to Sunday night in New York. A reload confirmed the rollback. History added a reschedule the user never requested.

**Proposed check** — Change the date in any list, edit only the title, then reload. The latest date must survive in every view and history must show only the intended reschedule.

## 02 · A rename can reverse a handoff

**Blocker** · Ownership · [Screenshots on page 3](donetick-flow-audit.pdf#page=3)

Open a shared recurring task assigned to Jamie. Return to Home, open the row menu and give the task to Alex. Reopen it, change only its name, and reload. The row first showed Alex, detail still showed Jamie, and the renamed task went back to Jamie.

The local database confirmed task 7 changed from Alex (1) after the handoff to Jamie (2) after the rename. One person on one device can trigger this. A household could do the work twice or miss it entirely.

**Proposed check** — Keep the latest assignee and rotation through unrelated edits. Repeat the test from Home, Today, Tasks and the desktop detail pane. Check with both accounts.

## 03 · A waiting guest can get real work

**Blocker** · Circle membership · [Screenshots on page 4](donetick-flow-audit.pdf#page=4)

Send a link and have a new user request access. Before approving, refresh the organizer’s Home. Jamie appeared as “All clear.” Quick add offered Jamie without a pending label. “Buy milk” saved against Jamie and survived a reload while Jamie still saw the waiting screen.

The organizer sees a successful handoff that the recipient cannot act on. Before refresh there was no request prompt on the already-open Home. After refresh, Circle settings counted Jamie both as a request and in Members. Approval itself worked and Jamie then saw the task.

**Proposed check** — Separate requests from active members everywhere. Give admins a visible Review request action, exclude pending people from assignment and rotation, and verify the server enforces the same rule.

## 04 · “Give to someone else” offers only me

**High** · Delegation · [Screenshots on page 5](donetick-flow-audit.pdf#page=5)

Assign a one-off task to Jamie alone. As Jamie, tap your name in detail. The handoff sheet lists only Jamie. Sam got the same dead end from the task menu as a solo user. A member also sees a read-only date with no indication of who can change it.

Selecting one person establishes who can do the work as well as who has it now. When Alex chose Several people and included both users, Jamie could give the task back. The picker does not make that consequence clear at creation.

**Proposed check** — Distinguish current owner from possible substitutes. If no alternate is eligible, explain why and offer an appropriate next step, such as asking the creator or inviting someone. Keep existing permissions intact.

## 05 · The third person meets a surprise limit

**High** · Paid conversion · [Screenshots on page 6](donetick-flow-audit.pdf#page=6)

After Jamie joined, Taylor followed the original link and requested access. Taylor saw an ordinary wait. The admin saw a full circle, two included members and a Members count of three. “Accept” opened a $39/year offer. Taylor stayed on the waiting screen when Alex cancelled.

The offer says “add more” without stating capacity, who benefits or whether the request will resume. It mentions photos twice and includes “Tasks that start from a Thing.” The price is clear. The outcome a family is buying is unclear.

**Proposed check** — Show available places before sharing and before requesting. Use an explicit upgrade action at capacity. State the verified paid limit and coverage, preserve the request through checkout, and give both parties a clear status after cancellation.

## 06 · A saved reminder looks deliverable

**High** · Reminders · [Screenshots on page 7](donetick-flow-audit.pdf#page=7)

Create a timed task on the web with a new account. “Reminder when due” appears automatically. Choosing one day before opens Plus and says Free users are reminded on the due date. In web Notifications the switch says mobile only and the new account has zero registered devices.

The reminder schedule is visible even when no delivery route has been confirmed. This risks a missed expectation, especially for bills. No delivery failure was measured. Cancelling the upgrade correctly preserved the due-time selection.

**Proposed check** — Show timing and destination together. If no channel is ready, offer device setup or another supported route before selling additional timings. Verify actual delivery separately on a real phone.

## 07 · Get started leads to a sign-in form

**High** · Acquisition · [Screenshots on page 8](donetick-flow-audit.pdf#page=8)

The mobile marketing hero gives GitHub nearly the same space as Get started. The latter targets /chores. A fresh browser at that app route landed on Sign in, with My account and Linked account tabs. The email signup link sits below the entire form.

New users must infer what a linked account means and locate “Create one.” Email signup then asks for both email and username. The hosted flow asks an optional attribution question before showing a first task. These are opportunities to test, not measured drop-off.

**Proposed check** — Test a direct Create account route with a visible returning-user link. Keep linked access available with a short explanation. Compare first tasks created per new visitor before moving or removing questions.

## 08 · The invitation loses its context

**High** · Invitations · [Screenshots on page 9](donetick-flow-audit.pdf#page=9)

The share preview promises a personal message from Alex. In the browser copy fallback, the clipboard contained just a link. Opening it signed out showed an invite code and a sample “Kitchen deep clean” with rotating names. Jamie learned the actual circle name after requesting access.

The sample can be mistaken for the household being joined. The sender is not told to expect approval. “Message the admin” also copied a bare settings link here, with a toast explaining that the guest must send it. That link correctly highlighted the request for Alex.

**Proposed check** — Match the preview to the sharing method. Explain the approval step to both sides. Include safe sender context in the shared message and clearly identify sample content. Let the recipient check the destination before submitting.

## 09 · The invitation disappears after task one

**High** · First task · [Screenshots on page 10](donetick-flow-audit.pdf#page=10)

Choose Just me → Just my to-dos, skip typing and continue. At 375 × 812 the fixed entry bar covered part of Invite people. While creating a task, “Who does it?” offered only Sam or Anyone. Saving the first undated task removed the empty-state invitation.

Sam now sees “You’re all caught up” and a No date count. The task title and the invite action are both out of sight. Inviting remains possible from the profile menu or More → Settings → Circle, but those paths require knowing where to look.

**Proposed check** — Let someone invite from the assignee picker and return to the draft. Keep a visible route to invite after task one, and show the first undated task by name or provide a direct way to open it.

## 10 · Two open screens disagree about the work

**High** · Cross-device use · [Screenshots on page 11](donetick-flow-audit.pdf#page=11)

While Jamie kept Buy milk open, Alex reassigned it and moved its due date. Jamie still saw the old owner, old date and Mark as done until a reload. Separately, the desktop Today tab showed no tasks after Alex created a due-today task on mobile. Reloading revealed it.

These were free accounts without live updates enabled. This is separate from the same-device overwrites. A quiet sync icon gives no indication of how old the displayed data is. We did not attempt a conflicting completion.

**Proposed check** — Refresh on return and before acting on potentially outdated work. Provide a clear refresh path. Test two clients with live updates both off and on. Basic correctness should be independent of a paid live feed.

## 11 · The same task changes shape and meaning

**High** · Home and Tasks · [Screenshots on page 12](donetick-flow-audit.pdf#page=12)

Home showed “2 Coming up” above three rows under “Coming up.” The count covers tomorrow and the list includes today. Today uses a small check on the left. Tasks moves completion to the right, adds an initial and floating tags, and replaces the bottom entry field with a plus at lower left.

The check measures 32 × 32 CSS pixels on Home and 50 × 50 in Tasks. A due label measured 10 px on Home and 14 px in Tasks. Amber #F3AE1A on #FEF8E1 measured 1.81:1. View all measured 2.43:1 on white. PRODUCT.md specifies 44 px targets and 4.5:1 body contrast.

**Proposed check** — Label the count Tomorrow and the list Today and tomorrow, or use the same time range. Standardize the location and hit area of completion and creation. Check contrast in both themes and on small screens.

## 12 · Success messages intercept navigation

**High** · Mobile controls · [Screenshots on page 13](donetick-flow-audit.pdf#page=13)

Create a task or approve a join request, then immediately tap Tasks. The temporary message stretches across the bottom tabs and intercepted taps in both tests. On the Tasks screen, the floating plus also sat over the lower date or avatar area at normal scroll positions.

The natural next step after setup is to inspect the result. The app can appear unresponsive just after it succeeds. By comparison, the task detail screen already positions its Undo message above the persistent action bar.

**Proposed check** — Reserve space for fixed controls. Put messages above navigation and keep tabs tappable. Test at 360, 375 and 390 px widths with the keyboard up and down, including longer translated strings.

## 13 · The calendar and row menus need context

**Medium** · Dates and menus · [Screenshots on page 14](donetick-flow-audit.pdf#page=14)

Selecting Tuesday 29 December produced the right date under a January 2027 heading. The two-week grid crosses months but shows one month name. Separately, Schedule offered Remove due date on an undated task. Its menu also offered Skip this time on a one-off task.

Moving the last undated task to Today emptied Unplanned. The app then explained that tasks without a project show up there. No date, Unplanned and No Due Date describe the same filter. A successful move looks like a project problem.

**Proposed check** — Label both months in a split grid. Show actions appropriate to the task state, explain which occurrence a repeat edit changes, and use filter-specific empty text with a way to see the moved item.

## 14 · Done becomes Archived immediately

**Medium** · Completion and history · [Screenshots on page 15](donetick-flow-audit.pdf#page=15)

Complete a one-off task from detail. The success message says Task completed, but the permanent banner says archived. The date becomes No due date and the main action becomes Unarchive. Searching again from a fresh search excluded the item until Include archived tasks was selected.

Someone checking who did the work may think it disappeared. The full history of Buy milk showed a reschedule but no handoffs, even after Jamie gave it back. Completion and rescheduling both appeared later. Search did recover the archived task.

**Proposed check** — Lead with who completed it and when. Explain where finished tasks live, distinguish Undo from Unarchive, and show the previous and new owner for a handoff. Preserve the one-tap completion path.

## What already works

**Quick capture** — “Buy milk tomorrow at 5pm” became Buy milk with the right time. “Walk the dog every day at 8pm” survived More options with the time, daily repeat, reminder and two-person order intact. Keep this short path.

**Joining and rotating** — The invitation survived signup. After approval, the waiting page advanced automatically. A declined request offered recovery. With both people eligible, delegation worked. Completing the daily task moved it to Jamie for the next night at the edited time. Undo restored Alex and the prior day.

**Offline and desktop** — Offline completion showed a pending state, then synced and rotated the task when connectivity returned. The success message briefly still said it would sync later. The desktop split view kept the list visible while opening a task. Retain these behaviors and update the connectivity message on reconnect.

## What to decide before building

**01   Which handoffs are allowed?** — My recommendation is to keep eligibility explicit. Explain it when a creator chooses one person. Let eligible members take over, let other members ask the creator for a change, and keep pending users out of the roster. Decide whether a single assignee should be able to hand work back to the creator by default.

**02   What should a paying household get?** — Put the actual member allowance, who is covered and what happens to the open request above the Subscribe button. Confirm the entitlement with billing before publishing a number. Show the relevant outcome first for reminder upgrades too. There is no evidence here to justify changing the price.

**03   What merits an experiment?** — Test the direct signup route and an invite action inside the task draft separately. Keep the attribution question optional. Use the first successful two-person task as the primary signal and watch solo task completion as a guardrail.

## How to measure the next release

**Acquisition and first value** — Compare signed-out Get started visits → signup completed → first saved task in 24 hours. Separate invitees from organizers and typed tasks from suggestions. Count distinct people at each step so a four-task starter pack does not look like four activations.

**Shared use and retention** — Among new circles that invite, measure request, approval and first completion by a second member within seven days. Track the delay between each step and whether both members act again in week two. Separate pending, declined and capacity-blocked requests.

**Purchase and recovery** — By upgrade reason, measure offer shown → checkout started → payment confirmed → original action completed. Check dismissals, failed checkouts, cancellation and recovery. A purchase that still leaves Taylor waiting is an incomplete outcome.

## Evidence and limits

**Test environment** — 27 December 2026 · Donetick web 1.2.89 · frontend 7a4ffe13 · local Go backend 4ae4d4e · isolated SQLite. Four fictional accounts. Chromium, English, light theme, New York time. Mobile layouts from 360 to 390 CSS pixels wide and desktop at 1366 × 820. All names, codes and tasks in the pictures are local test data.

**Coverage** — Used local web flows with hosted-style flags, including a local URL alias for official-instance onboarding. The initial localhost path also showed privacy and Bridge screens. Checked the marketing target separately at the local app route. External requests were blocked. No real invitations, charges, Google sign-in, native share, push delivery or app-store purchases were tested.

**Interpretation** — The connected analytics project was for another app. No user behavior data was used. The proposed measures are definitions for discussion. They have no baseline here. The audit covers the main household workflows, with no claim of exhaustive device, localization, accessibility or billing coverage.

## Where to investigate

These are starting points for a later change. No implementation changes were made.

- 01–02 · [useChoreActions.js](../src/views/Chores/hooks/useChoreActions.js) — List actions invalidate the plural chores query. Inspect the date and assignment paths and the separate single-task cache.
- 01–02 · [ChoreQueries.jsx](../src/queries/ChoreQueries.jsx) — useChore reads a separate chore + ID key. QueryClient.js sets a five-minute default freshness window.
- 01–02 · [useTaskSave.js](../src/views/ChoreEdit/detail/useTaskSave.js) — The save queue sends a whole task. Trace how a newer field survives an unrelated edit, including after an offline replay. This is the suspected mechanism. The rollback itself was verified.
- 03–04 · [useHomeSummary.js](../src/views/Home/useHomeSummary.js) — Home excludes self but does not filter the member strip by active status. Compare CircleSettings and ChoreModals.
- 03–04 · [ChoreModals.jsx](../src/views/Chores/components/ChoreModals.jsx) — Compare the list picker with ChoreView.jsx and detail/sheets/WhoSheet.jsx. Single selection replaces the eligible roster.
- 05–06 · [SubscriptionModal.jsx](../src/components/SubscriptionModal.jsx) — Check the reason-specific introduction, shared feature list and yearly plan against entitlements and notification settings.
- 07–09 · [HomeHero.jsx](../src/views/Landing/HomeHero.jsx) — Check the Get started destination, utils/InviteLink.js copy fallback and views/Home/HomeView.jsx empty state.
- 10–12 · [RealTimeSettings.jsx](../src/components/RealTimeSettings.jsx) — Distinguish paid live updates from normal refresh. Compare home and task controls against PRODUCT.md.
- 13–14 · [DueCalendar.jsx](../src/views/components/DueCalendar.jsx) — The compact grid uses the month of the first week’s end. See MyChores.jsx for the no-project fallback and ChoreView.jsx for archive and history.
- Metrics · [eventSchemas.js](../src/analytics/eventSchemas.js) — Existing names include signup_completed, starter_tasks_added, invite_shared, chore_created, chore_completed and paywall_shown. Copying a code is a separate path. paywall_result is emitted in NativePaywall.js. Verify web checkout and server confirmation before interpreting conversion. Use consented, aggregate data without task names or invite codes.

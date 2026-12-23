# Away: behaviour and API contract

Shared by the backend (`donetick`) and frontend. Name in the UI: **Away** (never
"vacation" as the feature name). Free for everyone, no Plus gate.

Away belongs to a **person**, not a task. A person is away from a start date
until their first day back. Tasks work themselves out from that; nothing is
chosen per task.

## 1. Dates

- `startDate` and `returnDate` are civil dates (`YYYY-MM-DD`) in the period's
  `timezone` (IANA, sent by the client).
- Away window: `[startDate 00:00, returnDate 00:00)`. `returnDate` is the
  **first day back**, so tasks due that day are normal. UI label: "First day back".
- `returnDate: null` means open-ended.
- One scheduled or active period per user per circle.

## 2. What happens to tasks

Concerns active tasks with a due date that falls while the person is away, or
that are already overdue. For an open-ended period only tasks due within the next
7 days, looked at again as time passes. Tasks without a due date, archived tasks
and tasks pending approval are left alone. A scheduled period does nothing until
it starts.

| Task                                                          | While its person is away                                                                                                                          |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rotates (any strategy but the two below)                      | Goes to the next available person, for good. On hold only when everybody in it is away. Without assignees, it goes round everybody who can see it |
| `keep_last_assigned`, or `no_assignee` with somebody assigned | On hold                                                                                                                                           |
| Unassigned ("Anyone")                                         | Unchanged. On hold only when everybody who can see it is away                                                                                     |

A passed-on turn does **not** come back when the person returns.

**On hold** means: no reminders, never overdue, still completable. The due date
does not move while on hold.

## 3. Coming back

Happens at `returnDate`, or at once with "I'm back". Holds are cleared. A held
task whose date has passed gets a new one:

1. the next date of its own schedule, if that is less than 7 days after the
   return day;
2. otherwise the return day at its usual time, or the next day if that time has
   passed.

Other held tasks keep their date. Cancelling a scheduled period changes no tasks.

## 4. API (`/api/v1`)

```ts
type Away = {
  id: number
  userId: number
  startDate: string // YYYY-MM-DD
  returnDate: string | null // first day back
  timezone: string
  status: 'scheduled' | 'active'
  createdBy: number
}
```

| Request              | Body                                           | Response                                                                  |
| -------------------- | ---------------------------------------------- | ------------------------------------------------------------------------- |
| `GET /away`          |                                                | `{ res: Away[] }` scheduled and active, whole circle                      |
| `POST /away`         | `{ userIds, startDate, returnDate, timezone }` | `201 { res: Away[] }` one per user, all or nothing                        |
| `PUT /away/:id`      | `{ startDate, returnDate, timezone }`          | `{ res: Away }`                                                           |
| `POST /away/:id/end` |                                                | `{ res: { id, status: 'ended' } }` active: back now; scheduled: cancelled |

- Changing `startDate` of an active period is ignored.
- Errors: `{ error: string }` with 400 (bad people, dates or timezone,
  `returnDate` not after `startDate` or already past), 403, 404, 409 (already has
  a period).

**Permission:** anyone for themselves (children included), admins and managers
for any member of their circle, a parent for their sub-accounts.

**Timing:** creating, editing or ending a period applies to tasks before the
response returns, and so does completing or approving a task. After any other
change to a task it can take up to a minute until it is moved or held.

### Task fields

Every task payload (list, single, sync delta) has:

```ts
onHold: boolean
onHoldUntil: string | null // RFC3339 return moment; null when open-ended
```

Any change to them or to the assignee bumps `syncVersion`, so offline clients
receive it. An older server has no `/away` (404): the frontend then hides the
feature completely.

### Realtime

`away.updated` with `{ circleId }` when any period is created, changed, starts or
ends. Affected tasks also send the usual chore updates.

## 5. Notifications

- On-hold tasks have no reminders, for anyone.
- An away person gets no due reminders, assignment notices or digests. Approval
  requests and nudges still arrive.
- Whoever a task is passed on to gets the normal assignment notification, one per
  task.
- Native apps plan their own reminders, so the frontend applies the same rules
  locally, including dates inside a period that is scheduled but not started.

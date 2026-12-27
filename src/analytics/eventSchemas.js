// Every event has an explicit property allowlist. Unknown events are
// dropped entirely; unknown or mistyped properties are dropped individually.
// This is the mechanism (not just a convention) that keeps user-generated
// content and PII out of PostHog — see spec.md sections 2, 14, 22.

// Attached to every event so cohort analysis (e.g. "do Plus accounts behave
// differently") works without every call site having to pass them.
const COMMON_PROPS = {
  is_plus_account: 'boolean',
  circle_member_count: 'number',
}

const withCommon = props => ({ ...props, ...COMMON_PROPS })

// Keep synchronized with PAYWALL_REASON and NATIVE_PAYWALL_INVOKER.
const PAYWALL_INVOKER_SCHEMA =
  'enum:onboarding,account_settings,settings,advanced_reminders,' +
  'reminder_channels,history_window,thing_triggers,project_limit,' +
  'quick_filter_limit,file_upload,calendar_sync,realtime_sync,webhooks,' +
  'api_tokens,child_accounts,circle_member_limit,unknown'

// Keep synchronized with TEMPLATE_ENTRY_POINT in src/data/taskTemplates.js.
const TEMPLATE_ENTRY_POINT_SCHEMA =
  'enum:empty_state,project_empty_state,home_empty_state,onboarding,add_task,' +
  'settings,navigation,direct_link,developer,unknown'

// Every screen of the first-run flow, in order. slide_* are the carousel, and
// have to match SLIDES in OnboardingView.jsx. slide_reminders is only sent by
// older builds.
// After signup the official instance shows heard_about (the attribution
// question) and self-hosted shows privacy.
const ONBOARDING_STEP_SCHEMA =
  'enum:slide_problem,slide_capture,slide_views,slide_circle,' +
  'slide_reminders,get_started,signup,heard_about,privacy,circle_setup,circle_waiting,starter,' +
  'starter_review,starter_typed,starter_reminders,circle_invite,bridge,ready'

export const EVENT_SCHEMAS = {
  onboarding_started: withCommon({}),
  onboarding_completed: withCommon({}),
  onboarding_step_viewed: withCommon({ step: ONBOARDING_STEP_SCHEMA }),
  onboarding_skipped: withCommon({ step: ONBOARDING_STEP_SCHEMA }),
  // A new account, however it was made. Google, Apple and OIDC create the
  // account on first sign-in, so for those this is inferred from the
  // account's age (see utils/PostAuth.js).
  signup_completed: withCommon({
    method: 'enum:email,google,apple,oauth2',
  }),
  // `method` is what the device did: the native share sheet, or a copied link
  // where sharing is unavailable. A share sheet that was opened and then
  // cancelled is not counted.
  invite_shared: withCommon({
    source: 'enum:onboarding,circle_settings',
    method: 'enum:shared,copied',
  }),
  onboarding_option_selected: withCommon({
    option: 'string',
    step: 'string',
  }),
  // Sent when starter tasks are saved: whether they were typed in or picked
  // from our suggestions, and who they are for. If only some could be saved,
  // trying again sends another one for the rest. `household` is missing when
  // that question was left blank. Never the task names.
  starter_tasks_added: withCommon({
    task_source: 'enum:typed,suggested',
    // Keep synchronized with HOUSEHOLD_TYPES in src/data/starterTasks.js.
    household: 'enum:solo,partner,roommates,family',
    task_count: 'number',
  }),
  paywall_result: withCommon({
    invoker: PAYWALL_INVOKER_SCHEMA,
    result: 'enum:CANCELLED,ERROR,NOT_PRESENTED,PURCHASED,RESTORED',
    // Only on ERROR: the RevenueCat/plugin code and message (SDK text).
    error_code: 'string',
    error_message: 'string',
  }),
  // A paywall request dropped because one is already being presented (see
  // presentNativePaywall). Counted so double-gates stay visible.
  paywall_request_ignored: withCommon({
    invoker: PAYWALL_INVOKER_SCHEMA,
    reason: 'enum:already_presenting',
  }),

  chore_created: withCommon({
    has_due_date: 'boolean',
    has_assignee: 'boolean',
    has_labels: 'boolean',
    has_description: 'boolean',
    has_recurrence: 'boolean',
    recurrence_type: 'string',
    priority: 'number',
    // quick_add/voice/scan/share = the AddTaskModal popup; full_page/clone =
    // the dedicated create page (ChoreEdit.jsx with no existing chore id).
    source:
      'enum:quick_add,voice,scan,share,full_page,clone,bulk_import,starter,' +
      'starter_typed',
  }),
  // Sent once the server accepts a completion, so an offline completion
  // counts when it syncs, not when it was tapped.
  chore_completed: withCommon({}),
  chore_updated: withCommon({
    has_due_date: 'boolean',
    has_assignee: 'boolean',
    has_labels: 'boolean',
    has_description: 'boolean',
    has_recurrence: 'boolean',
    recurrence_type: 'string',
    priority: 'number',
  }),

  thing_created: withCommon({}),
  project_created: withCommon({}),
  filter_created: withCommon({}),

  // The template library funnel. `entry_point` is the surface that opened it,
  // and it rides along to the later events so each placement can be judged on
  // what it actually produced rather than on how many times it was tapped.
  // Task creation itself is already covered by chore_created source=bulk_import.
  // `template_id` and `category` are catalog identifiers from
  // src/data/taskTemplates.json, never user-generated text.
  template_library_opened: withCommon({
    entry_point: TEMPLATE_ENTRY_POINT_SCHEMA,
  }),
  template_selected: withCommon({
    entry_point: TEMPLATE_ENTRY_POINT_SCHEMA,
    template_id: 'string',
    category: 'string',
  }),
  template_import_started: withCommon({
    entry_point: TEMPLATE_ENTRY_POINT_SCHEMA,
    template_id: 'string',
    task_count: 'number',
    custom_task_count: 'number',
    reminder_count: 'number',
  }),
  // Every task in the import was saved or queued offline. task_count covers all
  // named items, so it can exceed the count on template_import_started.
  template_import_completed: withCommon({
    entry_point: TEMPLATE_ENTRY_POINT_SCHEMA,
    template_id: 'string',
    task_count: 'number',
  }),
  // A search that settled on nothing. The text itself is never sent.
  template_search_empty: withCommon({
    entry_point: TEMPLATE_ENTRY_POINT_SCHEMA,
    category: 'string',
  }),

  localization_setting_changed: withCommon({
    setting: 'enum:language,date_format,time_format,first_day_of_week',
    value: 'string',
  }),

  analytics_enabled: withCommon({
    source: 'enum:onboarding,settings',
  }),

  feedback_prompt_shown: withCommon({
    source: 'enum:auto,settings',
    shown_count: 'number',
  }),
  // `step` separates "closed without answering" from "answered, then
  // abandoned the details form" — two very different signals.
  feedback_prompt_dismissed: withCommon({
    source: 'enum:auto,settings',
    shown_count: 'number',
    step: 'enum:sentiment,details',
    sentiment: 'enum:love,okay,issues',
  }),
  // Why an eligible-looking user never saw the prompt. Reports only the
  // first failed gate, and at most once per app session — see
  // FeedbackPrompt.jsx.
  feedback_prompt_suppressed: withCommon({
    blocker:
      'enum:opted_out,too_few_completions,recent_error,new_account,cooldown,same_version',
  }),
  feedback_sentiment_selected: withCommon({
    sentiment: 'enum:love,okay,issues',
  }),
  // The native OS review dialog. `requested` only means the request went
  // through — the OS never tells us whether it actually showed anything.
  feedback_review_requested: withCommon({
    requested: 'boolean',
  }),
  feedback_review_action: withCommon({
    action: 'enum:github,appStore,playStore',
    sentiment: 'enum:love,okay,issues',
  }),
  feedback_submitted: withCommon({
    category:
      'enum:bugs,missingFeature,tooComplicated,slow,notifications,ai,other',
    has_message: 'boolean',
    result: 'enum:sent,failed,unconfigured,misconfigured,self-hosted',
    sentiment: 'enum:love,okay,issues',
  }),

  // Which paywall was shown and where the user invoked it.
  paywall_shown: withCommon({
    provider: 'enum:stripe,revenuecat',
    invoker: PAYWALL_INVOKER_SCHEMA,
  }),
}

export const ERROR_SCHEMAS = {
  // No message/stack field here by design — those come from the real Error
  // object passed to posthog.captureException() itself, not from this
  // sanitized properties bag. This schema only classifies how it was caught.
  frontend_error: {
    source: 'enum:window_error,unhandled_rejection,paywall',
  },
}

const MAX_STRING_LENGTH = 200
// Defense in depth: operation/endpoint-like strings must never carry a query
// string even though callers are expected to have already stripped one.
const containsQueryOrDisallowedChars = value => /[?&=]/.test(value)

const isValidValue = (value, type) => {
  if (value === null || value === undefined) return false

  if (type === 'boolean') return typeof value === 'boolean'
  if (type === 'number') return typeof value === 'number' && !isNaN(value)

  if (type.startsWith('enum:')) {
    const allowed = type.slice('enum:'.length).split(',')
    return typeof value === 'string' && allowed.includes(value)
  }

  if (type === 'string') {
    return (
      typeof value === 'string' &&
      value.length <= MAX_STRING_LENGTH &&
      !containsQueryOrDisallowedChars(value)
    )
  }

  return false
}

/**
 * Drops the whole event if its name isn't recognized, then drops any
 * property that isn't in the schema or fails its type/enum check. Never
 * throws — a malformed call site loses data, it never crashes the app.
 */
export const sanitizeProperties = (schemas, eventName, properties = {}) => {
  const schema = schemas[eventName]
  if (!schema) {
    if (import.meta.env.DEV) {
      console.warn(`analytics: unknown event "${eventName}", dropping`)
    }
    return null
  }

  const sanitized = {}
  for (const [key, value] of Object.entries(properties || {})) {
    const type = schema[key]
    if (!type) {
      if (import.meta.env.DEV) {
        console.warn(
          `analytics: dropping unknown property "${key}" on "${eventName}"`,
        )
      }
      continue
    }
    if (!isValidValue(value, type)) {
      if (import.meta.env.DEV) {
        console.warn(
          `analytics: dropping invalid property "${key}" on "${eventName}"`,
        )
      }
      continue
    }
    sanitized[key] = value
  }
  return sanitized
}

export const sanitizeEventProperties = (eventName, properties) =>
  sanitizeProperties(EVENT_SCHEMAS, eventName, properties)

export const sanitizeErrorProperties = (errorType, properties) =>
  sanitizeProperties(ERROR_SCHEMAS, errorType, properties)

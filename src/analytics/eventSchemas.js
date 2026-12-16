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

// Which onboarding flow produced the event. The native flow and the shorter
// web flow convert very differently, so every funnel event carries it rather
// than relying on `platform` alone — a native build can run the web flow if
// purchases are unavailable, and the two must stay distinguishable.
const ONBOARDING_FLOW_SCHEMA = 'enum:native,web'

// Keep synchronized with TEMPLATE_ENTRY_POINT in src/data/taskTemplates.js.
const TEMPLATE_ENTRY_POINT_SCHEMA =
  'enum:empty_state,project_empty_state,settings,direct_link,developer,unknown'

export const EVENT_SCHEMAS = {
  // The acquisition funnel. `platform` (web/ios/android) is registered as a
  // PostHog super-property in analytics/index.js, so it rides on all of these
  // without being declared here — declaring it would be harmless but it would
  // also imply call sites are expected to pass it, and they are not.
  onboarding_started: withCommon({ flow: ONBOARDING_FLOW_SCHEMA }),
  onboarding_completed: withCommon({
    flow: ONBOARDING_FLOW_SCHEMA,
    // Whether the user actually created a chore on the way through, so
    // completion can be read against the step that was meant to drive it.
    added_first_chore: 'boolean',
  }),
  onboarding_skipped: withCommon({
    flow: ONBOARDING_FLOW_SCHEMA,
    // The step the user bailed from — the whole point of the event.
    step: 'enum:intro,heard_about,circle_setup,first_chore,ready,paywall',
  }),
  onboarding_option_selected: withCommon({
    option: 'string',
    step: 'string',
  }),
  account_created: withCommon({
    flow: ONBOARDING_FLOW_SCHEMA,
    method: 'enum:password,google,apple,unknown',
  }),
  // Fired once per account, from the onboarding first-chore step only.
  // `chore_created` still fires alongside it for the task itself; this one
  // marks the funnel milestone and says whether a starter or a typed-in name
  // got them there.
  first_chore_added: withCommon({
    flow: ONBOARDING_FLOW_SCHEMA,
    // Catalog identifiers from FIRST_CHORE_STARTERS, never user-entered text.
    starter_id: 'enum:trash_day,ac_filter,water_plants,custom',
  }),
  // The requested funnel name for a paywall impression. `source` is either
  // 'onboarding' or the PAYWALL_REASON that gated the action. This is
  // deliberately separate from the older `paywall_shown`, which is keyed by
  // provider/invoker and is still emitted by the RevenueCat + Stripe paths.
  paywall_viewed: withCommon({
    source: PAYWALL_INVOKER_SCHEMA,
    provider: 'enum:stripe,revenuecat,none',
  }),
  trial_started: withCommon({
    source: PAYWALL_INVOKER_SCHEMA,
    provider: 'enum:stripe,revenuecat',
    plan: 'enum:monthly,yearly,unknown',
  }),
  paywall_result: withCommon({
    invoker: PAYWALL_INVOKER_SCHEMA,
    result: 'enum:CANCELLED,ERROR,NOT_PRESENTED,PURCHASED,RESTORED',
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
    source: 'enum:quick_add,voice,scan,share,full_page,clone,bulk_import',
  }),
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
    source: 'enum:window_error,unhandled_rejection',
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

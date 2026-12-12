import webpush from 'web-push'
import rrulePkg from 'rrule'
import { createClient } from '@supabase/supabase-js'

const { RRule } = rrulePkg

webpush.setVapidDetails(
  process.env.VAPID_EMAIL,
  process.env.VITE_VAPID_PUBLIC_KEY,
  process.env.VAPID_PRIVATE_KEY
)

const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
)

const TZ = process.env.GOOGLE_TIMEZONE || 'America/New_York'
const FREQ = { weekly: RRule.WEEKLY, monthly: RRule.MONTHLY, annually: RRule.YEARLY }
const HORIZON_MS = 3 * 24 * 3600 * 1000 // reminders are at most an hour; this is generous

// Offset of TZ from UTC at a given instant, in ms (handles daylight saving)
function tzOffsetMs(instant) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    }).formatToParts(instant).map(p => [p.type, p.value])
  )
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second)
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000
}

// "Floating" dates carry the local wall-clock time in their UTC fields, so repeating
// events keep the same local time (e.g. 4 PM) across daylight saving changes.
const toFloating = (instant) => new Date(instant.getTime() + tzOffsetMs(instant))
function fromFloating(floating) {
  const guess = new Date(floating.getTime() - tzOffsetMs(new Date(floating.getTime() - tzOffsetMs(floating))))
  return guess
}

// Start times of this event whose reminder time passed within the last minute.
// `skip` holds start times (ms) of single occurrences that were deleted or replaced.
function dueStarts(event, now, skip = []) {
  const reminderMs = (event.reminder || 30) * 60 * 1000
  const from = new Date(now.getTime() + reminderMs - 60000) // exclusive
  const to = new Date(now.getTime() + reminderMs) // inclusive
  const start = new Date(event.start_time)

  const freq = FREQ[event.recurrence]
  if (!freq) return start > from && start <= to ? [start] : []

  const rule = new RRule({
    freq,
    dtstart: toFloating(start),
    until: event.recurrence_end ? toFloating(new Date(event.recurrence_end)) : undefined,
  })
  return rule.between(toFloating(from), toFloating(to), true)
    .map(fromFloating)
    .filter(d => d > from && d <= to)
    .filter(d => !skip.some(ms => Math.abs(ms - d.getTime()) < 60000))
}

export default async function handler(req, res) {
  // Verify the caller knows the shared secret
  if (req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: 'Unauthorized' })
  }

  const now = new Date()

  const { data: subscriptions } = await supabase
    .from('push_subscriptions')
    .select('*')

  if (!subscriptions?.length) return res.status(200).json({ sent: 0 })

  // One-off events starting soon, plus every repeating event
  const soon = new Date(now.getTime() + HORIZON_MS).toISOString()
  const { data: events } = await supabase
    .from('events')
    .select('*')
    .or(`recurrence.not.is.null,and(start_time.gte.${now.toISOString()},start_time.lte.${soon})`)

  // Single dates of repeating events that were deleted or replaced
  const { data: exceptionRows } = await supabase
    .from('events')
    .select('parent_id, original_start')
    .not('parent_id', 'is', null)
  const skipByParent = new Map()
  for (const r of exceptionRows || []) {
    if (!skipByParent.has(r.parent_id)) skipByParent.set(r.parent_id, [])
    skipByParent.get(r.parent_id).push(new Date(r.original_start).getTime())
  }

  let sent = 0

  for (const event of events || []) {
    if (event.all_day) continue // no meaningful start time to remind about
    if (event.is_cancelled) continue // a deleted occurrence of a repeating event

    for (const startTime of dueStarts(event, now, skipByParent.get(event.id))) {
      const timeStr = startTime.toLocaleTimeString('en-US', {
        hour: 'numeric', minute: '2-digit', hour12: true, timeZone: TZ,
      })
      console.log(`Reminder: ${event.title} at ${startTime.toISOString()}`)

      for (const sub of subscriptions) {
        try {
          await webpush.sendNotification(
            sub.subscription,
            JSON.stringify({
              title: event.title,
              body: event.location
                ? `${timeStr} · ${event.location}`
                : `Starting in ${event.reminder || 30} minutes at ${timeStr}`,
              tag: `${event.id}-${startTime.toISOString()}`,
            })
          )
          sent++
        } catch (err) {
          console.error('Failed to send to subscription:', err.message)
          // Remove subscriptions that are gone
          if (err.statusCode === 410 || err.statusCode === 404) {
            await supabase.from('push_subscriptions').delete().eq('id', sub.id)
          }
        }
      }
    }
  }

  res.status(200).json({ sent })
}

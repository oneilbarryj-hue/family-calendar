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

// Start times of this event whose reminder time passed within the last minute.
function dueStarts(event, now) {
  const reminderMs = (event.reminder || 30) * 60 * 1000
  const from = new Date(now.getTime() + reminderMs - 60000) // exclusive
  const to = new Date(now.getTime() + reminderMs) // inclusive
  const start = new Date(event.start_time)

  const freq = FREQ[event.recurrence]
  if (!freq) return start > from && start <= to ? [start] : []

  const rule = new RRule({
    freq,
    dtstart: start,
    until: event.recurrence_end ? new Date(event.recurrence_end) : undefined,
  })
  return rule.between(from, to, true).filter(d => d > from)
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

  let sent = 0

  for (const event of events || []) {
    if (event.all_day) continue // no meaningful start time to remind about

    for (const startTime of dueStarts(event, now)) {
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

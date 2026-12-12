import rrulePkg from 'rrule'
import { supabase, getAccessToken } from './_google.js'

const { RRule } = rrulePkg

// Two-way sync between the `events` table and one shared Google calendar.
// Order: app deletions -> pull Google changes -> push app changes.
// Conflicts: the most recently edited side wins.

const CALENDAR_ID = process.env.GOOGLE_CALENDAR_ID || 'primary'
const TZ = process.env.GOOGLE_TIMEZONE || 'America/New_York'
const API = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(CALENDAR_ID)}`

const PERSON_COLORS = {
  chip: '#7C9EE8',
  cristina: '#E88FAD',
  lucia: '#E8A87C',
  bennett: '#7CC4E8',
  family: '#7CCFB8',
}
const FREQ_TO_RECURRENCE = { WEEKLY: 'weekly', MONTHLY: 'monthly', YEARLY: 'annually' }
const RECURRENCE_TO_FREQ = { weekly: 'WEEKLY', monthly: 'MONTHLY', annually: 'YEARLY' }

const DAY = 86400000
const dateOnly = (v) => new Date(v).toISOString().slice(0, 10)
const addDays = (dateStr, n) => new Date(new Date(dateStr).getTime() + n * DAY).toISOString().slice(0, 10)
const compact = (iso) => iso.replace(/[-:]/g, '').replace(/\.\d{3}/, '')

// ---------- RRULE helpers ----------

// Reads Google's rule into the app's simple model. The app only has a repeat
// type and an end date, so COUNT is converted into an end date. The end date is
// exclusive (the app ends a series at midnight UTC of that day), so for timed
// events it is the day after the last occurrence.
function parseRrule(line, startTime, allDay) {
  if (!line) return { recurrence: null, recurrence_end: null }
  const parts = Object.fromEntries(
    line.replace(/^RRULE:/, '').split(';').map(p => p.split('='))
  )
  let end = null
  if (parts.UNTIL) {
    const u = parts.UNTIL
    end = `${u.slice(0, 4)}-${u.slice(4, 6)}-${u.slice(6, 8)}`
    if (!allDay) end = addDays(end, 1)
  } else if (parts.COUNT && startTime) {
    try {
      const rule = new RRule({
        ...RRule.parseString(line.replace(/^RRULE:/, '')),
        dtstart: new Date(startTime),
      })
      const all = rule.all()
      if (all.length) {
        end = dateOnly(all[all.length - 1])
        if (!allDay) end = addDays(end, 1)
      }
    } catch (err) {
      console.error('Could not expand rule', line, err.message)
    }
  }
  return { recurrence: FREQ_TO_RECURRENCE[parts.FREQ] || null, recurrence_end: end }
}

function buildRrule(row) {
  const freq = RECURRENCE_TO_FREQ[row.recurrence]
  if (!freq) return []

  // Keep Google's original rule (intervals, weekdays, ...) if the app view of it is unchanged.
  if (row.google_rrule) {
    const p = parseRrule(row.google_rrule, row.start_time, row.all_day)
    const sameEnd = (p.recurrence_end || null) === (row.recurrence_end ? dateOnly(row.recurrence_end) : null)
    if (p.recurrence === row.recurrence && sameEnd) return [row.google_rrule]
  }

  let rule = `RRULE:FREQ=${freq}`
  if (row.recurrence_end) {
    rule += row.all_day
      ? `;UNTIL=${dateOnly(row.recurrence_end).replace(/-/g, '')}`
      : `;UNTIL=${compact(new Date(row.recurrence_end).toISOString())}`
  }
  return [rule]
}

// ---------- app row <-> Google event ----------

function toGoogle(row) {
  let start, end
  if (row.all_day) {
    const s = dateOnly(row.start_time)
    let e = row.end_time ? dateOnly(row.end_time) : addDays(s, 1)
    if (e <= s) e = addDays(s, 1)
    start = { date: s, dateTime: null, timeZone: null }
    end = { date: e, dateTime: null, timeZone: null }
  } else {
    const s = new Date(row.start_time)
    const e = row.end_time ? new Date(row.end_time) : new Date(s.getTime() + 3600000)
    start = { dateTime: s.toISOString(), timeZone: TZ, date: null }
    end = { dateTime: e.toISOString(), timeZone: TZ, date: null }
  }
  return {
    summary: row.title,
    location: row.location || null,
    description: row.description || null,
    start,
    end,
    recurrence: buildRrule(row),
    extendedProperties: {
      private: {
        person: row.person || 'family',
        category: row.category || 'other',
        reminder: String(row.reminder || 30),
        show_countdown: String(!!row.show_countdown),
      },
    },
  }
}

function fromGoogle(g) {
  const allDay = !!g.start?.date
  const rruleLine = (g.recurrence || []).find(r => r.startsWith('RRULE:')) || null
  const startTime = allDay ? g.start.date : new Date(g.start.dateTime).toISOString()
  const { recurrence, recurrence_end } = parseRrule(rruleLine, startTime, allDay)
  const priv = g.extendedProperties?.private || {}
  const person = priv.person || 'family'
  return {
    title: g.summary || '(No title)',
    location: g.location || null,
    description: g.description || null,
    all_day: allDay,
    start_time: allDay ? g.start.date : new Date(g.start.dateTime).toISOString(),
    end_time: g.end ? (allDay ? g.end.date : new Date(g.end.dateTime).toISOString()) : null,
    recurrence,
    recurrence_end,
    google_rrule: rruleLine,
    person,
    category: priv.category || 'other',
    reminder: Number(priv.reminder) || 30,
    show_countdown: priv.show_countdown === 'true',
    color: PERSON_COLORS[person] || PERSON_COLORS.family,
  }
}

// ---------- Google API ----------

async function gfetch(token, url, options = {}, attempt = 0) {
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  })
  if ((res.status === 429 || res.status === 403) && attempt < 3) {
    const body = await res.clone().json().catch(() => ({}))
    const reason = body.error?.errors?.[0]?.reason || ''
    if (res.status === 429 || /rateLimit/i.test(reason)) {
      await new Promise(r => setTimeout(r, 1000 * 2 ** attempt))
      return gfetch(token, url, options, attempt + 1)
    }
  }
  return res
}

async function listChanges(token, syncToken) {
  const items = []
  let pageToken
  let nextSyncToken
  do {
    const params = new URLSearchParams({ maxResults: '250', singleEvents: 'false' })
    if (syncToken) params.set('syncToken', syncToken)
    else params.set('showDeleted', 'true')
    if (pageToken) params.set('pageToken', pageToken)
    const res = await gfetch(token, `${API}/events?${params}`)
    if (res.status === 410) return { expired: true }
    if (!res.ok) throw new Error(`Google list failed: ${res.status} ${await res.text()}`)
    const json = await res.json()
    items.push(...(json.items || []))
    pageToken = json.nextPageToken
    nextSyncToken = json.nextSyncToken
  } while (pageToken)
  return { items, nextSyncToken }
}

async function pool(list, size, fn) {
  const queue = [...list]
  await Promise.all(Array.from({ length: size }, async () => {
    while (queue.length) await fn(queue.shift())
  }))
}

// ---------- sync steps ----------

async function pushDeletions(token, stats) {
  const { data: tombstones } = await supabase.from('deleted_events').select('*')
  await pool(tombstones || [], 4, async (t) => {
    const res = await gfetch(token, `${API}/events/${t.google_event_id}`, { method: 'DELETE' })
    if (res.ok || res.status === 404 || res.status === 410) {
      await supabase.from('deleted_events').delete().eq('google_event_id', t.google_event_id)
      stats.deletedInGoogle++
    } else {
      console.error('Google delete failed:', t.google_event_id, res.status)
    }
  })
}

async function pullChanges(token, syncToken, stats) {
  let result = await listChanges(token, syncToken)
  if (result.expired) {
    console.log('Sync token expired, doing a full sync')
    result = await listChanges(token, null)
  }

  const { data: localRows } = await supabase.from('events').select('*')
  const byGoogleId = new Map()
  const unlinked = []
  for (const r of localRows || []) {
    if (r.google_event_id) byGoogleId.set(r.google_event_id, r)
    else unlinked.push(r)
  }

  const exceptionItems = result.items.filter(g => g.recurringEventId)

  for (const g of result.items.filter(g => !g.recurringEventId)) {
    const local = byGoogleId.get(g.id)

    if (g.status === 'cancelled') {
      if (local) {
        await supabase.from('events').delete().eq('id', local.id)
        await supabase.from('deleted_events').delete().eq('google_event_id', g.id)
        stats.deletedLocally++
      }
      continue
    }
    if (!g.start || !g.end) continue

    const fields = fromGoogle(g)
    const stamp = g.updated

    if (!local) {
      // First sync: link an existing app event with the same title and start instead of duplicating it.
      const startMs = new Date(fields.start_time).getTime()
      const idx = unlinked.findIndex(r =>
        r.title?.trim().toLowerCase() === fields.title.trim().toLowerCase() &&
        new Date(r.start_time).getTime() === startMs)
      if (idx >= 0) {
        const [match] = unlinked.splice(idx, 1)
        await supabase.from('events').update({
          google_event_id: g.id, google_etag: g.etag,
          updated_at: match.updated_at, synced_at: match.updated_at,
        }).eq('id', match.id)
        byGoogleId.set(g.id, { ...match, google_event_id: g.id })
        stats.linked++
      } else {
        const { data: inserted, error } = await supabase.from('events').insert({
          ...fields,
          user_id: process.env.SYNC_USER_ID,
          google_event_id: g.id, google_etag: g.etag,
          updated_at: stamp, synced_at: stamp,
        }).select().single()
        if (error) console.error('Insert failed:', g.summary, error.message)
        else { byGoogleId.set(g.id, inserted); stats.pulled++ }
      }
      continue
    }

    if (local.google_etag === g.etag) continue // echo of our own push
    const dirty = !local.synced_at || new Date(local.updated_at) > new Date(local.synced_at)
    if (dirty && new Date(local.updated_at) > new Date(stamp)) continue // app edit is newer, it gets pushed below

    const { error } = await supabase.from('events').update({
      ...fields, google_etag: g.etag, updated_at: stamp, synced_at: stamp,
    }).eq('id', local.id)
    if (error) console.error('Update failed:', g.summary, error.message)
    else { byGoogleId.set(g.id, { ...local, ...fields }); stats.pulled++ }
  }

  await pullExceptions(exceptionItems, byGoogleId, localRows || [], stats)

  return result.nextSyncToken
}

// Google's changes to single dates of a repeating event become exception rows in the app.
function originalIso(g) {
  const o = g.originalStartTime
  if (o?.dateTime) return new Date(o.dateTime).toISOString()
  if (o?.date) return `${o.date}T00:00:00.000Z`
  return null
}

async function pullExceptions(items, byGoogleId, localRows, stats) {
  const existing = localRows.filter(r => r.parent_id)

  for (const g of items) {
    const parent = byGoogleId.get(g.recurringEventId)
    const orig = originalIso(g)
    if (!parent || !orig) continue

    const origMs = new Date(orig).getTime()
    const stamp = g.updated || new Date().toISOString()
    const local = byGoogleId.get(g.id) || existing.find(r =>
      r.parent_id === parent.id && Math.abs(new Date(r.original_start).getTime() - origMs) < 60000)

    let fields
    if (g.status === 'cancelled') {
      // Google sends no details for a deleted date, so borrow the series' details
      const day = orig.slice(0, 10)
      const duration = parent.end_time ? new Date(parent.end_time) - new Date(parent.start_time) : 3600000
      fields = {
        title: parent.title, location: parent.location, description: parent.description,
        all_day: parent.all_day,
        start_time: parent.all_day ? day : orig,
        end_time: parent.all_day ? addDays(day, 1) : new Date(origMs + duration).toISOString(),
        person: parent.person, category: parent.category, reminder: parent.reminder,
        show_countdown: parent.show_countdown, color: parent.color,
        is_cancelled: true,
      }
    } else {
      if (!g.start || !g.end) continue
      fields = { ...fromGoogle(g), is_cancelled: false }
    }
    fields = {
      ...fields, recurrence: null, recurrence_end: null, google_rrule: null,
      parent_id: parent.id, original_start: orig,
    }

    if (!local) {
      const { data: inserted, error } = await supabase.from('events').insert({
        ...fields,
        user_id: process.env.SYNC_USER_ID,
        google_event_id: g.id, google_etag: g.etag,
        updated_at: stamp, synced_at: stamp,
      }).select().single()
      if (error) console.error('Exception insert failed:', g.id, error.message)
      else { byGoogleId.set(g.id, inserted); existing.push(inserted); stats.pulled++ }
      continue
    }

    if (local.google_etag === g.etag) continue
    const dirty = !local.synced_at || new Date(local.updated_at) > new Date(local.synced_at)
    if (dirty && new Date(local.updated_at) > new Date(stamp)) continue

    const { error } = await supabase.from('events').update({
      ...fields, google_event_id: g.id, google_etag: g.etag, updated_at: stamp, synced_at: stamp,
    }).eq('id', local.id)
    if (error) console.error('Exception update failed:', g.id, error.message)
    else stats.pulled++
  }
}

async function findInstance(token, parent, orig) {
  const params = new URLSearchParams({
    timeMin: new Date(orig.getTime() - 86400000).toISOString(),
    timeMax: new Date(orig.getTime() + 2 * 86400000).toISOString(),
    showDeleted: 'true',
    maxResults: '50',
  })
  const res = await gfetch(token, `${API}/events/${parent.google_event_id}/instances?${params}`)
  if (!res.ok) return null
  const { items = [] } = await res.json()
  const hit = items.find(i => {
    const o = i.originalStartTime
    if (!o) return false
    if (o.date) return o.date === dateOnly(orig)
    return Math.abs(new Date(o.dateTime).getTime() - orig.getTime()) < 60000
  })
  return hit?.id || null
}

// A change to one date of a repeating event is sent to that date's instance in Google.
async function pushException(token, row, parent, stats) {
  if (!parent?.google_event_id) return // the series isn't in Google yet; next run
  try {
    const orig = new Date(row.original_start)
    const suffix = parent.all_day ? dateOnly(orig).replace(/-/g, '') : compact(orig.toISOString())
    const id = row.google_event_id || `${parent.google_event_id}_${suffix}`

    let body
    if (row.is_cancelled) {
      body = { status: 'cancelled' }
    } else {
      const { recurrence, ...rest } = toGoogle(row) // eslint-disable-line no-unused-vars
      body = rest
    }
    const send = (eventId) =>
      gfetch(token, `${API}/events/${eventId}`, { method: 'PATCH', body: JSON.stringify(body) })

    let res = await send(id)
    if (res.status === 404 && !row.google_event_id) {
      const found = await findInstance(token, parent, orig)
      if (found) res = await send(found)
    }
    if (!res.ok) {
      console.error('Google exception push failed:', row.title, res.status, await res.text())
      return
    }
    const g = await res.json()
    await supabase.from('events').update({
      google_event_id: g.id, google_etag: g.etag,
      updated_at: g.updated, synced_at: g.updated,
    }).eq('id', row.id)
    stats.pushed++
  } catch (err) {
    console.error('Exception push error:', row.title, err.message)
  }
}

async function pushChanges(token, stats) {
  const { data: rows } = await supabase.from('events').select('*')
  const byId = new Map((rows || []).map(r => [r.id, r]))
  const pending = (rows || []).filter(r =>
    !r.google_event_id || !r.synced_at || new Date(r.updated_at) > new Date(r.synced_at))

  await pool(pending.filter(r => !r.parent_id), 4, async (row) => {
    try {
      const body = JSON.stringify(toGoogle(row))
      let res
      if (row.google_event_id) {
        res = await gfetch(token, `${API}/events/${row.google_event_id}`, { method: 'PATCH', body })
        if (res.status === 404 || res.status === 410) {
          // Deleted in Google but edited in the app: recreate it.
          res = await gfetch(token, `${API}/events`, { method: 'POST', body })
        }
      } else {
        res = await gfetch(token, `${API}/events`, { method: 'POST', body })
      }
      if (!res.ok) {
        console.error('Google push failed:', row.title, res.status, await res.text())
        return
      }
      const g = await res.json()
      await supabase.from('events').update({
        google_event_id: g.id, google_etag: g.etag,
        updated_at: g.updated, synced_at: g.updated,
      }).eq('id', row.id)
      row.google_event_id = g.id // exceptions below need their series' Google id
      stats.pushed++
    } catch (err) {
      console.error('Push error:', row.title, err.message)
    }
  })

  await pool(pending.filter(r => r.parent_id), 4, (row) =>
    pushException(token, row, byId.get(row.parent_id), stats))
}

// One-time reset: removes the events our sync created in Google (they carry our
// `person` tag; originals don't), wipes the app's events, and clears sync state.
async function resetAll(token, stats) {
  const all = await listChanges(token, null)
  const ours = all.items.filter(g =>
    g.status !== 'cancelled' && !g.recurringEventId && g.extendedProperties?.private?.person)
  await pool(ours, 4, async (g) => {
    const res = await gfetch(token, `${API}/events/${g.id}`, { method: 'DELETE' })
    if (res.ok || res.status === 404 || res.status === 410) stats.removedFromGoogle++
    else console.error('Reset delete failed:', g.id, res.status)
  })
  await supabase.from('events').delete().not('id', 'is', null)
  await supabase.from('deleted_events').delete().not('google_event_id', 'is', null)
  await supabase.from('google_sync').upsert({ id: 1, sync_token: null })
}

export default async function handler(req, res) {
  if (req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: 'Unauthorized' })
  }

  if (!process.env.SYNC_USER_ID) {
    return res.status(500).json({ error: 'SYNC_USER_ID is not set' })
  }
  if (!process.env.GOOGLE_CALENDAR_ID) {
    return res.status(500).json({ error: 'GOOGLE_CALENDAR_ID is not set (a service account has no primary calendar)' })
  }
  const { data: state } = await supabase.from('google_sync').select('*').eq('id', 1).maybeSingle()

  const stats = { removedFromGoogle: 0, deletedInGoogle: 0, deletedLocally: 0, linked: 0, pulled: 0, pushed: 0 }
  try {
    const token = await getAccessToken()
    if (req.query.inspect) {
      // Read-only: show what Google holds for events whose title contains the text.
      const all = await listChanges(token, null)
      const q = String(req.query.inspect).toLowerCase()
      return res.status(200).json(all.items
        .filter(g => (g.summary || '').toLowerCase().includes(q))
        .map(g => ({
          id: g.id, status: g.status, summary: g.summary, start: g.start, recurrence: g.recurrence,
          recurringEventId: g.recurringEventId, originalStartTime: g.originalStartTime,
          updated: g.updated, creator: g.creator?.email, organizer: g.organizer?.email, link: g.htmlLink,
        })))
    }
    let syncToken = state?.sync_token
    if (req.query.reset === 'wipe-app-and-sync-created-google-events') {
      await resetAll(token, stats)
      syncToken = null
    }
    await pushDeletions(token, stats)
    const nextSyncToken = await pullChanges(token, syncToken, stats)
    await pushChanges(token, stats)
    await supabase.from('google_sync').upsert({
      id: 1,
      sync_token: nextSyncToken || state?.sync_token || null,
      last_synced_at: new Date().toISOString(),
    })
    console.log('Google sync done', stats)
    res.status(200).json(stats)
  } catch (err) {
    console.error('Google sync failed:', err.message)
    res.status(500).json({ error: err.message, ...stats })
  }
}

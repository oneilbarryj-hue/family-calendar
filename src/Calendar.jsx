import { useState, useEffect, useRef, Fragment } from 'react'
import FullCalendar from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/daygrid'
import timeGridPlugin from '@fullcalendar/timegrid'
import interactionPlugin from '@fullcalendar/interaction'
import rrulePlugin from '@fullcalendar/rrule'
import { supabase } from './supabaseClient'
import { fetchWeeklyWeather } from './weather'
import { Bell, BellOff, X, Plus, LogOut, SlidersHorizontal, MapPin, Utensils, Star, Flag, Hourglass } from 'lucide-react'
import WeatherIcon from './WeatherIcon'
import { useMealData } from './mealData'
import { usHolidays } from './holidays'
import { tint, personColor, personInk, personTint } from './theme'
import { getPushState, subscribeToPush, unsubscribeFromPush } from './usePushNotifications'

const CATEGORY_COLORS = {
  work: '#A0A8C8',
  school: '#B5A8E8',
  health: '#E89A9A',
  sports: '#E8C47C',
  social: '#7CC4CF',
  other: '#B8BCC8',
}

const PERSONS = ['chip', 'cristina', 'lucia', 'bennett', 'family']
const CATEGORIES = ['work', 'school', 'health', 'sports', 'social', 'other']
const RECURRENCE = ['none', 'weekly', 'monthly', 'annually']

function getColor(person) {
  return personColor(person)
}

function label(str) {
  return str.charAt(0).toUpperCase() + str.slice(1)
}

function getInitial(person) {
  return person ? person.charAt(0).toUpperCase() : 'F'
}

function formatTime(dateStr) {
  if (!dateStr) return ''
  const d = new Date(dateStr)
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/

// Date-only strings ("2026-12-15") are calendar days, not UTC instants.
function parseDay(str) {
  if (DATE_ONLY.test(str)) {
    const [y, m, d] = str.split('-').map(Number)
    return new Date(y, m - 1, d)
  }
  return new Date(str)
}

const pad2 = (n) => String(n).padStart(2, '0')
const fmtDay = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
const fmtLocal = (d) => `${fmtDay(d)}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`

function generateTimeOptions() {
  const times = []
  for (let h = 0; h < 24; h++) {
    for (let m = 0; m < 60; m += 15) {
      const hour = String(h).padStart(2, '0')
      const min = String(m).padStart(2, '0')
      const label12 = `${h === 0 ? 12 : h > 12 ? h - 12 : h}:${min} ${h < 12 ? 'AM' : 'PM'}`
      times.push({ value: `${hour}:${min}`, label: label12 })
    }
  }
  return times
}
const TIME_OPTIONS = generateTimeOptions()

// Days left, for events marked to count down. Nothing once the day has passed.
function countdownText(date) {
  const today = new Date()
  const days = Math.round((new Date(date.getFullYear(), date.getMonth(), date.getDate())
    - new Date(today.getFullYear(), today.getMonth(), today.getDate())) / 86400000)
  if (days < 0) return ''
  return days === 0 ? 'Today!' : days === 1 ? '1 day' : `${days} days`
}

function CountdownBadge({ date, person }) {
  const text = countdownText(date)
  if (!text) return null
  return (
    <span className="inline-flex items-center gap-1 shrink-0 text-xs font-bold px-2.5 py-1 rounded-full tabular-nums"
      style={{ background: '#fff', color: personInk(person) }}>
      <Hourglass size={12} />{text}
    </span>
  )
}

function eventTimes(event) {
  const start = event.start ? new Date(event.start) : event.rrule ? new Date(event.rrule.dtstart) : null
  let end = null
  if (event.end) end = new Date(event.end)
  else if (start && event.duration?.milliseconds) end = new Date(start.getTime() + event.duration.milliseconds)
  return { start, end }
}

function Switch({ on, onChange }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)}
      className="relative w-12 h-7 rounded-full transition shrink-0"
      style={{ background: on ? 'var(--accent)' : '#D3D6CA' }}>
      <span className="absolute top-1 w-5 h-5 bg-white rounded-full shadow transition-all"
        style={{ left: on ? '24px' : '4px' }} />
    </button>
  )
}

const THIS_YEAR = new Date().getFullYear()
const HOLIDAYS = usHolidays(THIS_YEAR - 2, THIS_YEAR + 3)
const HOLIDAY_STYLE = { background: '#FBEFD8', color: '#7A5310' }
// Read-only all-day entries for the Week and Month views
const HOLIDAY_EVENTS = HOLIDAYS.map(h => ({
  id: `holiday-${h.date}-${h.name}`, title: h.name, start: h.date, allDay: true,
  backgroundColor: 'transparent', borderColor: 'transparent',
  extendedProps: { holiday: true },
}))

// Custom Agenda/List View
function AgendaView({ events, onEventClick, onDateClick, weather, onOpenMeal, showHolidays }) {
  const [meals] = useMealData()
  const showMeals = meals.ready && !meals.error
  // The edit form wants local "YYYY-MM-DDTHH:mm" strings for the occurrence that was tapped.
  const toEditable = (event, date) => {
    if (event.allDay) {
      const endDay = event.end ? parseDay(event.end) : null
      return { ...event, startStr: fmtDay(date), endStr: endDay ? fmtDay(endDay) : '' }
    }
    const { start, end } = eventTimes(event)
    const occStart = new Date(date.getFullYear(), date.getMonth(), date.getDate(), start.getHours(), start.getMinutes())
    const occEnd = end ? new Date(occStart.getTime() + (end - start)) : null
    return { ...event, startStr: fmtLocal(occStart), endStr: occEnd ? fmtLocal(occEnd) : '' }
  }

  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const days = []
  for (let i = 0; i <= 365; i++) {
    const d = new Date(today)
    d.setDate(today.getDate() + i)
    days.push(d)
  }

  const getEventsForDay = (date) => {
  return events.filter(e => {
    // Handle regular events
    if (e.start) {
      const start = parseDay(e.start)
      start.setHours(0, 0, 0, 0)
      return start.getTime() === date.getTime()
    }
    // Handle rrule recurring events
    if (e.rrule) {
      const dtstart = parseDay(e.rrule.dtstart)
      dtstart.setHours(0, 0, 0, 0)
      // Check if this date matches the recurrence pattern
      if (date < dtstart) return false
      if (e.rrule.until && date > new Date(e.rrule.until)) return false
      const freq = e.rrule.freq
      const diffDays = Math.round((date - dtstart) / (1000 * 60 * 60 * 24))
      const onPattern =
        freq === 'WEEKLY' ? diffDays % 7 === 0
        : freq === 'MONTHLY' ? date.getDate() === dtstart.getDate()
        : freq === 'YEARLY' ? date.getDate() === dtstart.getDate() && date.getMonth() === dtstart.getMonth()
        : false
      if (!onPattern) return false
      // A single date that was deleted or replaced
      return !(e.exdate || []).some(x => fmtDay(parseDay(x)) === fmtDay(date))
    }
    return false
  }).sort((a, b) => {
    const aTime = a.start ? new Date(a.start) : new Date(a.rrule?.dtstart)
    const bTime = b.start ? new Date(b.start) : new Date(b.rrule?.dtstart)
    // Compare by time of day so repeating events sort with one-off events
    return (aTime.getHours() * 60 + aTime.getMinutes()) - (bTime.getHours() * 60 + bTime.getMinutes())
  })
}

  const getWeatherForDay = (date) => {
    const dateStr = date.getFullYear() + '-' +
      String(date.getMonth() + 1).padStart(2, '0') + '-' +
      String(date.getDate()).padStart(2, '0')
    return weather[dateStr]
  }

  // Show today always, and any other day in the next 30 that has something on it.
  // Further out, only days with a countdown, and only the next date of a repeating one.
  const counted = new Set()
  const sections = days
    .map((date, index) => ({
      date, index, dayEvents: getEventsForDay(date),
      dinner: meals.plan[fmtDay(date)],
      menu: meals.menus.find(m => m.date === fmtDay(date)),
      holidays: showHolidays ? HOLIDAYS.filter(h => h.date === fmtDay(date)) : [],
    }))
    .filter(s => {
      const fresh = s.dayEvents.filter(e => e.extendedProps?.show_countdown && !counted.has(e.id))
      fresh.forEach(e => counted.add(e.id))
      if (s.index >= 30) return fresh.length > 0
      return s.index === 0 || s.dayEvents.length > 0 || s.dinner || s.menu || s.holidays.length > 0
    })
  const firstLater = sections.find(s => s.index >= 30)?.index

  const dayTitle = (date, index) => {
    if (index === 0) return 'Today'
    if (index === 1) return 'Tomorrow'
    return date.toLocaleDateString('en-US', { weekday: 'long' })
  }

  return (
    <div className="flex-1 overflow-y-auto px-5 md:px-8 pt-1 pb-36 md:pb-10">
      <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3 items-start max-w-[1600px] mx-auto">
        {sections.map(({ date, index, dayEvents, dinner, menu, holidays }) => {
          const isToday = index === 0
          const w = getWeatherForDay(date)
          return (
            <Fragment key={index}>
            {index === firstLater && <p className="lbl !mb-0 pt-2 pl-1 col-span-full">Counting down</p>}
            <section className="card p-4 md:p-5"
              style={isToday ? { boxShadow: '0 0 0 2px var(--hi), var(--shadow-sm)' } : undefined}>
              {/* Day header */}
              <div className="flex items-center justify-between mb-3 cursor-pointer" onClick={() => onDateClick(date)}>
                <div className="flex items-baseline gap-2">
                  <h3 className="text-xl font-bold tracking-tight"
                    style={{ color: isToday ? 'var(--hi)' : 'var(--ink)' }}>
                    {dayTitle(date, index)}
                  </h3>
                  <span className="text-sm font-medium" style={{ color: 'var(--muted)' }}>
                    {date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                  </span>
                </div>
                {w && (
                  <div className="flex items-center gap-1.5 text-sm font-medium" style={{ color: 'var(--muted)' }}>
                    <WeatherIcon code={w.code} size={16} />
                    <span style={{ color: '#e5736f' }}>{w.high}°</span>
                    <span style={{ color: '#6aa5e8' }}>{w.low}°</span>
                  </div>
                )}
              </div>

              {holidays.map(h => (
                <div key={h.name} className="mb-2 flex items-center gap-2 rounded-2xl px-3 py-2 text-sm font-semibold" style={HOLIDAY_STYLE}>
                  <Flag size={15} className="shrink-0" />
                  <span className="min-w-0 break-words">{h.name}</span>
                </div>
              ))}

              {/* Events */}
              {dayEvents.length === 0 && holidays.length > 0 ? null : dayEvents.length === 0 ? (
                <p className="text-sm font-medium py-3 text-center" style={{ color: 'var(--faint)' }}>Nothing planned today</p>
              ) : (
                <div className="space-y-2">
                  {dayEvents.map(event => {
                    const person = event.extendedProps?.person
                    const { start, end } = eventTimes(event)
                    const ink = personInk(person)
                    return (
                      <button
                        key={event.id}
                        onClick={() => onEventClick(toEditable(event, date))}
                        className="w-full text-left flex items-center gap-3 rounded-[20px] py-3 pl-4 pr-3 transition active:scale-[0.99]"
                        style={{ background: personTint(person, 0.76) }}
                      >
                        <span className="w-1.5 self-stretch rounded-full shrink-0" style={{ background: personColor(person) }} />
                        <div className="flex-1 min-w-0">
                          <div className="font-semibold text-[15px] leading-snug break-words" style={{ color: 'var(--ink)' }}>
                            {event.extendedProps?.rawTitle || event.title}
                          </div>
                          <div className="flex items-center flex-wrap gap-x-3 gap-y-0.5 text-xs font-medium mt-0.5" style={{ color: ink }}>
                            <span>
                              {event.allDay
                                ? 'All day'
                                : `${formatTime(start)}${end ? ` – ${formatTime(end)}` : ''}`}
                            </span>
                            {event.extendedProps?.location && (
                              <span className="inline-flex items-center gap-1 min-w-0">
                                <MapPin size={12} className="shrink-0" />
                                <span className="truncate">{event.extendedProps.location}</span>
                              </span>
                            )}
                          </div>
                        </div>
                        {event.extendedProps?.show_countdown && <CountdownBadge date={date} person={person} />}
                        <span className="avatar w-8 h-8 text-xs" style={{ background: personColor(person), color: ink }}>
                          {getInitial(person)}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}

              {/* Dinner */}
              {showMeals && (index < 30 || dinner || menu) && (
                <button
                  onClick={() => onOpenMeal(menu ? { menuId: menu.id } : { date: fmtDay(date) })}
                  className="mt-2 w-full text-left flex items-center gap-2 rounded-2xl px-3 py-2.5 text-sm font-medium transition active:scale-[0.99]"
                  style={menu || dinner ? { background: 'var(--meal)', color: 'var(--meal-ink)' } : { background: 'var(--soft)', color: 'var(--muted)' }}>
                  {menu ? <Star size={16} className="shrink-0" /> : dinner ? <Utensils size={16} className="shrink-0" /> : <Plus size={16} className="shrink-0" />}
                  <span className="flex-1 min-w-0 break-words">{menu ? `${menu.name} menu` : dinner || 'Add dinner'}</span>
                </button>
              )}
            </section>
            </Fragment>
          )
        })}
      </div>
    </div>
  )
}

export default function Calendar({ session, onOpenMeal }) {
  const [events, setEvents] = useState([])
  const [modalOpen, setModalOpen] = useState(false)
  const [filterPerson, setFilterPerson] = useState(null)
const [filterCategory, setFilterCategory] = useState(null)
  const [selectedEvent, setSelectedEvent] = useState(null)
  const [view, setView] = useState('agenda')
  const [showLegend, setShowLegend] = useState(false)
  const calendarRef = useRef(null)
  const gridRef = useRef(null)
  const swipeFrom = useRef(null)
  const [range, setRange] = useState('') // first date on screen in Week or Month
  const [daySheet, setDaySheet] = useState(null) // the day tapped in Month on a phone
  const [meals] = useMealData()
  const [showHolidays, setShowHolidays] = useState(() => localStorage.getItem('showHolidays') !== 'off')
  const toggleHolidays = () => {
    localStorage.setItem('showHolidays', showHolidays ? 'off' : 'on')
    setShowHolidays(!showHolidays)
  }
  const [weather, setWeather] = useState({})
const [isMobile, setIsMobile] = useState(window.innerWidth < 768)


useEffect(() => {
  const handleResize = () => setIsMobile(window.innerWidth < 768)
  window.addEventListener('resize', handleResize)
  return () => window.removeEventListener('resize', handleResize)
}, [])
  const [editScope, setEditScope] = useState('all') // 'one' = just this date, 'all' = the whole series
  const [occurrenceStart, setOccurrenceStart] = useState(null)
  const [scopePrompt, setScopePrompt] = useState(null)
  const [pushState, setPushState] = useState('off')
  useEffect(() => { getPushState().then(setPushState) }, [])

  const toggleAlerts = async () => {
    if (pushState === 'unsupported') {
      alert('Notifications are not supported here. On iPhone, add the app to your Home Screen first.')
    } else if (pushState === 'blocked') {
      alert('Notifications are blocked. Allow them in your device or browser settings, then try again.')
    } else if (pushState === 'on') {
      await unsubscribeFromPush(session.user.id)
    } else {
      await subscribeToPush(session.user.id)
    }
    setPushState(await getPushState())
  }

  const [form, setForm] = useState({
    title: '', start: '', end: '', allDay: false,
    person: 'family', category: 'other',
    location: '', recurrence: 'none', recurrence_end: '', reminder: 30, show_countdown: false,

  })

  const fetchEvents = async () => {
    const { data } = await supabase.from('events').select('*')
    const expanded = []
    const exceptionsByParent = {}
    ;(data || []).forEach(r => {
      if (r.parent_id) (exceptionsByParent[r.parent_id] ||= []).push(r)
    })
    data?.forEach(e => {
      if (e.parent_id && e.is_cancelled) return // a deleted date: it only hides that day of its series
      const startVal = e.all_day ? String(e.start_time).slice(0, 10) : e.start_time
      const endVal = e.all_day && e.end_time ? String(e.end_time).slice(0, 10) : e.end_time
      const eventObj = {
        id: e.id,
        title: e.title,
        allDay: e.all_day,
        backgroundColor: getColor(e.person),
        borderColor: getColor(e.person),
        textColor: '#ffffff',
        extendedProps: {
          person: e.person,
          category: e.category,
          location: e.location,
          recurrence: e.recurrence,
          recurrence_end: e.recurrence_end,
          reminder: e.reminder,
          rawTitle: e.title,
          show_countdown: e.show_countdown,
          seriesStart: e.start_time,
          isException: !!e.parent_id,
          parentId: e.parent_id,
        }
      }
      if (e.recurrence && e.recurrence !== 'none') {
        let freq
        if (e.recurrence === 'weekly') freq = 'WEEKLY'
        else if (e.recurrence === 'monthly') freq = 'MONTHLY'
        else if (e.recurrence === 'annually') freq = 'YEARLY'
        eventObj.rrule = {
          freq,
          dtstart: startVal,
          until: e.recurrence_end ? new Date(e.recurrence_end) : undefined,
        }
        // Dates of this series that were deleted or replaced by an exception
        eventObj.exdate = (exceptionsByParent[e.id] || []).map(x =>
          e.all_day ? String(x.original_start).slice(0, 10) : x.original_start)
        eventObj.duration = {
          milliseconds: e.end_time
            ? new Date(e.end_time) - new Date(e.start_time)
            : 3600000
        }
      } else {
        eventObj.start = startVal
        eventObj.end = endVal
      }
      expanded.push(eventObj)
    })
    setEvents(expanded)
  }

  useEffect(() => {
    fetchEvents()
    fetchWeeklyWeather().then(setWeather)
    const channel = supabase.channel('events-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'events' }, fetchEvents)
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [])

  const openNew = (info) => {
    setSelectedEvent(null)
    setEditScope('all')
    let startStr = info.startStr || info.toISOString?.() || new Date().toISOString()
    if (startStr && startStr.endsWith('Z')) {
      const d = new Date(startStr)
      startStr = d.getFullYear() + '-' +
        String(d.getMonth() + 1).padStart(2, '0') + '-' +
        String(d.getDate()).padStart(2, '0') + 'T' +
        String(d.getHours()).padStart(2, '0') + ':' +
        String(d.getMinutes()).padStart(2, '0')
    }
    const endDate = new Date(startStr)
    endDate.setHours(endDate.getHours() + 1)
    const endStr = endDate.getFullYear() + '-' +
      String(endDate.getMonth() + 1).padStart(2, '0') + '-' +
      String(endDate.getDate()).padStart(2, '0') + 'T' +
      String(endDate.getHours()).padStart(2, '0') + ':' +
      String(endDate.getMinutes()).padStart(2, '0')
    setForm({
      title: '', start: startStr, end: endStr, allDay: false,
      person: 'family', category: 'other',
      location: '', recurrence: 'none', recurrence_end: '', reminder: 30, show_countdown: false,
    })
    setModalOpen(true)
  }

  // Tapping one date of a repeating series asks whether to change just that date or all of them.
  const openEdit = (event) => {
    const props = (event.event || event).extendedProps || {}
    const isSeries = props.recurrence && props.recurrence !== 'none' && !props.isException
    if (isSeries) setScopePrompt(event)
    else beginEdit(event, 'all')
  }

  const beginEdit = (event, scope) => {
    const ev = event.event || event
    const props = ev.extendedProps || {}
    setScopePrompt(null)
    setSelectedEvent(ev)
    setEditScope(scope)
    setOccurrenceStart(scope === 'one' ? toISO(ev.startStr || ev.start) : null)
    setForm({
      title: ev.extendedProps?.rawTitle || ev.title,
      start: ev.startStr || ev.start,
      end: ev.endStr || ev.end || '',
      allDay: ev.allDay || false,
      person: ev.extendedProps?.person || 'family',
      category: ev.extendedProps?.category || 'other',
      location: ev.extendedProps?.location || '',
      recurrence: scope === 'one' ? 'none' : (props.recurrence || 'none'),
      recurrence_end: scope === 'one' ? '' : (props.recurrence_end || ''),
      reminder: ev.extendedProps?.reminder || 30,
      show_countdown: ev.extendedProps?.show_countdown || false,
    })
    setModalOpen(true)
  }

  const toISO = (str) => {
    if (!str) return null
    if (str.endsWith('Z')) return str
    const [datePart, timePart] = str.split('T')
    if (!timePart) return str
    const [year, month, day] = datePart.split('-').map(Number)
    const [hour, minute] = timePart.split(':').map(Number)
    return new Date(year, month - 1, day, hour, minute).toISOString()
  }

  const buildPayload = () => ({
    title: form.title,
    start_time: form.allDay ? form.start : toISO(form.start),
    end_time: form.end ? (form.allDay ? form.end : toISO(form.end)) : null,
    all_day: form.allDay,
    color: getColor(form.person),
    person: form.person,
    category: form.category,
    location: form.location || null,
    recurrence: form.recurrence !== 'none' ? form.recurrence : null,
    recurrence_end: form.recurrence_end || null,
    reminder: form.reminder || 30,
    show_countdown: form.show_countdown || false,
    user_id: session.user.id,
  })

  const isSeriesEdit = () => {
    const props = selectedEvent?.extendedProps || {}
    return !!selectedEvent && props.recurrence && props.recurrence !== 'none' && !props.isException
  }

  const saveEvent = async () => {
    const payload = buildPayload()

    if (selectedEvent && editScope === 'one' && isSeriesEdit()) {
      // Change just this date: store it as an exception to the series
      await supabase.from('events').insert({
        ...payload, recurrence: null, recurrence_end: null,
        parent_id: selectedEvent.id, original_start: occurrenceStart, is_cancelled: false,
      })
    } else if (selectedEvent && isSeriesEdit()) {
      // Change the whole series: keep its first date, apply the new time of day
      const seriesStart = selectedEvent.extendedProps.seriesStart
      if (form.allDay) {
        const day = String(seriesStart).slice(0, 10)
        const span = Math.round((parseDay(form.end.slice(0, 10)) - parseDay(form.start.slice(0, 10))) / 86400000)
        const end = parseDay(day)
        end.setDate(end.getDate() + (form.end ? span : 1))
        payload.start_time = day
        payload.end_time = fmtDay(end)
      } else {
        const formStart = new Date(toISO(form.start))
        const newStart = new Date(seriesStart)
        newStart.setHours(formStart.getHours(), formStart.getMinutes(), 0, 0)
        payload.start_time = newStart.toISOString()
        payload.end_time = form.end
          ? new Date(newStart.getTime() + (new Date(toISO(form.end)) - formStart)).toISOString()
          : null
      }
      await supabase.from('events').update(payload).eq('id', selectedEvent.id)
    } else if (selectedEvent) {
      await supabase.from('events').update(payload).eq('id', selectedEvent.id)
    } else {
      await supabase.from('events').insert(payload)
    }
    setModalOpen(false)
    fetchEvents()
  }

  const deleteEvent = async () => {
    if (!selectedEvent) return
    const props = selectedEvent.extendedProps || {}
    if (props.isException) {
      // Deleting a changed date keeps that date removed from the series
      await supabase.from('events').update({ is_cancelled: true }).eq('id', selectedEvent.id)
    } else if (editScope === 'one' && isSeriesEdit()) {
      await supabase.from('events').insert({
        ...buildPayload(), recurrence: null, recurrence_end: null,
        parent_id: selectedEvent.id, original_start: occurrenceStart, is_cancelled: true,
      })
    } else {
      await supabase.from('events').delete().eq('id', selectedEvent.id)
    }
    setModalOpen(false)
    fetchEvents()
  }

  const filteredEvents = events.filter(e => {
  if (filterPerson && e.extendedProps?.person !== filterPerson) return false
  if (filterCategory && e.extendedProps?.category !== filterCategory) return false
  return true
})

  const todayKey = (() => {
    const d = new Date()
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
  })()
  const todayWeather = weather[todayKey]
  const filtersActive = !!(filterPerson || filterCategory)
  // On a phone, Week and Month get a smaller header so the grid has room
  const compact = isMobile && view !== 'agenda'
  const phoneWeek = compact && view === 'timeGridWeek'
  const phoneMonth = compact && view === 'dayGridMonth'

  // Dinners sit in the all-day row of the 3-day view
  const dinnerEvents = !phoneWeek || !meals.ready || meals.error ? [] : [
    ...Object.entries(meals.plan)
      .filter(([date]) => !meals.menus.some(m => m.date === date))
      .map(([date, name]) => ({ id: `dinner-${date}`, title: name, start: date, allDay: true,
        backgroundColor: 'transparent', borderColor: 'transparent', extendedProps: { meal: { date } } })),
    ...meals.menus.map(m => ({ id: `menu-${m.id}`, title: `${m.name} menu`, start: m.date, allDay: true,
      backgroundColor: 'transparent', borderColor: 'transparent', extendedProps: { meal: { menuId: m.id } } })),
  ]

  // Open the 3-day view at its first event instead of at dawn
  useEffect(() => {
    if (!phoneWeek) return
    const timer = setTimeout(() => {
      const root = gridRef.current
      const body = root?.querySelector('.fc-timegrid-body')
      const scroller = body?.closest('.fc-scroller')
      if (!scroller) return
      const top = body.getBoundingClientRect().top
      const tops = [...root.querySelectorAll('.fc-timegrid-event-harness')].map(el => el.getBoundingClientRect().top - top)
      const eightAm = body.offsetHeight / 9
      scroller.scrollTop = Math.max(0, (tops.length ? Math.min(...tops) : eightAm) - 8)
    }, 80)
    return () => clearTimeout(timer)
  }, [phoneWeek, range, events.length])

  const openDay = (date) => {
    const from = new Date(date.getFullYear(), date.getMonth(), date.getDate())
    const to = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1)
    const list = calendarRef.current.getApi().getEvents()
      .filter(e => e.start < to && (e.end > from || e.start >= from))
      .sort((a, b) => (b.extendedProps.holiday ? 1 : 0) - (a.extendedProps.holiday ? 1 : 0)
        || (b.allDay ? 1 : 0) - (a.allDay ? 1 : 0) || a.start - b.start)
    setDaySheet({ date: from, list })
  }

  const swipeStart = (e) => { swipeFrom.current = [e.touches[0].clientX, e.touches[0].clientY] }
  const swipeEnd = (e) => {
    if (!swipeFrom.current) return
    const dx = e.changedTouches[0].clientX - swipeFrom.current[0]
    const dy = e.changedTouches[0].clientY - swipeFrom.current[1]
    swipeFrom.current = null
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return
    const api = calendarRef.current?.getApi()
    if (dx < 0) api?.next()
    else api?.prev()
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">

      {/* Header */}
      <div className={`px-5 md:px-8 shrink-0 ${compact ? 'pt-3 pb-2' : 'pt-5 md:pt-7 pb-3'}`}>
        <div className="flex items-start justify-between gap-3">
          {compact ? (
            <h1 className="text-xl font-bold self-center min-w-0">
              {new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
              {todayWeather && (
                <span className="ml-2 text-sm" style={{ color: 'var(--muted)' }}>{todayWeather.high}° / {todayWeather.low}°</span>
              )}
            </h1>
          ) : (
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-widest" style={{ color: 'var(--accent-ink)' }}>
                ONeil Family
              </p>
              <h1 className="page-title mt-0.5">
                {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
              </h1>
              {todayWeather && (
                <p className="text-sm font-medium mt-1 flex items-center gap-2" style={{ color: 'var(--muted)' }}>
                  <WeatherIcon code={todayWeather.code} size={18} />
                  <span>{todayWeather.high}° / {todayWeather.low}°</span>
                </p>
              )}
            </div>
          )}
          <div className="flex items-center gap-2 shrink-0">
            <button onClick={toggleAlerts} aria-label={pushState === 'on' ? 'Alerts on' : 'Alerts off'}
              title={pushState === 'on' ? 'Alerts on' : 'Alerts off'}
              className={`icon-btn ${pushState === 'on' ? 'on' : ''}`}>
              {pushState === 'on' ? <Bell size={19} /> : <BellOff size={19} />}
            </button>
            <button onClick={() => setShowLegend(!showLegend)} aria-label="Filters" title="Filters"
              className={`icon-btn ${showLegend || filtersActive ? 'on' : ''}`}>
              <SlidersHorizontal size={19} />
            </button>
            <button onClick={() => supabase.auth.signOut()} aria-label="Sign out" title="Sign out" className="icon-btn">
              <LogOut size={19} />
            </button>
          </div>
        </div>

        {/* People */}
        <div className={`${compact && !showLegend && !filtersActive ? 'hidden' : 'flex'} gap-2 overflow-x-auto ${compact ? 'pt-2' : 'pt-4'} pb-1 -mx-5 px-5 md:mx-0 md:px-0 md:flex-wrap`}>
          <button onClick={() => setFilterPerson(null)} className="chip"
            style={!filterPerson ? { background: 'var(--ink)', color: '#fff' } : { opacity: 0.7 }}>
            Everyone
          </button>
          {PERSONS.map(p => {
            const active = filterPerson === p
            return (
              <button key={p} onClick={() => setFilterPerson(active ? null : p)} className="chip"
                style={active
                  ? { background: personTint(p), color: personInk(p), boxShadow: `inset 0 0 0 2px ${personColor(p)}` }
                  : { opacity: filterPerson ? 0.55 : 1 }}>
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: personColor(p) }} />
                {label(p)}
              </button>
            )
          })}
        </div>

        {/* Category filters */}
        {showLegend && (
          <div className="card mt-3 p-4">
            <p className="lbl">Categories</p>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map(c => {
                const active = filterCategory === c
                return (
                  <button key={c} onClick={() => setFilterCategory(active ? null : c)} className="chip"
                    style={active
                      ? { background: tint(CATEGORY_COLORS[c], 0.6), color: 'var(--ink)', boxShadow: `inset 0 0 0 2px ${CATEGORY_COLORS[c]}` }
                      : { opacity: filterCategory ? 0.55 : 1 }}>
                    <span className="w-2.5 h-2.5 rounded-full" style={{ background: CATEGORY_COLORS[c] }} />
                    {label(c)}
                  </button>
                )
              })}
            </div>
            <p className="lbl mt-4">Show</p>
            <button onClick={toggleHolidays} aria-pressed={showHolidays} className="chip"
              style={showHolidays ? { ...HOLIDAY_STYLE, boxShadow: 'inset 0 0 0 2px #D9A85A' } : { opacity: 0.6 }}>
              <Flag size={14} />
              US holidays
            </button>
            {filtersActive && (
              <button onClick={() => { setFilterPerson(null); setFilterCategory(null) }}
                className="mt-3 text-sm font-semibold" style={{ color: 'var(--danger)' }}>
                Clear filters
              </button>
            )}
          </div>
        )}

        {/* View switcher */}
        <div className={`seg md:max-w-sm ${compact ? 'mt-2' : 'mt-4'}`}>
          {[
            { key: 'agenda', label: 'List' },
            { key: 'timeGridWeek', label: 'Week' },
            { key: 'dayGridMonth', label: 'Month' },
          ].map(v => (
            <button key={v.key} onClick={() => setView(v.key)}
              className={`seg-item ${view === v.key ? 'active' : ''}`}>
              {v.label}
            </button>
          ))}
        </div>
      </div>

      {/* Agenda View */}
      {view === 'agenda' && (
        <AgendaView
          events={filteredEvents}
          onEventClick={openEdit}
          onDateClick={(date) => openNew(date)}
          weather={weather}
          onOpenMeal={onOpenMeal}
          showHolidays={showHolidays}
        />
      )}

      {/* FullCalendar Views */}
      {view !== 'agenda' && (
        <div ref={gridRef} onTouchStart={compact ? swipeStart : undefined} onTouchEnd={compact ? swipeEnd : undefined}
          className={`flex-1 min-h-0 card md:mx-8 md:mb-6 md:p-4 overflow-hidden ${compact ? 'mx-2 mb-[88px] p-1' : 'mx-5 mb-28 p-2'}`}>
          <style>{`
            .fc { font-family: 'Plus Jakarta Sans', sans-serif; --fc-border-color: #EAE9E0; --fc-today-bg-color: var(--hi-soft); --fc-page-bg-color: transparent; }
            .fc .fc-toolbar { flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
            .fc .fc-toolbar-title { font-size: 1.25rem; font-weight: 700; color: var(--ink); letter-spacing: -0.01em; }
            .fc .fc-button { padding: 8px 12px; font-size: 0.8rem; border-radius: 14px; border: none; background: var(--soft); color: var(--soft-ink); font-weight: 600; box-shadow: none !important; }
            .fc .fc-button:hover { background: #E6E9DE; }
            .fc .fc-button:active { transform: scale(0.96); }
            .fc .fc-today-button { background: var(--accent-soft) !important; color: var(--accent-ink) !important; }
            .fc .fc-today-button:disabled { opacity: 0.5; }
            .fc .fc-col-header-cell { border: none; background: transparent; }
            .fc .fc-col-header-cell-cushion { font-size: 0.72rem; font-weight: 600; padding: 6px 0 4px; text-decoration: none; color: var(--muted); text-transform: uppercase; letter-spacing: 0.08em; }
            .fc .fc-col-header { border-bottom: 1px solid #EAE9E0; }
            .fc .fc-day-today .fc-col-header-cell-cushion { color: var(--hi) !important; }
            .fc .fc-timegrid-slot-label { font-size: 0.68rem; color: var(--faint); font-weight: 500; border: none; padding-right: 6px; vertical-align: top; }
            .fc .fc-timegrid-slot-label-cushion { padding: 0 6px 0 0; }
            .fc .fc-timegrid-slot { border-color: #F1F1EA; height: 44px; }
            .fc .fc-timegrid-slot-minor { border-color: transparent; }
            .fc td, .fc th { border-color: #EAE9E0; }
            .fc .fc-scrollgrid { border: none; }
            .fc .fc-scrollgrid-section > td { border: none; }
            .fc .fc-timegrid-axis { border: none; }
            .fc .fc-event { background: transparent !important; border: none !important; box-shadow: none !important; }
            .fc .fc-timegrid-event { margin: 1px 2px; }
            .fc .fc-timegrid-event .fc-event-main { padding: 0; }
            .fc .fc-daygrid-event { margin: 1px 3px; }
            .fc .fc-daygrid-event-harness { margin-bottom: 1px; }
            .fc .fc-timegrid-now-indicator-line { border-color: #e5484d; border-width: 2px; }
            .fc .fc-timegrid-now-indicator-arrow { border-color: #e5484d; }
            .fc .fc-daygrid-day-number { font-size: 0.8rem; font-weight: 600; color: var(--muted); text-decoration: none; padding: 6px 8px; }
            .fc .fc-daygrid-day.fc-day-today .fc-daygrid-day-number { color: #fff; background: var(--hi); border-radius: 9999px; min-width: 26px; height: 26px; margin: 4px; padding: 0; display: flex; align-items: center; justify-content: center; }
            .fc .fc-daygrid-more-link { font-size: 0.72rem; font-weight: 600; color: var(--accent); padding-left: 6px; }
            .fc .fc-timegrid-axis-cushion { font-size: 0.68rem; font-weight: 500; color: var(--faint); }
            .fc .fc-list-event-dot { display: none; }
            @media (max-width: 767px) {
              .fc .fc-toolbar { margin: 4px 4px 6px; }
              .fc .fc-timegrid-slot { height: 24px; }
              .fc .fc-toolbar-title { font-size: 1.05rem; }
              .fc .fc-daygrid-day-top { justify-content: center; }
              .fc .fc-daygrid-day-number { padding: 2px; font-size: 0.72rem; }
              .fc .fc-daygrid-day.fc-day-today .fc-daygrid-day-number { min-width: 20px; height: 20px; margin: 1px; }
              .fc .fc-daygrid-event { margin: 0 1px; }
              .fc .fc-daygrid-more-link { font-size: 0.62rem; padding-left: 2px; }
              .fc .fc-timegrid-axis-cushion, .fc .fc-timegrid-slot-label { font-size: 0.6rem; }
            }
          `}</style>
          <FullCalendar
            ref={calendarRef}
            datesSet={(info) => setRange(info.startStr)}
            fixedWeekCount={false}
            eventDisplay={phoneMonth ? 'block' : 'auto'}
            moreLinkClick={phoneMonth ? (info) => { openDay(info.date); return true } : 'popover'}
            plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin, rrulePlugin]}
            initialView={view === 'timeGridWeek' && isMobile ? 'timeGrid' : view}
            key={view}
            headerToolbar={{
              left: 'prev,next',
              center: 'title',
              right: 'today',
            }}
            events={[...filteredEvents, ...(showHolidays ? HOLIDAY_EVENTS : []), ...dinnerEvents]}
            selectable={true}
            selectMirror={true}
            dateClick={(info) => phoneMonth ? openDay(info.date) : openNew({ startStr: info.dateStr, allDay: info.allDay })}
            eventClick={(info) => {
              const { holiday, meal } = info.event.extendedProps
              if (phoneMonth) openDay(info.event.start)
              else if (meal) onOpenMeal(meal)
              else if (!holiday) openEdit(info)
            }}
            height="100%"
            slotMinTime="06:00:00"
            slotMaxTime={phoneWeek ? '24:00:00' : '21:00:00'}
            expandRows={!phoneWeek}
            nowIndicator={true}
            dayMaxEvents={phoneMonth ? true : 3}
            eventMinHeight={phoneWeek ? 34 : 15}
            snapDuration="00:15:00"
            views={{
  timeGrid: {
    type: 'timeGrid',
    duration: { days: 3 },
    buttonText: 'Week'
  }
}}
            dayHeaderContent={(args) => {
              if (args.view.type === 'dayGridMonth') {
                return <span style={{ fontSize: '0.72rem', fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--muted)' }}>{args.text}</span>
              }
              const d = new Date(args.date)
              const dateStr = d.getFullYear() + '-' +
                String(d.getMonth() + 1).padStart(2, '0') + '-' +
                String(d.getDate()).padStart(2, '0')
              const w = weather[dateStr]
              const dayName = d.toLocaleDateString('en-US', { weekday: 'short' })
              const dayNum = d.getDate()
              return (
                <div style={{ textAlign: 'center', padding: '4px 0' }}>
                  <div style={{ fontSize: '0.72rem', color: args.isToday ? 'var(--hi)' : 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: '600' }}>
                    {dayName}
                  </div>
                  <div style={{ fontSize: '1.05rem', fontWeight: '600', color: args.isToday ? 'var(--hi)' : 'var(--ink)' }}>
                    {dayNum}
                  </div>
                  {w && view === 'timeGridWeek' && isMobile && (
                    <div style={{ fontSize: '0.65rem', fontWeight: 500 }}>
                      <span style={{ color: '#e5736f' }}>{w.high}°</span> <span style={{ color: '#6aa5e8' }}>{w.low}°</span>
                    </div>
                  )}
                  {w && view === 'timeGridWeek' && !isMobile && (
                    <div style={{ fontSize: '0.68rem', color: 'var(--muted)', lineHeight: '1.4', fontWeight: '500' }}>
                      <div style={{ display: 'flex', justifyContent: 'center' }}><WeatherIcon code={w.code} size={15} /></div>
                      <div style={{ color: '#e5736f' }}>{w.high}°</div>
                      <div style={{ color: '#6aa5e8' }}>{w.low}°</div>
                    </div>
                  )}
                </div>
              )
            }}
            eventContent={(arg) => {
              const person = arg.event.extendedProps?.person
              const isGrid = arg.view.type.startsWith('timeGrid')
              const tiny = phoneMonth ? { borderRadius: '4px', padding: '0 2px', fontSize: '0.6rem', textOverflow: 'clip' } : {}
              if (arg.event.extendedProps?.meal) {
                return (
                  <div style={{ background: 'var(--meal)', color: 'var(--meal-ink)', borderRadius: '8px', padding: '1px 5px', width: '100%',
                    fontSize: '0.68rem', fontWeight: 600, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>
                    {arg.event.title}
                  </div>
                )
              }
              if (arg.event.extendedProps?.holiday) {
                return (
                  <div title={arg.event.title} style={{
                    ...HOLIDAY_STYLE, borderRadius: isGrid ? '12px' : '9999px', padding: '2px 9px', width: '100%',
                    fontSize: '0.73rem', fontWeight: 600, lineHeight: '1.3', overflow: 'hidden',
                    whiteSpace: isGrid ? 'normal' : 'nowrap', textOverflow: 'ellipsis', cursor: 'default', ...tiny,
                  }}>
                    {arg.event.title}
                  </div>
                )
              }
              return (
                <div style={{
                  background: personTint(person),
                  color: personInk(person),
                  borderRadius: isGrid ? '12px' : '9999px',
                  padding: isGrid ? '4px 8px' : '2px 9px',
                  fontSize: '0.73rem',
                  fontWeight: '600',
                  overflow: 'hidden',
                  whiteSpace: isGrid ? 'normal' : 'nowrap',
                  textOverflow: 'ellipsis',
                  wordBreak: 'break-word',
                  width: '100%',
                  height: isGrid ? '100%' : 'auto',
                  lineHeight: '1.3',
                  borderLeft: isGrid ? `4px solid ${personColor(person)}` : 'none',
                  ...tiny,
                }}>
                  {isGrid && arg.timeText && !phoneWeek && (
                    <div style={{ fontSize: '0.65rem', opacity: 0.8, fontWeight: 500 }}>{arg.timeText}</div>
                  )}
                  {arg.event.extendedProps?.rawTitle || arg.event.title}
                  {phoneWeek && isGrid && !arg.event.allDay && (
                    <div style={{ fontSize: '0.62rem', opacity: 0.8, fontWeight: 500 }}>{formatTime(arg.event.start)}</div>
                  )}
                </div>
              )
            }}
          />
        </div>
      )}

      {/* A day from the phone's Month view */}
      {daySheet && (
        <div className="modal-backdrop" onClick={() => setDaySheet(null)}>
          <div className="modal-sheet space-y-2" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold">
                {daySheet.date.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
              </h3>
              <button className="icon-btn" onClick={() => setDaySheet(null)} aria-label="Close"><X size={20} /></button>
            </div>
            {daySheet.list.length === 0 && <p className="text-sm font-medium py-2" style={{ color: 'var(--muted)' }}>Nothing planned</p>}
            {daySheet.list.map(e => e.extendedProps.holiday ? (
              <div key={e.id} className="flex items-center gap-2 rounded-2xl px-3 py-2 text-sm font-semibold" style={HOLIDAY_STYLE}>
                <Flag size={15} className="shrink-0" />{e.title}
              </div>
            ) : (
              <button key={`${e.id}-${e.startStr}`} className="w-full text-left rounded-[20px] py-3 px-4"
                style={{ background: personTint(e.extendedProps.person, 0.76) }}
                onClick={() => { setDaySheet(null); openEdit(e) }}>
                <span className="flex items-start justify-between gap-2">
                  <span className="min-w-0 font-semibold break-words">{e.extendedProps.rawTitle || e.title}</span>
                  {e.extendedProps.show_countdown && <CountdownBadge date={e.start} person={e.extendedProps.person} />}
                </span>
                <span className="block text-xs font-medium" style={{ color: personInk(e.extendedProps.person) }}>
                  {e.allDay ? 'All day' : `${formatTime(e.start)}${e.end ? ` – ${formatTime(e.end)}` : ''}`} · {label(e.extendedProps.person || 'family')}
                </span>
              </button>
            ))}
            {meals.ready && !meals.error && (() => {
              const date = fmtDay(daySheet.date)
              const menu = meals.menus.find(m => m.date === date)
              return (
                <button className="w-full text-left flex items-center gap-2 rounded-2xl px-3 py-2.5 text-sm font-medium"
                  style={{ background: 'var(--soft)' }}
                  onClick={() => onOpenMeal(menu ? { menuId: menu.id } : { date })}>
                  <Utensils size={16} className="shrink-0" />{menu ? `${menu.name} menu` : meals.plan[date] || 'Add dinner'}
                </button>
              )
            })()}
            <button className="btn btn-primary w-full !mt-4"
              onClick={() => { const date = fmtDay(daySheet.date); setDaySheet(null); openNew({ startStr: `${date}T09:00` }) }}>
              <Plus size={18} />Add event
            </button>
          </div>
        </div>
      )}

      {/* Add button */}
      <button
        aria-label="Add event"
        onClick={() => {
          // Round up to the next 15 minutes so the time picker has a matching option
          const now = new Date()
          now.setMinutes(Math.ceil((now.getMinutes() + 1) / 15) * 15, 0, 0)
          openNew({ startStr: fmtLocal(now), allDay: false })
        }}
        className="fixed right-5 md:right-8 md:bottom-8 w-16 h-16 text-white rounded-full flex items-center justify-center z-40 transition active:scale-95"
        style={{
          bottom: isMobile ? 'calc(env(safe-area-inset-bottom) + 96px)' : undefined,
          background: 'linear-gradient(135deg, var(--grad), var(--accent))',
          boxShadow: '0 12px 28px var(--glow)',
        }}>
        <Plus size={30} strokeWidth={2.8} />
      </button>

      {/* Repeating event: this one or all? */}
      {scopePrompt && (
        <div className="modal-backdrop" onClick={() => setScopePrompt(null)}>
          <div className="modal-sheet space-y-3" onClick={e => e.stopPropagation()}>
            <h2 className="text-xl font-bold">Repeating event</h2>
            <p className="text-sm font-medium" style={{ color: 'var(--muted)' }}>
              Which events do you want to change?
            </p>
            <button onClick={() => beginEdit(scopePrompt, 'one')} className="btn btn-primary w-full">
              Just this event
            </button>
            <button onClick={() => beginEdit(scopePrompt, 'all')} className="btn btn-soft w-full">
              All events in the series
            </button>
            <button onClick={() => setScopePrompt(null)} className="w-full py-2 text-sm font-semibold" style={{ color: 'var(--muted)' }}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Event form */}
      {modalOpen && (
        <div className="modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="modal-sheet space-y-5" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold">{selectedEvent ? 'Edit event' : 'New event'}</h2>
                {selectedEvent && isSeriesEdit() && (
                  <p className="text-xs font-medium mt-0.5" style={{ color: 'var(--muted)' }}>
                    {editScope === 'one' ? 'Only this event' : 'All events in the series'}
                  </p>
                )}
              </div>
              <button onClick={() => setModalOpen(false)} aria-label="Close"
                className="icon-btn !shadow-none" style={{ background: 'var(--soft)' }}>
                <X size={20} />
              </button>
            </div>

            <input
              className="field !text-lg !font-semibold"
              placeholder="Event title"
              value={form.title}
              onChange={e => setForm({...form, title: e.target.value})} />

            <div className="flex items-center justify-between rounded-2xl px-4 py-3" style={{ background: 'var(--soft)' }}>
              <span className="text-sm font-semibold">All day</span>
              <Switch on={form.allDay} onChange={v => setForm({...form, allDay: v})} />
            </div>

            <div>
              <label className="lbl">Start</label>
              {form.allDay ? (
                <input type="date"
                  className="field"
                  value={form.start?.slice(0, 10)}
                  onChange={e => setForm({...form, start: e.target.value})} />
              ) : (
                <div className="flex gap-2">
                  <input type="date"
                    className="field flex-1 min-w-0"
                    value={form.start?.slice(0, 10)}
                    onChange={e => {
                      const timePart = form.start?.slice(11, 16) || '09:00'
                      const newStart = `${e.target.value}T${timePart}`
                      const endDate = new Date(newStart)
                      endDate.setHours(endDate.getHours() + 1)
                      const newEnd = endDate.getFullYear() + '-' +
                        String(endDate.getMonth() + 1).padStart(2, '0') + '-' +
                        String(endDate.getDate()).padStart(2, '0') + 'T' +
                        String(endDate.getHours()).padStart(2, '0') + ':' +
                        String(endDate.getMinutes()).padStart(2, '0')
                      setForm({...form, start: newStart, end: newEnd})
                    }} />
                  <select
                    className="field !w-auto"
                    value={form.start?.slice(11, 16) || '09:00'}
                    onChange={e => {
                      const datePart = form.start?.slice(0, 10) || new Date().toISOString().slice(0, 10)
                      const newStart = `${datePart}T${e.target.value}`
                      const endDate = new Date(newStart)
                      endDate.setHours(endDate.getHours() + 1)
                      const newEnd = endDate.getFullYear() + '-' +
                        String(endDate.getMonth() + 1).padStart(2, '0') + '-' +
                        String(endDate.getDate()).padStart(2, '0') + 'T' +
                        String(endDate.getHours()).padStart(2, '0') + ':' +
                        String(endDate.getMinutes()).padStart(2, '0')
                      setForm({...form, start: newStart, end: newEnd})
                    }}>
                    {TIME_OPTIONS.map(t => (
                      <option key={t.value} value={t.value}>{t.label}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div>
              <label className="lbl">End</label>
              {form.allDay ? (
                <input type="date"
                  className="field"
                  value={form.end?.slice(0, 10)}
                  onChange={e => setForm({...form, end: e.target.value})} />
              ) : (
                <div className="flex gap-2">
                  <input type="date"
                    className="field flex-1 min-w-0"
                    value={form.end?.slice(0, 10)}
                    onChange={e => {
                      const timePart = form.end?.slice(11, 16) || '10:00'
                      setForm({...form, end: `${e.target.value}T${timePart}`})
                    }} />
                  <select
                    className="field !w-auto"
                    value={form.end?.slice(11, 16) || '10:00'}
                    onChange={e => {
                      const datePart = form.end?.slice(0, 10) || new Date().toISOString().slice(0, 10)
                      setForm({...form, end: `${datePart}T${e.target.value}`})
                    }}>
                    {TIME_OPTIONS.map(t => (
                      <option key={t.value} value={t.value}>{t.label}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div>
              <label className="lbl">Location</label>
              <input className="field"
                placeholder="Add a location"
                value={form.location}
                onChange={e => setForm({...form, location: e.target.value})} />
            </div>

            <div>
              <label className="lbl">Who is this for?</label>
              <div className="flex flex-wrap gap-2">
                {PERSONS.map(p => {
                  const active = form.person === p
                  return (
                    <button key={p} onClick={() => setForm({...form, person: p})} className="chip"
                      style={active ? { background: personTint(p), color: personInk(p), boxShadow: `inset 0 0 0 2px ${personColor(p)}` } : undefined}>
                      <span className="w-2.5 h-2.5 rounded-full" style={{ background: personColor(p) }} />
                      {label(p)}
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <label className="lbl">Category</label>
              <div className="flex flex-wrap gap-2">
                {CATEGORIES.map(c => {
                  const active = form.category === c
                  return (
                    <button key={c} onClick={() => setForm({...form, category: c})} className="chip"
                      style={active ? { background: tint(CATEGORY_COLORS[c], 0.6), color: 'var(--ink)', boxShadow: `inset 0 0 0 2px ${CATEGORY_COLORS[c]}` } : undefined}>
                      <span className="w-2.5 h-2.5 rounded-full" style={{ background: CATEGORY_COLORS[c] }} />
                      {label(c)}
                    </button>
                  )
                })}
              </div>
            </div>

            {editScope !== 'one' && !selectedEvent?.extendedProps?.isException && (
              <>
            <div>
              <label className="lbl">Repeat</label>
              <div className="seg">
                {RECURRENCE.map(r => (
                  <button key={r} onClick={() => setForm({...form, recurrence: r})}
                    className={`seg-item !px-1 !text-[13px] ${form.recurrence === r ? 'active' : ''}`}>
                    {r === 'none' ? 'Never' : label(r)}
                  </button>
                ))}
              </div>
            </div>

            {form.recurrence !== 'none' && (
              <div>
                <label className="lbl">Repeat ends (optional)</label>
                <input type="date"
                  className="field"
                  value={form.recurrence_end}
                  onChange={e => setForm({...form, recurrence_end: e.target.value})} />
              </div>
            )}

              </>
            )}

            <div>
              <label className="lbl">Reminder</label>
              <div className="seg">
                {[15, 30, 60].map(r => (
                  <button key={r} onClick={() => setForm({...form, reminder: r})}
                    className={`seg-item ${form.reminder === r ? 'active' : ''}`}>
                    {r === 60 ? '1 hour' : `${r} min`}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between rounded-2xl px-4 py-3" style={{ background: 'var(--soft)' }}>
              <span className="text-sm font-semibold">Count down the days</span>
              <Switch on={!!form.show_countdown} onChange={v => setForm({...form, show_countdown: v})} />
            </div>

            <div className="flex gap-2 pt-1">
              <button onClick={saveEvent} className="btn btn-primary flex-[2]">Save</button>
              {selectedEvent && (
                <button onClick={deleteEvent} className="btn btn-danger flex-1">
                  {isSeriesEdit() ? (editScope === 'one' ? 'Delete this' : 'Delete all') : 'Delete'}
                </button>
              )}
              <button onClick={() => setModalOpen(false)} className="btn btn-soft flex-1">Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

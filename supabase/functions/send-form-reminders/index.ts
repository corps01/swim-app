import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2'

// Cron runs every 15 minutes: eligible from two hours before the Session until it starts.
const WINDOW_MS = 2 * 60 * 60 * 1000
const ONESIGNAL_URL = 'https://onesignal.com/api/v1/notifications'

interface DueReminder {
  userId: string
  childId: string
  childName: string
  courseId: string
  sessionDate: string
  timeLabel: string
  playerId: string | null
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

async function processCourseBookingNotifications(supabase: SupabaseClient, appId: string, restKey: string) {
  const expiry = await supabase.rpc('course_waitlist_expire_offers')
  if (expiry.error) throw new Error(`Waitlist expiry: ${expiry.error.message}`)
  const claim = await supabase.rpc('claim_course_booking_notifications')
  if (claim.error) throw new Error(`Booking notification queue: ${claim.error.message}`)
  let sent = 0, failed = 0, skipped = 0
  for (const item of (claim.data ?? []) as Array<{id:string;event_type:string;locale:string;payload:Record<string,unknown>;onesignal_player_id:string|null}>) {
    if (!item.onesignal_player_id) {
      await supabase.rpc('finish_course_booking_notification',{p_id:item.id,p_success:false,p_error:'No registered push device; email delivery is not configured.'})
      skipped += 1
      continue
    }
    const course = typeof item.payload.course_name === 'string' ? item.payload.course_name : 'Course'
    const expires = typeof item.payload.expires_at === 'string' ? new Date(item.payload.expires_at).toLocaleString(item.locale==='es'?'es':'en') : ''
    const position = typeof item.payload.position === 'number' ? item.payload.position : null
    const text = item.locale==='es'
      ? item.event_type==='spot_offered' ? {title:'Lugar disponible',body:`Se liberó un lugar en ${course}. Acepta antes de ${expires}.`}
        : item.event_type==='waitlist_joined' ? {title:'Lista de espera',body:`Te agregamos a la lista de espera de ${course}${position?` en la posición ${position}`:''}.`}
        : item.event_type==='offer_expired' ? {title:'La oferta venció',body:`La oferta para ${course} venció. Puedes consultar tus listas de espera activas.`}
        : item.event_type==='booking_confirmed' ? {title:'Inscripción confirmada',body:`La inscripción a ${course} está confirmada.`}
        : item.event_type==='course_cancelled' ? {title:'Curso cancelado',body:`El curso ${course} fue cancelado. Contacta a tu instructor sobre los pagos externos.`}
        : {title:'Actualización de inscripción',body:`Hay una actualización para ${course}.`}
      : item.event_type==='spot_offered' ? {title:'A place is available',body:`A place opened in ${course}. Accept by ${expires}.`}
        : item.event_type==='waitlist_joined' ? {title:'Waitlist joined',body:`You joined the waitlist for ${course}${position?` at position ${position}`:''}.`}
        : item.event_type==='offer_expired' ? {title:'Offer expired',body:`The offer for ${course} expired. You can check your active waitlists.`}
        : item.event_type==='booking_confirmed' ? {title:'Enrollment confirmed',body:`Enrollment in ${course} is confirmed.`}
        : item.event_type==='course_cancelled' ? {title:'Course cancelled',body:`${course} was cancelled. Contact your instructor about external payments.`}
        : {title:'Enrollment update',body:`There is an update about ${course}.`}
    const response = await fetch(ONESIGNAL_URL,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Basic ${restKey}`},body:JSON.stringify({app_id:appId,include_player_ids:[item.onesignal_player_id],headings:{en:text.title,es:text.title},contents:{en:text.body,es:text.body},data:{deep_link:'/waitlists',event_type:item.event_type,offer_expires_at:item.payload.expires_at??null}})})
    const result = await response.json().catch(()=>({})) as {id?:string;errors?:unknown}
    const ok = response.ok && Boolean(result.id)
    await supabase.rpc('finish_course_booking_notification',{p_id:item.id,p_success:ok,p_error:ok?null:JSON.stringify(result.errors??result).slice(0,500)})
    if(ok) sent+=1; else failed+=1
  }
  return {sent,failed,skipped,expired:expiry.data}
}

async function processScheduleChangeNotifications(supabase: SupabaseClient, appId: string, restKey: string) {
  const pending = await supabase.from('schedule_change_notifications')
    .select('id,parent_id,child_id,class_id,session_date,day_of_week,event_type,is_cancelled,start_time,end_time,note,push_attempts')
    .is('push_processed_at', null).lt('push_attempts', 6).order('created_at').limit(100)
  if (pending.error) throw new Error(`Schedule change notifications: ${pending.error.message}`)
  const rows = pending.data ?? []
  if (!rows.length) return { sent: 0, failed: 0, skipped: 0 }

  const parentIds = [...new Set(rows.map(row => row.parent_id))]
  const childIds = [...new Set(rows.map(row => row.child_id))]
  const courseIds = [...new Set(rows.map(row => row.class_id))]
  const [profiles, preferences, children, courses] = await Promise.all([
    supabase.from('profiles').select('id,onesignal_player_id,preferred_locale').in('id', parentIds),
    supabase.from('notification_preferences').select('user_id,push_notifications_enabled').in('user_id', parentIds),
    supabase.from('children').select('id,first_name').in('id', childIds),
    supabase.from('classes').select('id,name,timezone').in('id', courseIds),
  ])
  for (const result of [profiles, preferences, children, courses]) if (result.error) throw new Error(result.error.message)
  const profileById = new Map((profiles.data ?? []).map(row => [row.id, row]))
  const preferencesById = new Map((preferences.data ?? []).map(row => [row.user_id, row]))
  const childById = new Map((children.data ?? []).map(row => [row.id, row]))
  const courseById = new Map((courses.data ?? []).map(row => [row.id, row]))
  const counts = { sent: 0, failed: 0, skipped: 0 }

  for (const row of rows) {
    const profile = profileById.get(row.parent_id)
    const preference = preferencesById.get(row.parent_id)
    const child = childById.get(row.child_id)
    const course = courseById.get(row.class_id)
    const playerId = profile?.onesignal_player_id
    const enabled = preference?.push_notifications_enabled !== false
    if (!enabled || !playerId || !child || !course) {
      const update = await supabase.from('schedule_change_notifications').update({ push_processed_at: new Date().toISOString(), push_last_error: enabled && !playerId ? 'No registered push device' : null }).eq('id', row.id)
      if (update.error) throw new Error(update.error.message)
      counts.skipped += 1
      continue
    }
    const locale = profile.preferred_locale === 'es' ? 'es' : 'en'
    const zone = course.timezone || 'UTC'
    const dateParts = row.session_date ? String(row.session_date).slice(0, 10).split('-').map(Number) : null
    const dayLabel = dateParts
      ? new Intl.DateTimeFormat(locale === 'es' ? 'es' : 'en', { timeZone: zone, weekday: 'long', month: 'short', day: 'numeric' }).format(new Date(Date.UTC(dateParts[0], dateParts[1] - 1, dateParts[2], 12)))
      : row.day_of_week ? `${locale === 'es' ? 'cada ' : 'every '}${new Intl.DateTimeFormat(locale === 'es' ? 'es' : 'en', { timeZone: 'UTC', weekday: 'long' }).format(new Date(Date.UTC(2024, 0, row.day_of_week)))}` : ''
    const timeLabel = row.start_time ? new Intl.DateTimeFormat(locale === 'es' ? 'es' : 'en', { timeZone: 'UTC', hour: 'numeric', minute: '2-digit' }).format(new Date(`1970-01-01T${row.start_time}Z`)) : ''
    const title = locale === 'es'
      ? row.is_cancelled ? 'Sesión cancelada' : row.event_type === 'session_restored' ? 'Horario habitual restablecido' : row.event_type === 'student_time_unassigned' ? 'Falta asignar el horario semanal' : row.event_type === 'student_time_changed' ? 'Cambió el horario semanal' : 'Cambió el horario de la sesión'
      : row.is_cancelled ? 'Session canceled' : row.event_type === 'session_restored' ? 'Usual Session schedule restored' : row.event_type === 'student_time_unassigned' ? 'Recurring Session time unassigned' : row.event_type === 'student_time_changed' ? 'Recurring Session time changed' : 'Session time changed'
    const body = locale === 'es'
      ? row.is_cancelled ? `${child.first_name} · ${course.name} · ${dayLabel}${row.note ? ` · ${row.note}` : ''}` : row.event_type === 'student_time_unassigned' ? `${child.first_name} · ${course.name} · ${dayLabel}; consulta con tu instructor para confirmar el horario.` : `${child.first_name} · ${course.name} · ${dayLabel}${timeLabel ? ` a las ${timeLabel}` : ''}${row.note ? ` · ${row.note}` : ''}`
      : row.is_cancelled ? `${child.first_name} · ${course.name} · ${dayLabel}${row.note ? ` · ${row.note}` : ''}` : row.event_type === 'student_time_unassigned' ? `${child.first_name} · ${course.name} · ${dayLabel}; contact your instructor to confirm the time.` : `${child.first_name} · ${course.name} · ${dayLabel}${timeLabel ? ` at ${timeLabel}` : ''}${row.note ? ` · ${row.note}` : ''}`
    const response = await fetch(ONESIGNAL_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Basic ${restKey}` },
      body: JSON.stringify({ app_id: appId, include_player_ids: [playerId], headings: { en: title, es: title }, contents: { en: body, es: body }, data: { deep_link: '/today', schedule_change_id: row.id } }),
    })
    const result = await response.json().catch(() => ({})) as { id?: string; errors?: unknown }
    const notificationId = typeof result.id === 'string' ? result.id : null
    const ok = response.ok && Boolean(notificationId)
    const attempts = Number(row.push_attempts ?? 0) + 1
    const update = await supabase.from('schedule_change_notifications').update({
      push_processed_at: ok || attempts >= 6 ? new Date().toISOString() : null,
      push_attempts: attempts,
      push_last_error: ok ? null : JSON.stringify(result.errors ?? result).slice(0, 500),
      onesignal_notification_id: notificationId,
    }).eq('id', row.id)
    if (update.error) throw new Error(update.error.message)
    if (ok) counts.sent += 1
    else counts.failed += 1
  }
  return counts
}

function authorized(req: Request): boolean {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim()
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  const cronSecret = Deno.env.get('FORM_REMINDERS_CRON_SECRET') ?? ''
  if (serviceKey && token === serviceKey) return true
  if (cronSecret && token === cronSecret) return true
  return false
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null
}

function timezoneOffsetMs(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)
  const read = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0)
  const wallAsUtc = Date.UTC(read('year'), read('month') - 1, read('day'), read('hour'), read('minute'), read('second'))
  return wallAsUtc - Math.floor(date.getTime() / 1000) * 1000
}

function zonedWallTimeToUtc(dateKey: string, time: string, timeZone: string): Date {
  const [year, month, day] = dateKey.split('-').map(Number)
  const [hour, minute, second] = time.split(':').map(Number)
  const guess = Date.UTC(year, month - 1, day, hour, minute, second || 0)
  let utc = guess - timezoneOffsetMs(new Date(guess), timeZone)
  utc = guess - timezoneOffsetMs(new Date(utc), timeZone)
  return new Date(utc)
}

function formatDateKey(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const read = (type: string) => parts.find((part) => part.type === type)?.value ?? ''
  return `${read('year')}-${read('month')}-${read('day')}`
}

function addDays(dateKey: string, timeZone: string): string {
  const [year, month, day] = dateKey.split('-').map(Number)
  const probe = new Date(Date.UTC(year, month - 1, day + 1, 12))
  void timeZone // Date-only arithmetic must not shift in UTC+13/14 locations.
  return `${probe.getUTCFullYear()}-${String(probe.getUTCMonth() + 1).padStart(2, '0')}-${String(probe.getUTCDate()).padStart(2, '0')}`
}

function isoDayOfWeek(dateKey: string): number {
  const [year, month, day] = dateKey.split('-').map(Number)
  const weekday = new Date(Date.UTC(year, month - 1, day, 12)).getUTCDay()
  return weekday === 0 ? 7 : weekday
}

async function findDueReminders(supabase: SupabaseClient, now: Date): Promise<DueReminder[]> {
  const { data: budQuestions, error: questionError } = await supabase
    .from('question_bank')
    .select('id')
    .eq('category', 'isr_buds')
  if (questionError) throw new Error(questionError.message)
  const questionIds = (budQuestions ?? [])
    .map((row) => asRecord(row)?.id)
    .filter((id): id is string => typeof id === 'string')
  if (questionIds.length === 0) return []

  const { data: templateLinks, error: linkError } = await supabase
    .from('form_template_questions')
    .select('template_id')
    .in('question_id', questionIds)
  if (linkError) throw new Error(linkError.message)
  const templateIds = [...new Set(
    (templateLinks ?? [])
      .map((row) => asRecord(row)?.template_id)
      .filter((id): id is string => typeof id === 'string'),
  )]
  if (templateIds.length === 0) return []

  const { data: templates, error: templateError } = await supabase
    .from('form_templates')
    .select('id')
    .in('id', templateIds)
    .eq('is_active', true)
  if (templateError) throw new Error(templateError.message)
  const activeTemplateIds = (templates ?? [])
    .map((row) => asRecord(row)?.id)
    .filter((id): id is string => typeof id === 'string')
  if (activeTemplateIds.length === 0) return []

  const { data: courseForms, error: formError } = await supabase
    .from('class_forms')
    .select('class_id, template_id')
    .in('template_id', activeTemplateIds)
  if (formError) throw new Error(formError.message)

  const templatesByCourse = new Map<string, string[]>()
  for (const row of courseForms ?? []) {
    const record = asRecord(row)
    if (!record || typeof record.class_id !== 'string' || typeof record.template_id !== 'string') continue
    const list = templatesByCourse.get(record.class_id) ?? []
    list.push(record.template_id)
    templatesByCourse.set(record.class_id, list)
  }
  const courseIds = [...templatesByCourse.keys()]
  if (courseIds.length === 0) return []

  const since = new Date(now.getTime() - 48 * 60 * 60 * 1000).toISOString()
  const [coursesResult, rulesResult, exceptionsResult, enrollmentsResult, submissionsResult] = await Promise.all([
    supabase.from('classes').select('id, timezone, slot_interval_minutes').in('id', courseIds),
    supabase
      .from('class_schedule_rules')
      .select('class_id, day_of_week, start_time, end_time, effective_from, effective_until')
      .in('class_id', courseIds),
    supabase
      .from('class_schedule_exceptions')
      .select('class_id, exception_date, is_cancelled, override_start_time, override_end_time')
      .in('class_id', courseIds),
    supabase
      .from('child_instructor_relationships')
      .select('child_id, class_id, status')
      .in('class_id', courseIds)
      .eq('status', 'active'),
    supabase
      .from('form_submissions')
      .select('child_id, class_id, template_id, session_date, signed_at')
      .in('class_id', courseIds)
      .gte('signed_at', since),
  ])
  for (const result of [coursesResult, rulesResult, exceptionsResult, enrollmentsResult, submissionsResult]) {
    if (result.error) throw new Error(result.error.message)
  }

  const intervalByCourse = new Map<string, number>()
  const zoneByCourse = new Map<string, string>()
  for (const row of coursesResult.data ?? []) {
    const record = asRecord(row)
    if (record && typeof record.id === 'string' && typeof record.timezone === 'string') {
      zoneByCourse.set(record.id, record.timezone)
      intervalByCourse.set(record.id, Number(record.slot_interval_minutes) || 0)
    }
  }

  const windowEnd = now.getTime() + WINDOW_MS
  const blockSessions: Array<{
    courseId: string
    sessionDate: string
    blockStart: string
    ruleStart: string
    ruleEnd: string
    blockEnd: string
    timeZone: string
  }> = []

  for (const courseId of courseIds) {
    const timeZone = zoneByCourse.get(courseId)
    if (!timeZone) continue
    let dateKey = formatDateKey(now, timeZone)
    for (let day = 0; day < 2; day += 1) {
      const exception = (exceptionsResult.data ?? []).map(asRecord).find((record) =>
        record?.class_id === courseId && record.exception_date === dateKey,
      )
      const cancelled = exception?.is_cancelled === true
      if (!cancelled) {
        for (const raw of rulesResult.data ?? []) {
          const rule = asRecord(raw)
          if (!rule || rule.class_id !== courseId) continue
          if (rule.day_of_week !== isoDayOfWeek(dateKey)) continue
          if (typeof rule.effective_from === 'string' && dateKey < rule.effective_from) continue
          if (typeof rule.effective_until === 'string' && dateKey > rule.effective_until) continue
          const startTime = typeof exception?.override_start_time === 'string'
            ? exception.override_start_time
            : rule.start_time
          if (typeof startTime !== 'string' || typeof rule.start_time !== 'string' || typeof rule.end_time !== 'string') continue
          blockSessions.push({ courseId, sessionDate: dateKey, blockStart: startTime, ruleStart: rule.start_time, ruleEnd: rule.end_time, blockEnd: typeof exception?.override_end_time === 'string' ? exception.override_end_time : rule.end_time, timeZone })
        }
      }
      dateKey = addDays(dateKey, timeZone)
    }
  }
  if (blockSessions.length === 0) return []

  const childIds = new Set<string>()
  const enrollments: Array<{ childId: string; courseId: string }> = []
  for (const row of enrollmentsResult.data ?? []) {
    const record = asRecord(row)
    if (!record || typeof record.child_id !== 'string' || typeof record.class_id !== 'string') continue
    childIds.add(record.child_id)
    enrollments.push({ childId: record.child_id, courseId: record.class_id })
  }
  if (childIds.size === 0) return []

  const { data: assignmentRows, error: assignmentError } = await supabase
    .from('class_slot_assignments')
    .select('class_id, child_id, day_of_week, slot_start_time')
    .in('class_id', [...new Set(enrollments.map((row) => row.courseId))])
  if (assignmentError) throw new Error(assignmentError.message)
  const assignmentsByKey = new Map<string, Array<{ dayOfWeek: number; start: string }>>()
  for (const row of assignmentRows ?? []) {
    const record = asRecord(row)
    if (!record || typeof record.class_id !== 'string' || typeof record.child_id !== 'string') continue
    if (typeof record.day_of_week !== 'number' || typeof record.slot_start_time !== 'string') continue
    const key = `${record.child_id}:${record.class_id}`
    const list = assignmentsByKey.get(key) ?? []
    list.push({ dayOfWeek: record.day_of_week, start: record.slot_start_time })
    assignmentsByKey.set(key, list)
  }

  const ids = [...childIds]
  const [childrenResult, parentsResult] = await Promise.all([
    supabase.from('children').select('id, first_name, last_name').in('id', ids),
    supabase.from('parent_child_relationships').select('parent_id, child_id').in('child_id', ids),
  ])
  if (childrenResult.error) throw new Error(childrenResult.error.message)
  if (parentsResult.error) throw new Error(parentsResult.error.message)

  const nameByChild = new Map<string, string>()
  for (const row of childrenResult.data ?? []) {
    const record = asRecord(row)
    if (!record || typeof record.id !== 'string') continue
    const first = typeof record.first_name === 'string' ? record.first_name.trim() : ''
    const last = typeof record.last_name === 'string' ? record.last_name.trim() : ''
    nameByChild.set(record.id, `${first} ${last}`.trim() || 'your student')
  }

  const parentsByChild = new Map<string, string[]>()
  const parentIds = new Set<string>()
  for (const row of parentsResult.data ?? []) {
    const record = asRecord(row)
    if (!record || typeof record.parent_id !== 'string' || typeof record.child_id !== 'string') continue
    const list = parentsByChild.get(record.child_id) ?? []
    list.push(record.parent_id)
    parentsByChild.set(record.child_id, list)
    parentIds.add(record.parent_id)
  }
  if (parentIds.size === 0) return []

  const parentIdList = [...parentIds]
  const [profilesResult, prefsResult] = await Promise.all([
    supabase.from('profiles').select('id, onesignal_player_id').in('id', parentIdList),
    supabase
      .from('notification_preferences')
      .select('user_id, push_notifications_enabled')
      .in('user_id', parentIdList),
  ])
  if (profilesResult.error) throw new Error(profilesResult.error.message)
  if (prefsResult.error) throw new Error(prefsResult.error.message)

  const playerByUser = new Map<string, string | null>()
  for (const row of profilesResult.data ?? []) {
    const record = asRecord(row)
    if (!record || typeof record.id !== 'string') continue
    playerByUser.set(record.id, typeof record.onesignal_player_id === 'string' ? record.onesignal_player_id : null)
  }
  const pushOff = new Set<string>()
  for (const row of prefsResult.data ?? []) {
    const record = asRecord(row)
    if (record && typeof record.user_id === 'string' && record.push_notifications_enabled === false) {
      pushOff.add(record.user_id)
    }
  }

  const signedToday = new Set<string>()
  for (const row of submissionsResult.data ?? []) {
    const record = asRecord(row)
    if (
      !record ||
      typeof record.child_id !== 'string' ||
      typeof record.class_id !== 'string' ||
      typeof record.template_id !== 'string' ||
      typeof record.signed_at !== 'string'
    ) {
      continue
    }
    const timeZone = zoneByCourse.get(record.class_id)
    if (!timeZone) continue
    const signedDate = typeof record.session_date === 'string' ? record.session_date : formatDateKey(new Date(record.signed_at), timeZone)
    signedToday.add(`${record.child_id}:${record.class_id}:${record.template_id}:${signedDate}`)
  }

  const reminders: DueReminder[] = []
  const seen = new Set<string>()
  for (const session of blockSessions) {
    const templateIdsForCourse = templatesByCourse.get(session.courseId) ?? []
    for (const enrollment of enrollments) {
      if (enrollment.courseId !== session.courseId) continue
      const childAssignments = assignmentsByKey.get(`${enrollment.childId}:${enrollment.courseId}`) ?? []
      const match = childAssignments.find((row) => row.dayOfWeek === isoDayOfWeek(session.sessionDate))
      const interval = intervalByCourse.get(session.courseId) ?? 0
      if ((interval > 0 || childAssignments.length > 0) && !match) continue
      const minutes = (clock: string) => { const [h, m] = clock.split(':').map(Number); return h * 60 + m }
      const offset = minutes(session.blockStart) - minutes(session.ruleStart)
      const effective = match ? minutes(match.start) + offset : minutes(session.blockStart)
      if (match && (minutes(match.start) < minutes(session.ruleStart) || minutes(match.start) + interval > minutes(session.ruleEnd) || effective + interval > minutes(session.blockEnd) || effective < minutes(session.blockStart))) continue
      const startTime = `${String(Math.floor(effective / 60)).padStart(2, '0')}:${String(effective % 60).padStart(2, '0')}`
      const startsAt = zonedWallTimeToUtc(session.sessionDate, startTime, session.timeZone)
      const startsMs = startsAt.getTime()
      if (startsMs <= now.getTime() || startsMs > windowEnd) continue
      const missing = templateIdsForCourse.some(
        (templateId) => !signedToday.has(`${enrollment.childId}:${session.courseId}:${templateId}:${session.sessionDate}`),
      )
      if (!missing) continue
      for (const parentId of parentsByChild.get(enrollment.childId) ?? []) {
        if (pushOff.has(parentId)) continue
        const key = `${parentId}:${enrollment.childId}:${session.courseId}:${session.sessionDate}`
        if (seen.has(key)) continue
        seen.add(key)
        const timeLabel = new Intl.DateTimeFormat('en-US', {
          timeZone: session.timeZone,
          hour: 'numeric',
          minute: '2-digit',
        }).format(startsAt)
        reminders.push({
          userId: parentId,
          childId: enrollment.childId,
          childName: nameByChild.get(enrollment.childId) ?? 'your student',
          courseId: session.courseId,
          sessionDate: session.sessionDate,
          timeLabel,
          playerId: playerByUser.get(parentId) ?? null,
        })
      }
    }
  }
  return reminders
}

async function dispatchReminder(
  supabase: SupabaseClient,
  reminder: DueReminder,
  appId: string,
  restKey: string,
): Promise<'sent' | 'failed' | 'skipped'> {
  const { data: existing, error: readError } = await supabase
    .from('form_reminders_log')
    .select('id, status, error')
    .eq('user_id', reminder.userId)
    .eq('child_id', reminder.childId)
    .eq('class_id', reminder.courseId)
    .eq('session_date', reminder.sessionDate)
    .maybeSingle()
  if (readError) throw new Error(readError.message)

  const existingRow = asRecord(existing)
  const status = existingRow?.status
  const previousError = typeof existingRow?.error === 'string' ? existingRow.error : ''
  if (status === 'sent') return 'skipped'
  if (status === 'failed' && !reminder.playerId && previousError.startsWith('missing onesignal')) return 'skipped'

  if (!reminder.playerId) {
    const failed = {
      user_id: reminder.userId,
      child_id: reminder.childId,
      class_id: reminder.courseId,
      session_date: reminder.sessionDate,
      status: 'failed',
      onesignal_player_id: null,
      error: 'missing onesignal_player_id',
    }
    const write = existingRow?.id
      ? await supabase.from('form_reminders_log').update(failed).eq('id', existingRow.id)
      : await supabase.from('form_reminders_log').insert(failed)
    if (write.error) throw new Error(write.error.message)
    return 'failed'
  }

  const pending = {
    user_id: reminder.userId,
    child_id: reminder.childId,
    class_id: reminder.courseId,
    session_date: reminder.sessionDate,
    status: 'pending',
    onesignal_player_id: reminder.playerId,
    error: null,
  }
  const write = existingRow?.id
    ? await supabase.from('form_reminders_log').update(pending).eq('id', existingRow.id)
    : await supabase.from('form_reminders_log').insert(pending)
  if (write.error) throw new Error(write.error.message)

  const response = await fetch(ONESIGNAL_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Basic ${restKey}`,
    },
    body: JSON.stringify({
      app_id: appId,
      include_player_ids: [reminder.playerId],
      headings: { en: `Session reminder — ${reminder.childName}` },
      contents: {
        en: `Session starts at ${reminder.timeLabel}. Please complete today's BUDS health check!`,
      },
    }),
  })

  const payload = await response.json().catch(() => ({})) as { id?: string; errors?: unknown }
  const notificationId = typeof payload.id === 'string' ? payload.id : null
  const failed = !response.ok || !notificationId
  const outcome = await supabase
    .from('form_reminders_log')
    .update({
      status: failed ? 'failed' : 'sent',
      onesignal_notification_id: notificationId,
      error: failed ? JSON.stringify(payload.errors ?? payload).slice(0, 500) : null,
    })
    .eq('user_id', reminder.userId)
    .eq('child_id', reminder.childId)
    .eq('class_id', reminder.courseId)
    .eq('session_date', reminder.sessionDate)

  if (outcome.error) throw new Error(outcome.error.message)
  return failed ? 'failed' : 'sent'
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'POST required' }, 405)
  if (!authorized(req)) return json({ error: 'Unauthorized' }, 401)

  const appId = Deno.env.get('ONESIGNAL_APP_ID') ?? ''
  const restKey = Deno.env.get('ONESIGNAL_REST_KEY') ?? ''
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  if (!appId || !restKey || !supabaseUrl || !serviceKey) {
    return json({ error: 'Missing ONESIGNAL_APP_ID, ONESIGNAL_REST_KEY, or Supabase service credentials' }, 500)
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  try {
    const scheduleChangeNotifications = await processScheduleChangeNotifications(supabase, appId, restKey)
    const bookingNotifications = await processCourseBookingNotifications(supabase,appId,restKey)
    const reminders = await findDueReminders(supabase, new Date())
    const counts = { sent: 0, failed: 0, skipped: 0 }
    for (const reminder of reminders) {
      const result = await dispatchReminder(supabase, reminder, appId, restKey)
      counts[result] += 1
    }
    return json({ ok: true, ...counts, bookingNotifications, scheduleChangeNotifications })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Reminder run failed'
    return json({ error: message }, 500)
  }
})

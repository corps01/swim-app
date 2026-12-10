import { useEffect, useState } from 'react'
import { useInstructorCourses } from '../../hooks/useInstructorCourses'
import { fetchCourseSeasonRanges, type CourseSeasonRange } from '../../lib/api/courseSchedule'
import { formatAppError } from '../../lib/errors'
import { instructorEditCoursePath, INSTRUCTOR_COURSES_PATH } from '../../lib/appNavigation'
import { formatDateOnlyForDisplay } from '../../lib/dateOnly'
import { money, type BillingWorkspace } from '../../lib/billing'
import { ActionButton as Button } from '../../components/ui/ActionButton'
import { AlertMessage, SectionCard, StatusBadge } from '../../components/ui'
export function CoursePaymentWorkspace({ instructorId, rows, navigate }: { instructorId: string; rows?: BillingWorkspace[]; navigate: (path:string)=>void }) {
 const { courses,loading,error,refresh }=useInstructorCourses(instructorId)
 const [seasons,setSeasons]=useState<Map<string,CourseSeasonRange>|null>(null),[problem,setProblem]=useState(''),[attempt,setAttempt]=useState(0)
 useEffect(()=>{let active=true;void fetchCourseSeasonRanges(courses.map(c=>c.id)).then(data=>{if(active){setSeasons(data);setProblem('')}}).catch(e=>{if(active)setProblem(formatAppError(e))});return()=>{active=false}},[courses,attempt])
 return <SectionCard title="Active Courses" icon="menu_book" description="Course base pricing stays independent of student overrides. Courses without students or payment plans remain available here.">
 {loading?<p className="mt-3" role="status">Loading Courses…</p>:error?<><AlertMessage>{error}</AlertMessage><Button variant="secondary" onClick={()=>void refresh()}>Retry Courses</Button></>:!courses.length?<div className="mt-3"><p className="text-sm text-slate-600">Create a Course to set a base price and schedule.</p><Button variant="secondary" onClick={()=>navigate(INSTRUCTOR_COURSES_PATH)}>Open Courses</Button></div>:<div className="mt-4 grid gap-3 md:grid-cols-2">{courses.map(c=>{const season=seasons?.get(c.id);return <div key={c.id} className="rounded-xl border border-slate-200 p-4"><div className="flex flex-wrap justify-between gap-2"><h3 className="font-bold">{c.name}</h3><StatusBadge tone={c.price==null?'attention':'neutral'}>{c.price==null?'Needs pricing':'Base price saved'}</StatusBadge></div><dl className="mt-3 space-y-2 text-sm"><div>Base / Session: <strong>{money(c.price,c.currency)}</strong></div><div>Enrollment: {rows?rows.filter(r=>r.courseId===c.id&&r.enrollmentStatus!=='inactive').length:'—'} / {c.max_capacity??'—'}</div><div>Season: {season?`${formatDateOnlyForDisplay(season.seasonStart)} – ${season.seasonEnd?formatDateOnlyForDisplay(season.seasonEnd):'ongoing'}`:seasons?'Dates not set':'Loading dates…'}</div>{c.payment_terms_notes&&<div>{c.payment_terms_notes}</div>}</dl><Button className="mt-3" variant="secondary" onClick={()=>navigate(instructorEditCoursePath(c.id,{from:'payments'}))}>Edit Course pricing & schedule</Button></div>})}</div>}
 {problem&&<div className="mt-3"><AlertMessage>{problem}</AlertMessage><Button variant="secondary" onClick={()=>setAttempt(n=>n+1)}>Retry season dates</Button></div>}
 </SectionCard>
}

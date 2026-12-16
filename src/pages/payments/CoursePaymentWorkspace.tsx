import { useEffect, useState } from 'react'
import { useInstructorCourses } from '../../hooks/useInstructorCourses'
import { fetchCourseSeasonRanges, type CourseSeasonRange } from '../../lib/api/courseSchedule'
import { formatAppError } from '../../lib/errors'
import { instructorEditCoursePath, INSTRUCTOR_COURSES_PATH } from '../../lib/appNavigation'
import { formatDateOnlyForDisplay } from '../../lib/dateOnly'
import { money, type BillingWorkspace } from '../../lib/billing'
import { ActionButton as Button } from '../../components/ui/ActionButton'
import { AlertMessage, StatusBadge } from '../../components/ui'
export function CoursePaymentWorkspace({ instructorId, rows, navigate }: { instructorId: string; rows?: BillingWorkspace[]; navigate: (path:string)=>void }) {
 const { courses,loading,error,refresh }=useInstructorCourses(instructorId)
 const [seasons,setSeasons]=useState<Map<string,CourseSeasonRange>|null>(null),[problem,setProblem]=useState(''),[attempt,setAttempt]=useState(0)
 useEffect(()=>{let active=true;void fetchCourseSeasonRanges(courses.map(c=>c.id)).then(data=>{if(active){setSeasons(data);setProblem('')}}).catch(e=>{if(active)setProblem(formatAppError(e))});return()=>{active=false}},[courses,attempt])
 return <section className="min-w-0">
   <h2 className="text-lg font-extrabold">Active courses · Pricing &amp; payment schedules</h2>
   <p className="text-sm text-slate-600">Edit the default price and payment schedule for each course.</p>
   {loading ? <p className="mt-3" role="status">Loading courses…</p> :
    error ? <><AlertMessage>{error}</AlertMessage><Button variant="secondary" onClick={()=>void refresh()}>Retry courses</Button></> :
    !courses.length ? <div className="mt-3"><p className="text-sm text-slate-600">Create a course to set a base price and schedule.</p>
      <Button variant="secondary" onClick={()=>navigate(INSTRUCTOR_COURSES_PATH)}>Open courses</Button></div> :
    <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {courses.map(c=>{
        const season=seasons?.get(c.id)
        const enrolled=rows?.filter(r=>r.courseId===c.id && r.enrollmentStatus!=='inactive').length
        return <article key={c.id} className="flex min-w-0 flex-col gap-3 rounded-xl border border-slate-200/80 bg-[#EFF8FF] p-4 shadow-sm even:bg-[#FFFDF9]">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <StatusBadge tone={c.price==null?'attention':'positive'}>{c.price==null?'Needs pricing':'Base price saved'}</StatusBadge>
            <span>{enrolled??'—'} / {c.max_capacity??'—'} enrolled</span>
          </div>
          <h3 className="text-base font-bold">{c.name}</h3>
          <p><strong className="text-2xl font-extrabold tabular-nums">{money(c.price,c.currency)}</strong> <span className="text-sm text-slate-600">/ Session</span></p>
          <p className="text-sm">{season ?
            formatDateOnlyForDisplay(season.seasonStart)+' – '+(season.seasonEnd?formatDateOnlyForDisplay(season.seasonEnd):'ongoing') :
            problem?'Dates unavailable':seasons?'Dates not set':'Loading dates…'}</p>
          {c.payment_terms_notes && <p className="whitespace-pre-line text-sm text-slate-600">{c.payment_terms_notes}</p>}
          <Button className="mt-auto whitespace-normal" variant="secondary" onClick={()=>navigate(instructorEditCoursePath(c.id,{from:'payments'}))}>Edit pricing &amp; schedule</Button>
        </article>
      })}
    </div>}
   {problem && <div className="mt-3"><AlertMessage>{problem}</AlertMessage><Button variant="secondary" onClick={()=>setAttempt(n=>n+1)}>Retry season dates</Button></div>}
 </section>
}

import { SkeletonCards, SkeletonLine } from '../../components/ui/LoadingSkeleton'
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
   <h3 className="text-xl font-bold tracking-tight">Active courses</h3>
   <p className="text-sm text-slate-600">Edit the default price and payment schedule for each course.</p>
   {loading ? <SkeletonCards layout="course" count={2} label="Loading courses…" /> :
    error ? <><AlertMessage>{error}</AlertMessage><Button variant="secondary" onClick={()=>void refresh()}>Retry courses</Button></> :
    !courses.length ? <div className="mt-3"><p className="text-sm text-slate-600">Create a course to set a base price and schedule.</p>
      <Button variant="secondary" onClick={()=>navigate(INSTRUCTOR_COURSES_PATH)}>Open courses</Button></div> :
    <div className="mt-4 grid min-w-0 gap-2">
      {courses.map(c=>{
        const season=seasons?.get(c.id)
        const enrolled=rows?.filter(r=>r.courseId===c.id && r.enrollmentStatus!=='inactive').length
        return <article key={c.id} className="grid min-w-0 items-start gap-3 rounded-xl border-l-4 border-pool-cerulean bg-aqua-mist px-4 py-3 md:grid-cols-[minmax(0,1fr)_auto]">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h4 className="text-base font-bold">{c.name}</h4>
              <StatusBadge tone={c.price==null?'attention':'positive'}>{c.price==null?'Needs pricing':'Base price saved'}</StatusBadge>
            </div>
            <p className="mt-1 text-sm text-slate-600">{season ?
              formatDateOnlyForDisplay(season.seasonStart)+' – '+(season.seasonEnd?formatDateOnlyForDisplay(season.seasonEnd):'ongoing') :
              problem?'Dates unavailable':seasons?'Dates not set':<SkeletonLine label="Loading dates…" />} · {enrolled??'—'} / {c.max_capacity??'—'} enrolled</p>
            {c.payment_terms_notes && <p className="mt-1 whitespace-pre-line text-sm text-slate-600">{c.payment_terms_notes}</p>}
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 md:flex-col md:items-end">
            <p><strong className="text-lg font-bold tabular-nums">{money(c.price,c.currency)}</strong> <span className="text-sm text-slate-600">/ Session</span></p>
            <Button className="whitespace-normal" variant="secondary" onClick={()=>navigate(instructorEditCoursePath(c.id,{from:'payments'}))}>Edit pricing &amp; schedule</Button>
          </div>
        </article>
      })}
    </div>}
   {problem && <div className="mt-3"><AlertMessage>{problem}</AlertMessage><Button variant="secondary" onClick={()=>setAttempt(n=>n+1)}>Retry season dates</Button></div>}
 </section>
}

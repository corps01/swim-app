import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ChevronDown, Grid2X2, LocateFixed, Map, Search } from 'lucide-react'
import { ReferenceMap } from '../../../components/maps/ReferenceMap'
import { AlertMessage, Button, EmptyState, MaterialIcon, ProfileAvatar } from '../../../components/ui'
import { SkeletonCards } from '../../../components/ui/LoadingSkeleton'
import { DiscoverProfile } from './DiscoverProfile'
import { useAppPath } from '../../../hooks/useAppPath'
import {
  discoverCenter, discoverZoom, fetchDiscoverCatalog, queryDiscoverInstructors,
  type DiscoverBounds, type DiscoverCatalog, type DiscoverOffering, type DiscoverPoint,
} from '../../../lib/api/discover'
import { parentEnrollPath } from '../../../lib/appNavigation'

const PAGE_SIZE = 6
const formats = [
  { value: '', label: 'All formats' },
  { value: 'Private', label: 'Private 1:1' },
  { value: 'Semi-Private', label: 'Semi-Private' },
  { value: 'Group', label: 'Group' },
] as const
const selectClass = 'min-h-11 w-full rounded-lg border-0 bg-surface-container-lowest px-3 text-body-sm text-on-surface focus-visible:outline-2 focus-visible:outline-primary'
const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 })

function useDiscoverCatalog() {
  const [catalog, setCatalog] = useState<DiscoverCatalog | null>(null)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    void fetchDiscoverCatalog().then(data => {
      if (active) setCatalog(data)
    }).catch(() => {
      if (active) setError(true)
    })
    return () => { active = false }
  }, [attempt])
  return { catalog, error, retry: () => { setError(false); setAttempt(value => value + 1) } }
}

export function CourseDirectory({ onChooseCourse, familyPanel, selectedChildId }: { selectedChildId?:string|null; onChooseCourse: (code: string) => void; familyPanel: ReactNode }) {
  const { search, navigate, replace, goBack } = useAppPath()
  const params = new URLSearchParams(search)
  const directorySearch = params.get('search') ?? ''
  const view = params.get('view') === 'map' ? 'map' : undefined
  const offering = params.get('offering')
  const directoryPath = (query: string, options?: { instructorId?: string; offering?: string; view?: 'map' | 'grid' }) => parentEnrollPath({
    childId: params.get('childId') ?? selectedChildId ?? undefined,
    from: params.get('from') ?? undefined,
    directorySearch: query,
    directoryView: options?.view === 'grid' ? undefined : options?.view ?? view,
    instructorId: options?.instructorId,
    offering: options?.offering,
  })
  const instructorId = params.get('instructor')
  const [searchDraft, setSearchDraft] = useState({ query: directorySearch, text: directorySearch })
  const searchText = searchDraft.query === directorySearch ? searchDraft.text : directorySearch
  const setSearchText = (text: string) => setSearchDraft({ query: directorySearch, text })
  const [bounds, setBounds] = useState<DiscoverBounds | null>(null)
  const [center, setCenter] = useState<DiscoverPoint>(discoverCenter)
  const [origin, setOrigin] = useState<DiscoverPoint>(discoverCenter)
  const profileTrigger = useRef<HTMLButtonElement>(null)
  const [searchedBounds, setSearchedBounds] = useState<DiscoverBounds | null>(null)
  const [selectedLocationId, setSelectedLocationId] = useState<string | null>(null)
  const [limit, setLimit] = useState(PAGE_SIZE)
  const [locationStatus, setLocationStatus] = useState('')
  const [locating, setLocating] = useState(false)
  const { catalog, error, retry } = useDiscoverCatalog()

  const [format, setFormat] = useState<DiscoverOffering['format'] | ''>('')
  const [specialty, setSpecialty] = useState('')
  const [facilityId, setFacilityId] = useState('')
  const [schedule, setSchedule] = useState<'weekday' | 'weekend' | ''>('')
  const [showFilters, setShowFilters] = useState(false)
  const [inviteCode, setInviteCode] = useState('')
  const [codeMode, setCodeMode] = useState(false)
  const filters = { format, specialty, facilityId, schedule }
  const specialties = [...new Set(catalog?.instructors.flatMap(instructor => instructor.specialties))].sort()
  const result = catalog && queryDiscoverInstructors(catalog, {
    ...filters, search: directorySearch, bounds: searchedBounds, origin, selectedLocationId, limit: catalog.instructors.length,
  })
  const listings = result?.rows.flatMap(({ instructor, offerings, nearest, locations }) =>
    offerings.map(course => ({
      instructor, course, location: locations.find(item => course.locationIds.includes(item.id) && (!selectedLocationId || selectedLocationId===item.id)) ?? nearest,
    })),
  ) ?? []
  const mapPins = result?.pins.filter(pin=>pin.mapped).map(pin => {
    const instructors = result.matches
      .filter(row => row.locations.some(location => location.id === pin.id))
      .map(row => row.instructor)
    return {
      ...pin,
      label: pin.name,
      instructorName: instructors.map(instructor => instructor.name).join(', '),
      imageUrl: instructors.find(instructor => instructor.photoUrl)?.photoUrl,
    }
  })
  const activeLocationId = result?.pins.some(pin => pin.id === selectedLocationId) ? selectedLocationId : null
  const areaChanged = bounds && (!searchedBounds || (['north', 'south', 'east', 'west'] as const)
    .some(edge => bounds[edge] !== searchedBounds[edge]))

  function resetSelection() {
    setSelectedLocationId(null)
    setLimit(PAGE_SIZE)
  }

  function updateSearch(search: string) {
    resetSelection()
    setSearchedBounds(null)
    replace(directoryPath(search))
  }

  function searchDirectory(event: FormEvent) {
    event.preventDefault()
    const nextSearch = searchText.trim()
    updateSearch(nextSearch)
    if (!catalog) return
    const match = queryDiscoverInstructors(catalog, { ...filters, search: nextSearch, origin, limit: 1 }).rows[0]
    if (match) {
      setCenter(match.nearest)
      setSearchedBounds(null)
    }
  }

  function locate() {
    if (!navigator.geolocation) {
      setLocationStatus('Device location is unavailable. Search by city or pool instead.')
      return
    }
    setLocating(true)
    setLocationStatus('')
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      const point = { lat: coords.latitude, lng: coords.longitude }
      setOrigin(point)
      setCenter(point)
      setSearchedBounds(null)
      setSelectedLocationId(null)
      setLimit(PAGE_SIZE)
      setLocating(false)
    }, error => {
      setLocating(false)
      setLocationStatus(error.code === error.PERMISSION_DENIED
        ? 'Location permission is off. Search by city or pool instead.'
        : 'Couldn’t get your location. Search by city or pool instead.')
    }, { timeout: 10000 })
  }

  const handleViewport = useCallback((nextBounds: DiscoverBounds) => {
    setBounds(nextBounds)
  }, [])

  useEffect(() => {
    if (!instructorId) profileTrigger.current?.focus()
  }, [instructorId])

  function resetFilters() {
    setFormat('')
    setSpecialty('')
    setFacilityId('')
    setSchedule('')
    resetSelection()
  }

  return (
    <section aria-label="Course discovery" className="min-w-0 text-[#0B2545]">
      <div hidden={Boolean(instructorId)}>
        <div className="grid gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
          <div className="flex flex-wrap items-center gap-2">
            <form className="flex min-w-0 flex-1 basis-64 gap-2" onSubmit={searchDirectory} role="search">
              <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-[#E2E8F0] px-3 focus-within:ring-2 focus-within:ring-[#0284C7]">
                <Search size={18} className="shrink-0 text-on-surface-variant" aria-hidden="true" />
                <input className="min-h-11 w-full min-w-0 border-0 bg-transparent text-body-md outline-none"
                  aria-label="Search classes, pools, or instructors" type="search" value={searchText}
                  onChange={event => setSearchText(event.target.value)} placeholder="Search classes, pools, or instructors..." />
              </label>
              <Button type="submit" size="sm" className="bg-primary! text-on-primary!">Search</Button>
            </form>
            <Button variant="secondary" size="sm" className="border border-[#E2E8F0]! bg-white! text-[#475569]!"
              leadingIcon={<LocateFixed size={16} aria-hidden="true" />} disabled={locating} onClick={locate}>
              {locating ? 'Finding location…' : 'Use my location'}
            </Button>
            <div role="group" aria-label="Discovery view" className="flex rounded-xl border border-[#E2E8F0] p-1">
              <Button variant="ghost" size="sm" aria-pressed={!view}
                className={!view ? 'bg-[#0B2545]! text-white!' : 'text-[#475569]!'}
                leadingIcon={<Grid2X2 size={16} aria-hidden="true" />}
                onClick={() => navigate(directoryPath(directorySearch, { view: 'grid' }))}>Browse grid</Button>
              <Button variant="ghost" size="sm" aria-pressed={view === 'map'}
                className={view ? 'bg-[#0B2545]! text-white!' : 'text-[#475569]!'}
                leadingIcon={<Map size={16} aria-hidden="true" />}
                onClick={() => navigate(directoryPath(directorySearch, { view: 'map' }))}>Map</Button>
            </div>
          </div>
          <button type="button" aria-expanded={codeMode} onClick={() => setCodeMode(value => !value)} className="min-h-11 rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm font-semibold text-[#0B2545]">Have a course code?</button>
          {codeMode && <div className="flex flex-wrap gap-2 rounded-xl bg-[#EFF8FF] p-3"><input type="text" name="course_invite_code" autoComplete="off" data-lpignore="true" data-1p-ignore="true" maxLength={6} value={inviteCode} onChange={event => setInviteCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} placeholder="e.g. SWIM26" className="min-h-11 min-w-48 flex-1 rounded-lg border border-[#CBD5E1] bg-white px-3 font-mono text-sm tracking-wider text-[#0B2545]" /><button type="button" disabled={inviteCode.length !== 6} onClick={() => onChooseCourse(inviteCode)} className="min-h-11 rounded-lg bg-[#0B2545] px-4 text-sm font-semibold text-white disabled:opacity-50">Join course</button></div>}
          {locationStatus && <p role="status" className="text-body-sm">{locationStatus}</p>}
          {catalog && (
            <div role="group" aria-label="Quick filters" className="flex flex-wrap gap-1.5">
              <Button variant="ghost" size="sm" aria-pressed={!specialty && !format && !facilityId && !schedule}
                className={!specialty && !format && !facilityId && !schedule ? 'rounded-full bg-[#0B2545]! text-white!' : 'rounded-full border border-[#CBD5E1] bg-white! text-[#334155]!'}
                onClick={resetFilters}>All Classes</Button>
              {specialties.map(item => (
                <Button key={item} variant="ghost" size="sm" aria-pressed={specialty === item}
                  className={specialty === item ? 'rounded-full bg-[#0B2545]! text-white!' : 'rounded-full border border-[#CBD5E1] bg-white! text-[#334155]!'}
                  onClick={() => { setSpecialty(specialty === item ? '' : item); resetSelection() }}>{item}</Button>
              ))}
              <Button variant="ghost" size="sm" aria-pressed={format === 'Private'}
                className={format === 'Private' ? 'rounded-full bg-[#0B2545]! text-white!' : 'rounded-full border border-[#CBD5E1] bg-white! text-[#334155]!'}
                onClick={() => { setFormat(format === 'Private' ? '' : 'Private'); resetSelection() }}>Private 1:1</Button>
              <Button variant="ghost" size="sm" aria-pressed={schedule === 'weekend'}
                className={schedule === 'weekend' ? 'rounded-full bg-[#0B2545]! text-white!' : 'rounded-full border border-[#CBD5E1] bg-white! text-[#334155]!'}
                onClick={() => { setSchedule(schedule === 'weekend' ? '' : 'weekend'); resetSelection() }}>Weekend Slots</Button>
            </div>
          )}
        </div>
        <div className="mt-6 grid min-w-0 items-start gap-5 lg:grid-cols-[18rem_minmax(0,1fr)]">
          <aside className="grid min-w-0 gap-4" aria-label="Course filters and family courses">
            {catalog && (
              <section className="rounded-2xl bg-surface-container-low p-4" aria-label="Filters">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="hidden text-title-lg font-semibold lg:block">Filters</h2>
                  <Button variant="ghost" size="sm" className="lg:hidden" aria-expanded={showFilters} aria-controls="course-directory-filters"
                    trailingIcon={<ChevronDown size={16} aria-hidden="true" />}
                    onClick={() => setShowFilters(!showFilters)}>Filters</Button>
                  <Button variant="ghost" size="sm" onClick={resetFilters}>Reset</Button>
                </div>
                <div id="course-directory-filters" className={showFilters ? 'grid gap-3' : 'hidden gap-3 lg:grid'}>
                  <fieldset className="grid gap-1">
                    <legend className="mb-1 text-label-md">Course format</legend>
                    {formats.map(option => (
                      <label key={option.value} className="flex min-h-11 items-center gap-2 text-body-sm">
                        <input type="radio" name="directory-format" className="size-4 accent-primary focus-visible:outline-2 focus-visible:outline-primary"
                          checked={format === option.value} onChange={() => { setFormat(option.value); resetSelection() }} />
                        {option.label}
                      </label>
                    ))}
                  </fieldset>
                  <label className="grid gap-1 text-label-md">
                    Teaching location
                    <select className={selectClass} value={facilityId} onChange={event => {
                      const id = event.target.value
                      setFacilityId(id)
                      resetSelection()
                      const location = catalog.locations.find(item => item.id === id)
                      if (location) {
                        setCenter({ lat: location.lat, lng: location.lng })
                        setSearchedBounds(null)
                      }
                    }}>
                      <option value="">All locations</option>
                      {catalog.locations.map(location => <option key={location.id} value={location.id}>{location.name}</option>)}
                    </select>
                  </label>
                  <label className="grid gap-1 text-label-md">
                    Preferred schedule
                    <select className={selectClass} value={schedule} onChange={event => {
                      const value = event.target.value
                      setSchedule(value === 'weekday' || value === 'weekend' ? value : '')
                      resetSelection()
                    }}>
                      <option value="">Any time</option>
                      <option value="weekday">Weekdays</option>
                      <option value="weekend">Weekends</option>
                    </select>
                  </label>
                </div>
              </section>
            )}
            {familyPanel}
          </aside>
          <section className="grid min-w-0 gap-4" aria-labelledby="course-directory-results">
            <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <div>
              <h2 id="course-directory-results" className="text-headline-sm font-semibold">Today&apos;s picks</h2>
                <p className="text-body-sm text-[#64748B]">Find a course that fits your schedule.</p>
              </div>
              {result && <p aria-live="polite" className="rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-[#0369A1]">{listings.length} classes</p>}
            </header>
            {activeLocationId && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-container-low px-3">
                <p className="text-body-sm">{catalog?.locations.find(item => item.id === activeLocationId)?.name}</p>
                <Button variant="ghost" size="sm" onClick={() => setSelectedLocationId(null)}>Clear map selection</Button>
              </div>
            )}
            {error ? <><AlertMessage>Couldn’t load courses.</AlertMessage><Button variant="ghost" onClick={retry}>Retry</Button></>
              : !result ? <SkeletonCards count={3} label="Loading courses" />
              : view === 'map' ? (
                <div className="discover-map grid gap-2">
                  <ReferenceMap mode="search" approximate value={center} defaultZoom={discoverZoom} onViewportChange={handleViewport}
                    pins={mapPins} selectedPinId={activeLocationId} contextLabel={`${listings.length} courses`}
                    onSelectPin={id => { setSelectedLocationId(id); setLimit(PAGE_SIZE) }} headerLabel="Approximate map" />
                  <div className="flex flex-wrap gap-2">
                    {areaChanged && <Button variant="ghost" onClick={() => { setSearchedBounds(bounds); resetSelection() }}>Search this area</Button>}
                    {activeLocationId && <Button variant="ghost" onClick={() => navigate(directoryPath(directorySearch, { view: 'grid' }))}>Show courses here</Button>}
                  </div>
                </div>
              ) : listings.length === 0 ? (
                <>
                  <EmptyState title="No courses found" description="Try a different search or change your filters." />
                  <Button variant="ghost" onClick={() => { resetFilters(); setSearchText(''); updateSearch('') }}>Reset search and filters</Button>
                </>
              ) : (
                <>
                  <ul className="grid grid-cols-1 gap-3 min-[560px]:grid-cols-2 xl:grid-cols-3">
                    {listings.slice(0, limit).map(({ instructor, course, location }) => (
                      <li key={course.id} className="min-w-0">
                        <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs transition-all hover:border-[#0284C7]/40 hover:shadow-md">
                          <div className="relative aspect-[16/9] overflow-hidden bg-gradient-to-br from-[#0B2545] via-[#0369A1] to-[#38BDF8]">
                            <svg viewBox="0 0 400 120" className="absolute inset-x-0 bottom-0 h-1/2 w-full opacity-25" aria-hidden="true"><path d="M0 70c65-35 125 35 200 0s135-35 200 0v50H0Z" fill="white" /><path d="M0 92c65-35 125 35 200 0s135-35 200 0v28H0Z" fill="white" opacity=".65" /></svg>
                            <span className="absolute left-3 top-3 rounded-full bg-[#0B2545]/85 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur">{course.openTimes.length || 0} open slots</span>
                            <button type="button" aria-label={`Save ${course.name}`} className="absolute right-3 top-3 rounded-full bg-white/95 p-2 text-[#0B2545] shadow-xs"><MaterialIcon name="bookmark_border" size={18} /></button>
                          </div>
                          <div className="flex flex-1 flex-col gap-2 p-4">
                          <p className="text-sm font-semibold text-[#334155]">{currency.format(course.price)} / booking · {course.format}</p>
                          <h3 className="mt-0.5 break-words text-base font-bold">{course.name}</h3>
                          <div className="flex min-w-0 items-center gap-2">
                            <ProfileAvatar name={instructor.name} avatarUrl={instructor.photoUrl} size="sm" />
                            <p className="min-w-0 break-words text-body-sm">{instructor.name}</p>
                          </div>
                          <p className="text-xs text-[#64748B]">{location.name} · {location.mapped && location.miles.toFixed(1)+' mi · '}{course.openTimes[0]?.split(' · ')[0] ?? 'Flexible schedule'}</p>
                          {course.openTimes.length > 0 && <p className="text-body-sm text-on-surface-variant">{course.openTimes.length} {course.openTimes.length === 1 ? 'time' : 'times'}</p>}
                          <Button variant="secondary" size="sm" className="mt-auto min-h-[42px] w-full rounded-xl border-0! bg-[#0B2545]! font-semibold text-white! hover:bg-[#133663]!"
                            aria-label={`View ${course.name} with ${instructor.name}`}
                            onClick={event => {
                              profileTrigger.current = event.currentTarget
                              navigate(directoryPath(directorySearch, { instructorId: instructor.id, offering: course.id }))
                            }}>
                            View slots & book
                          </Button>
                          </div>
                        </article>
                      </li>
                    ))}
                  </ul>
                  {listings.length > limit && <Button variant="ghost" onClick={() => setLimit(value => value + PAGE_SIZE)}>Load more courses</Button>}
                </>
              )}
          </section>
        </div>
      </div>
      {instructorId && (
        <div className="mt-4">
          <Button variant="ghost" onClick={() => goBack(directoryPath(directorySearch))}>
            Back to courses
          </Button>
          <DiscoverProfile catalog={catalog} instructorId={instructorId} offering={offering} error={error} retry={retry} />
        </div>
      )}
    </section>
  )
}

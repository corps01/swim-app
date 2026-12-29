import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react'
import { RoleFlowLayout } from '../../components/layout/RoleFlowLayout'
import { AlertMessage, Badge, Button, Field, MaterialIcon, Popup } from '../../components/ui'
import { SkeletonRows } from '../../components/ui/LoadingSkeleton'
import { controlClass } from '../../components/ui/styles'
import { useAuth } from '../../hooks/useAuth'
import { useAppPath } from '../../hooks/useAppPath'
import { fetchInstructorCourses } from '../../lib/api/courses'
import {
  createCustomQuestion,
  fetchFormTemplate,
  fetchQuestionBank,
  saveFormTemplate,
  uploadFormLogo,
} from '../../lib/api/forms'
import { formatAppError } from '../../lib/errors'
import { DiscardChangesPrompt } from '../../components/instructor/DiscardChangesPrompt'
import { useUnsavedWarning } from '../../components/instructor/useUnsavedWarning'
import { cn } from '../../lib/cn'
import {
  categoryLabel,
  compareBankQuestions,
  compareCategories,
  DEFAULT_QUESTION_CATEGORIES,
  inputTypeLabel,
} from '../../lib/formQuestions'
import type { SwimCourse } from '../../types/course'
import type { FormCourseLink, FormInputType, QuestionBankItem } from '../../types/questionnaire'

interface InstructorFormBuilderPageProps {
  templateId: string | null
  onBack: () => void
  onSaved: () => void
}

type BuilderQuestion = {
  questionId: string
  isRequired: boolean
  displayLabel: string
  placeholder: string
  textareaRows: number
}

const INPUT_TYPE_OPTIONS: FormInputType[] = ['text', 'textarea', 'yes_no', 'select']
const PALETTE_TYPES: Array<{ type: FormInputType; label: string; icon: string }> = [
  { type: 'text', label: 'Short text', icon: 'short_text' },
  { type: 'textarea', label: 'Large text', icon: 'notes' },
  { type: 'yes_no', label: 'Yes / no', icon: 'check_box' },
  { type: 'select', label: 'Dropdown', icon: 'arrow_drop_down_circle' },
]

export function InstructorFormBuilderPage({ templateId, onBack, onSaved }: InstructorFormBuilderPageProps) {
  const { user } = useAuth()
  const { search } = useAppPath()
  const initialCourseId = new URLSearchParams(search).get('courseId')?.trim() ?? ''
  const editing = Boolean(templateId)
  const logoInputRef = useRef<HTMLInputElement>(null)

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [isActive, setIsActive] = useState(true)
  const [logoPath, setLogoPath] = useState<string | null>(null)
  const [logoUrl, setLogoUrl] = useState<string | null>(null)
  const [questions, setQuestions] = useState<QuestionBankItem[]>([])
  const [selected, setSelected] = useState<BuilderQuestion[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [courses, setCourses] = useState<SwimCourse[]>([])
  const [courseLinks, setCourseLinks] = useState<FormCourseLink[]>([])
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [customCategory, setCustomCategory] = useState(DEFAULT_QUESTION_CATEGORIES[0] ?? 'General')
  const [customText, setCustomText] = useState('')
  const [customType, setCustomType] = useState<FormInputType>('text')
  const [customOptions, setCustomOptions] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [baseline, setBaseline] = useState<string | null>(null)
  const [pendingNavigation, setPendingNavigation] = useState<(() => void) | null>(null)
  const snapshot = JSON.stringify([title, description, isActive, logoPath, selected, courseLinks])
  const dirty = !loading && baseline !== null && snapshot !== baseline
  useUnsavedWarning(dirty)
  function confirmNavigation(proceed: () => void) {
    if (dirty) setPendingNavigation(() => proceed)
    else proceed()
  }
  const [dragPaletteId, setDragPaletteId] = useState<string | null>(null)
  const [dragQuestionId, setDragQuestionId] = useState<string | null>(null)
  const [dropIndex, setDropIndex] = useState<number | null>(null)

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setLoadError(null)
      try {
        const [bank, courseRows, template] = await Promise.all([
          fetchQuestionBank(),
          user?.id ? fetchInstructorCourses(user.id) : Promise.resolve([]),
          templateId ? fetchFormTemplate(templateId) : Promise.resolve(null),
        ])
        if (cancelled) return
        if (templateId && !template) {
          setLoadError('This form could not be found.')
          return
        }
        setQuestions(bank)
        setCourses(courseRows)
        if (template) {
          setTitle(template.title)
          setDescription(template.description ?? '')
          setIsActive(template.isActive)
          setLogoPath(template.logoPath ?? null)
          setLogoUrl(template.logoUrl ?? null)
          const loadedQuestions = template.questions.map((row) => {
            const bankQuestion = bank.find((item) => item.id === row.questionId)
            return {
              questionId: row.questionId,
              isRequired: row.isRequired,
              displayLabel: row.displayLabel ?? bankQuestion?.questionText ?? '',
              placeholder: row.placeholder ?? '',
              textareaRows: row.textareaRows ?? 4,
            }
          })
          setSelected(loadedQuestions)
          setCourseLinks(template.courseLinks)
          setBaseline(JSON.stringify([template.title, template.description ?? '', template.isActive, template.logoPath ?? null, loadedQuestions, template.courseLinks]))
        } else {
          const links = initialCourseId && courseRows.some((course) => course.id === initialCourseId)
            ? [{ courseId: initialCourseId, isMandatoryForEnrollment: false }] : []
          setCourseLinks(links)
          setBaseline(JSON.stringify(['', '', true, null, [], links]))
        }
      } catch (err) {
        if (!cancelled) setLoadError(formatAppError(err))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => { cancelled = true }
  }, [initialCourseId, templateId, user?.id, loadAttempt])

  const questionById = useMemo(() => new Map(questions.map((question) => [question.id, question])), [questions])
  const selectedQuestion = selected.find((question) => question.questionId === selectedId) ?? null
  const categories = useMemo(() => {
    const result = new Set(DEFAULT_QUESTION_CATEGORIES)
    for (const question of questions) result.add(question.category)
    return [...result].sort(compareCategories)
  }, [questions])
  const visibleQuestions = useMemo(() => questions
    .filter((question) => categoryFilter === 'all' || question.category === categoryFilter)
    .sort(compareBankQuestions), [categoryFilter, questions])
  const selectedIds = useMemo(() => new Set(selected.map((question) => question.questionId)), [selected])

  function addQuestion(questionId: string, atIndex = selected.length, bankQuestion = questionById.get(questionId)) {
    if (!bankQuestion || selectedIds.has(questionId)) return
    setSelected((current) => {
      if (current.some((question) => question.questionId === questionId)) return current
      const next = current.slice()
      next.splice(atIndex, 0, {
        questionId,
        isRequired: bankQuestion.requiredByDefault,
        displayLabel: bankQuestion.questionText,
        placeholder: '',
        textareaRows: 4,
      })
      return next
    })
    setSelectedId(questionId)
  }

  function updateSelected(questionId: string, patch: Partial<BuilderQuestion>) {
    setSelected((current) => current.map((row) => row.questionId === questionId ? { ...row, ...patch } : row))
  }

  function removeQuestion(questionId: string) {
    setSelected((current) => current.filter((row) => row.questionId !== questionId))
    setSelectedId((current) => current === questionId ? null : current)
  }

  function moveQuestion(sourceId: string, targetIndex: number) {
    setSelected((current) => {
      const sourceIndex = current.findIndex((row) => row.questionId === sourceId)
      if (sourceIndex < 0) return current
      const next = current.slice()
      const [moved] = next.splice(sourceIndex, 1)
      if (!moved) return current
      const adjustedIndex = sourceIndex < targetIndex ? targetIndex - 1 : targetIndex
      const boundedIndex = Math.max(0, Math.min(adjustedIndex, next.length))
      next.splice(boundedIndex, 0, moved)
      return next
    })
  }

  function handleCanvasDrop(event: DragEvent<HTMLElement>, index: number) {
    event.preventDefault()
    if (dragPaletteId) addQuestion(dragPaletteId, index)
    else if (dragQuestionId) moveQuestion(dragQuestionId, index)
    setDragPaletteId(null)
    setDragQuestionId(null)
    setDropIndex(null)
  }

  async function handleLogoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !user?.id) return
    setError(null)
    setUploadingLogo(true)
    try {
      const uploaded = await uploadFormLogo(user.id, file)
      setLogoPath(uploaded.path)
      setLogoUrl(uploaded.url)
    } catch (err) {
      setError(formatAppError(err))
    } finally {
      setUploadingLogo(false)
    }
  }

  async function handleAddCustomQuestion() {
    if (!user?.id) return false
    setError(null)
    const options = customOptions.split('\n').map((option) => option.trim()).filter(Boolean)
    if (!customText.trim()) { setError('Enter a question label first.'); return false }
    if (customType === 'select' && options.length === 0) { setError('Add at least one dropdown option.'); return false }
    try {
      const created = await createCustomQuestion({
        instructorId: user.id,
        category: customCategory,
        questionText: customText,
        inputType: customType,
        options,
      })
      setQuestions((current) => [...current, created])
      setCustomText('')
      setCustomOptions('')
      setCategoryFilter(created.category)
      addQuestion(created.id, selected.length, created)
      return true
    } catch (err) {
      setError(formatAppError(err))
      return false
    }
  }

  function toggleCourse(courseId: string) {
    setCourseLinks((current) => current.some((link) => link.courseId === courseId)
      ? current.filter((link) => link.courseId !== courseId)
      : [...current, { courseId, isMandatoryForEnrollment: false }])
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault()
    setError(null)
    if (!title.trim()) return setError('Enter a form title before saving.')
    if (selected.length === 0) return setError('Add at least one question before saving.')
    if (selected.some((question) => !question.displayLabel.trim())) return setError('Every field needs a label.')
    setSaving(true)
    try {
      await saveFormTemplate({
        templateId,
        title,
        description,
        isActive,
        logoPath,
        questions: selected,
        courseLinks,
      })
      onSaved()
    } catch (err) {
      setError(formatAppError(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <RoleFlowLayout title={editing ? 'Edit form' : 'Form builder'} onBack={() => confirmNavigation(onBack)} confirmNavigation={confirmNavigation} wide wideContent>
      {loading ? <SkeletonRows label="Loading form builder" count={5} /> : loadError ? (
        <div className="flex flex-col items-start gap-3"><AlertMessage>{loadError}</AlertMessage><Button type="button" variant="secondary" onClick={() => setLoadAttempt((n) => n + 1)}>Retry</Button></div>
      ) : (
        <form onSubmit={(event) => void handleSave(event)} className="flex flex-col gap-4 pb-6">
          {pendingNavigation ? <DiscardChangesPrompt description="Your changes to this form have not been saved." onKeep={() => setPendingNavigation(null)} onDiscard={pendingNavigation} /> : null}
          {error ? <AlertMessage>{error}</AlertMessage> : null}
          <header className="z-30 flex flex-col gap-2 sm:sticky sm:top-[calc(4rem+env(safe-area-inset-top))] sm:flex-row sm:items-center rounded-2xl border border-slate-100 bg-white p-3 shadow-sm sm:justify-between">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <div className="min-w-0 flex-1">
                <label htmlFor="form-title" className="sr-only">Form title</label>
                <input id="form-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Untitled form" className="w-full rounded-lg border border-transparent bg-transparent px-2 py-1 text-lg font-bold text-slate-900 hover:border-slate-200 focus:border-sky-700 focus:outline-none" />
                <div className="px-2 text-xs text-slate-500">{selected.length} field{selected.length === 1 ? '' : 's'} · {courseLinks.length} course{courseLinks.length === 1 ? '' : 's'}</div>
              </div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-700">
                <input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} className="size-4 accent-sky-700" />
                Active
              </label>
              <Button type="submit" disabled={saving || uploadingLogo} className="min-h-11 rounded-lg bg-primary px-4 text-white hover:bg-primary-hover">{saving ? 'Saving…' : 'Save form'}</Button>
            </div>
          </header>

          <div className="grid min-h-0 grid-cols-1 gap-4 xl:h-[calc(100svh-190px)] xl:grid-cols-[minmax(200px,250px)_minmax(0,1fr)_minmax(230px,300px)]">
            <aside aria-label="Field palette" className="rounded-2xl border border-slate-100 bg-white p-3 shadow-sm xl:h-full xl:min-h-0 xl:overflow-y-auto">
              <h2 className="font-bold text-slate-900">Add fields</h2>
              <p className="mt-1 text-sm text-slate-600">Click to add or drag onto the form.</p>
              <div className="mt-3 grid grid-cols-2 gap-2 xl:grid-cols-1">
                {PALETTE_TYPES.map((item) => {
                  const compatible = visibleQuestions.filter((question) => question.inputType === item.type && !selectedIds.has(question.id))
                  return (
                    <div key={item.type} className="rounded-xl border border-slate-100 bg-slate-50 p-2">
                      <div className="flex items-center gap-2 text-sm font-semibold text-slate-800"><MaterialIcon name={item.icon} size={18} className="text-sky-800" />{item.label}</div>
                      {compatible.slice(0, 2).map((question) => (
                        <button key={question.id} type="button" draggable onDragStart={(event) => { setDragPaletteId(question.id); event.dataTransfer.setData('text/plain', question.id) }} onClick={() => addQuestion(question.id)} className="mt-2 flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2 text-left text-xs text-slate-700 hover:border-sky-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-700">
                          <span className="min-w-0 flex-1 whitespace-normal break-words leading-4">{question.questionText.replace(/\//g, '/\u200b')}</span><MaterialIcon name="add" size={16} />
                        </button>
                      ))}
                      {compatible.length === 0 ? <p className="px-1 pt-2 text-xs text-slate-500">No unused {item.label.toLowerCase()} fields</p> : null}
                    </div>
                  )
                })}
              </div>
              <div className="mt-4 border-t border-slate-100 pt-4">
                <Field id="palette-category" label="Question category">
                  <select id="palette-category" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className={controlClass}>
                    <option value="all">All categories</option>
                    {categories.map((category) => <option key={category} value={category}>{categoryLabel(category)}</option>)}
                  </select>
                </Field>
                <Popup title="Create a field" trigger={(open) => <Button type="button" variant="secondary" className="mt-3 w-full" leadingIcon={<MaterialIcon name="add_circle" size={18} />} onClick={() => { setError(null); open() }}>Create a field</Button>}>
                  {(close) => <div className="flex flex-col gap-4">
                    {error ? <AlertMessage>{error}</AlertMessage> : null}
                    <Field id="new-field-label" label="Label"><input id="new-field-label" value={customText} onChange={(event) => setCustomText(event.target.value)} className={controlClass} maxLength={200} /></Field>
                    <Field id="new-field-type" label="Answer type"><select id="new-field-type" value={customType} onChange={(event) => setCustomType(event.target.value as FormInputType)} className={controlClass}>{INPUT_TYPE_OPTIONS.map((type) => <option key={type} value={type}>{inputTypeLabel(type)}</option>)}</select></Field>
                    <Field id="new-field-category" label="Category"><select id="new-field-category" value={customCategory} onChange={(event) => setCustomCategory(event.target.value)} className={controlClass}>{categories.map((category) => <option key={category} value={category}>{categoryLabel(category)}</option>)}</select></Field>
                    {customType === 'select' ? <Field id="new-field-options" label="Dropdown options" hint="One option per line"><textarea id="new-field-options" rows={3} value={customOptions} onChange={(event) => setCustomOptions(event.target.value)} className={cn(controlClass, 'h-auto py-2')} /></Field> : null}
                    <Button type="button" onClick={() => void handleAddCustomQuestion().then((added) => { if (added) close() })} className="min-h-11 rounded-lg">Create and add</Button>
                  </div>}
                </Popup>
              </div>
              <Popup title="Question bank" description="Tap a question to add it to the form." trigger={(open) => <Button type="button" variant="secondary" className="mt-2 w-full" leadingIcon={<MaterialIcon name="library_books" size={18} />} onClick={open}>Browse question bank</Button>}>
                <ul className="divide-y divide-slate-100">
                  {visibleQuestions.map((question) => <li key={question.id}><button type="button" disabled={selectedIds.has(question.id)} onClick={() => addQuestion(question.id)} className="flex min-h-11 w-full items-center justify-between gap-2 py-2 text-left text-sm text-slate-900 hover:bg-slate-50 disabled:opacity-50"><span className="min-w-0 break-words">{question.questionText}</span><MaterialIcon name={selectedIds.has(question.id) ? 'check' : 'add'} size={16} /></button></li>)}
                </ul>
              </Popup>
            </aside>

            <section aria-label="Live form preview" className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-100 bg-slate-50 p-3 sm:p-4">
              <div className="mb-2 flex shrink-0 items-center justify-between gap-3 px-1">
                <div><h2 className="font-bold text-slate-900">Live preview</h2><p className="text-xs text-slate-500">Select a field to edit it. Drag fields to reorder.</p></div>
                <Badge tone="neutral">Parent view</Badge>
              </div>
              <ol onDragOver={(event) => event.preventDefault()} onDrop={(event) => handleCanvasDrop(event, selected.length)} className="mx-auto min-h-0 w-full max-w-[680px] flex-1 overflow-y-auto rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-7">
                <li className="mb-5 border-b border-slate-100 pb-5">
                  <button type="button" onClick={() => setSelectedId(null)} className="group flex min-h-12 w-full items-center justify-between gap-3 rounded-lg text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-700">
                    {logoUrl ? <img src={logoUrl} alt={`${title || 'Form'} logo`} className="max-h-20 max-w-48 object-contain object-left" /> : <span className="flex min-h-14 items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 text-sm text-slate-500"><MaterialIcon name="add_photo_alternate" size={20} />Add a form logo</span>}
                    <MaterialIcon name="tune" size={18} className="text-slate-400 group-hover:text-sky-800" />
                  </button>
                  <h1 className="mt-4 text-xl font-bold text-slate-900">{title || 'Untitled form'}</h1>
                  {description ? <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{description}</p> : null}
                </li>
                {selected.length === 0 ? <li onDragOver={(event) => { event.preventDefault(); setDropIndex(0) }} onDrop={(event) => handleCanvasDrop(event, 0)} className={cn('rounded-xl border border-dashed p-8 text-center text-sm text-slate-500', dropIndex === 0 ? 'border-sky-700 bg-sky-50' : 'border-slate-300')}>Drop a field here, or choose one from the palette.</li> : null}
                {selected.map((row, index) => {
                  const bank = questionById.get(row.questionId)
                  const type = bank?.inputType ?? 'text'
                  const isFocused = selectedId === row.questionId
                  return <li key={row.questionId} onDragOver={(event) => { event.preventDefault(); setDropIndex(index) }} onDrop={(event) => handleCanvasDrop(event, index)} className={cn('-mx-2 mb-2 rounded-xl border p-2 transition-colors sm:mx-0 sm:p-3', dropIndex === index ? 'border-sky-700 bg-sky-50' : isFocused ? 'border-sky-700 ring-2 ring-sky-50' : 'border-transparent hover:border-slate-200')}>
                    <button type="button" draggable onDragStart={(event) => { setDragQuestionId(row.questionId); event.dataTransfer.setData('text/plain', row.questionId) }} onClick={() => setSelectedId(row.questionId)} className="mb-2 flex min-h-11 w-full items-center justify-between text-left text-xs text-slate-500"><span className="inline-flex items-center gap-1"><MaterialIcon name="drag_indicator" size={16} />Field {index + 1} · {inputTypeLabel(type)}</span><span>{row.isRequired ? 'Required' : 'Optional'}</span></button>
                    <PreviewQuestion type={type} label={row.displayLabel} placeholder={row.placeholder} rows={row.textareaRows} required={row.isRequired} options={bank?.options ?? []} />
                  </li>
                })}
                {selected.length > 0 ? <li onDragOver={(event) => { event.preventDefault(); setDropIndex(selected.length) }} onDrop={(event) => handleCanvasDrop(event, selected.length)} className={cn('h-8 rounded-lg border border-dashed', dropIndex === selected.length ? 'border-sky-700 bg-sky-50' : 'border-transparent')} aria-label="Drop at end of form" /> : null}
                <li className="mt-4 border-t border-slate-100 pt-4"><label className="flex items-start gap-2 text-sm text-slate-600"><input type="checkbox" disabled className="mt-1 size-4 accent-sky-700" />I have reviewed these answers and agree to sign.</label><div className="mt-3 h-20 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-400">Parent signature appears here</div></li>
              </ol>
            </section>

            <aside aria-label="Form and field settings" className="rounded-2xl border border-slate-100 bg-white p-3 shadow-sm xl:h-full xl:min-h-0 xl:overflow-y-auto">
              {selectedQuestion ? <>
                <div className="flex items-start justify-between gap-2"><div><p className="text-xs font-semibold text-slate-500">Field settings</p><h2 className="mt-1 font-bold text-slate-900">{inputTypeLabel(questionById.get(selectedQuestion.questionId)?.inputType ?? 'text')}</h2></div><button type="button" aria-label="Form settings" onClick={() => setSelectedId(null)} className="grid size-11 place-items-center rounded-lg text-slate-500 hover:bg-slate-50"><MaterialIcon name="tune" size={20} /></button></div>
                <div className="mt-4 flex flex-col gap-3">
                  <Field id="field-label" label="Label"><input id="field-label" value={selectedQuestion.displayLabel} onChange={(event) => updateSelected(selectedQuestion.questionId, { displayLabel: event.target.value })} maxLength={200} className={controlClass} /></Field>
                  {['text', 'textarea', 'select'].includes(questionById.get(selectedQuestion.questionId)?.inputType ?? '') ? <Field id="field-placeholder" label="Placeholder"><input id="field-placeholder" value={selectedQuestion.placeholder} onChange={(event) => updateSelected(selectedQuestion.questionId, { placeholder: event.target.value })} maxLength={500} className={controlClass} /></Field> : null}
                  {questionById.get(selectedQuestion.questionId)?.inputType === 'textarea' ? <Field id="field-rows" label="Text area height" hint={`${selectedQuestion.textareaRows} lines`}><input id="field-rows" type="range" min={3} max={10} value={selectedQuestion.textareaRows} onChange={(event) => updateSelected(selectedQuestion.questionId, { textareaRows: Number(event.target.value) })} className="w-full accent-sky-700" /></Field> : null}
                  <label className="flex min-h-11 items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={selectedQuestion.isRequired} onChange={(event) => updateSelected(selectedQuestion.questionId, { isRequired: event.target.checked })} className="size-4 accent-sky-700" />Required field</label>
                  <div className="flex items-center justify-between border-t border-slate-100 pt-3"><button type="button" onClick={() => { const index = selected.findIndex((row) => row.questionId === selectedQuestion.questionId); moveQuestion(selectedQuestion.questionId, Math.max(0, index - 1)) }} className="min-h-11 rounded-lg px-3 text-sm font-semibold text-sky-800 hover:bg-slate-50">Move up</button><button type="button" onClick={() => removeQuestion(selectedQuestion.questionId)} className="min-h-11 rounded-lg px-3 text-sm font-semibold text-red-700 hover:bg-red-50">Remove</button><button type="button" onClick={() => { const index = selected.findIndex((row) => row.questionId === selectedQuestion.questionId); moveQuestion(selectedQuestion.questionId, Math.min(selected.length - 1, index + 1)) }} className="min-h-11 rounded-lg px-3 text-sm font-semibold text-sky-800 hover:bg-slate-50">Move down</button></div>
                </div>
              </> : <>
                <p className="text-xs font-semibold text-slate-500">Form settings</p>
                <h2 className="mt-1 font-bold text-slate-900">Header & assignment</h2>
                <div className="mt-4 flex flex-col gap-3">
                  <Field id="form-description" label="Description"><textarea id="form-description" rows={4} value={description} onChange={(event) => setDescription(event.target.value)} className={cn(controlClass, 'h-auto py-2')} maxLength={1000} /></Field>
                  <div className="rounded-xl border border-slate-200 p-3">
                    <p className="text-sm font-semibold text-slate-800">Form logo</p>
                    <p className="mt-1 text-xs text-slate-500">PNG, JPG or WebP · up to 2 MB</p>
                    <input ref={logoInputRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => void handleLogoChange(event)} className="sr-only" aria-label="Choose form logo" />
                    <div className="mt-2 flex flex-wrap gap-2"><Button type="button" variant="secondary" disabled={uploadingLogo} onClick={() => logoInputRef.current?.click()} className="min-h-11 rounded-lg">{uploadingLogo ? 'Uploading…' : logoPath ? 'Replace logo' : 'Upload logo'}</Button>{logoPath ? <button type="button" onClick={() => { setLogoPath(null); setLogoUrl(null) }} className="min-h-11 rounded-lg px-3 text-sm font-semibold text-red-700 hover:bg-red-50">Remove</button> : null}</div>
                  </div>
                  <div className="border-t border-slate-100 pt-3">
                    <h3 className="text-sm font-semibold text-slate-800">Assign to courses</h3>
                    {courses.length ? <ul className="mt-2 flex max-h-60 flex-col gap-1 overflow-y-auto">{courses.map((course) => { const link = courseLinks.find((row) => row.courseId === course.id); return <li key={course.id} className="rounded-lg px-2 py-1"><label className="flex min-h-11 items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={Boolean(link)} onChange={() => toggleCourse(course.id)} className="size-4 accent-sky-700" />{course.name}</label>{link ? <label className="ml-6 flex min-h-11 items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={link.isMandatoryForEnrollment} onChange={(event) => setCourseLinks((current) => current.map((item) => item.courseId === course.id ? { ...item, isMandatoryForEnrollment: event.target.checked } : item))} className="size-4 accent-sky-700" />Required to enroll</label> : null}</li> })}</ul> : <p className="mt-2 text-sm text-slate-500">Create a course to assign this form.</p>}
                  </div>
                </div>
              </>}
            </aside>
          </div>
        </form>
      )}
    </RoleFlowLayout>
  )
}

function PreviewQuestion({ type, label, placeholder, rows, required, options }: { type: FormInputType; label: string; placeholder: string; rows: number; required: boolean; options: string[] }) {
  return <div className="flex flex-col gap-2">
    <span className="text-sm font-semibold text-slate-800">{label || 'Untitled field'}{required ? <span className="ml-1 text-red-600">*</span> : null}</span>
    {type === 'textarea' ? <textarea disabled rows={rows} placeholder={placeholder || 'Your answer'} className="w-full resize-none rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600" /> : null}
    {type === 'text' ? <input disabled placeholder={placeholder || 'Your answer'} className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-600" /> : null}
    {type === 'yes_no' ? <div className="grid grid-cols-2 gap-2"><button type="button" disabled className="h-11 rounded-lg border border-slate-200 text-sm text-slate-600">Yes</button><button type="button" disabled className="h-11 rounded-lg border border-slate-200 text-sm text-slate-600">No</button></div> : null}
    {type === 'select' ? <select disabled className="h-11 rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-600"><option>{placeholder || 'Select an option'}</option>{options.map((option) => <option key={option}>{option}</option>)}</select> : null}
  </div>
}

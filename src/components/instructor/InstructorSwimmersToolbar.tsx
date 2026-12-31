import { useId } from 'react'
import { Input, MaterialIcon } from '../ui'
import { useBranding } from '../../contexts/BrandingContext'

interface InstructorSwimmersToolbarProps {
  familyView?: boolean
  disabled?: boolean
  search: string
  onSearchChange: (value: string) => void
}

export function InstructorSwimmersToolbar({
  familyView = false,
  disabled = false,
  search,
  onSearchChange,
}: InstructorSwimmersToolbarProps) {
  const { branding } = useBranding()
  const id = useId()

  return (
    <>
      <label htmlFor={id} className="sr-only">Search {branding.studentTermPlural}</label>
      <Input id={id}
        type="search"
        inputMode="search"
        disabled={disabled}
        className="[&_input::-webkit-search-cancel-button]:hidden"
        value={search}
        onChange={event => onSearchChange(event.target.value)}
        placeholder={familyView ? `Search ${branding.studentTermPlural} or courses…` : `Search ${branding.studentTermPlural} or parents…`}
        leadingIcon={<MaterialIcon name="search" size={20} />}
        clearable
      />
    </>
  )
}

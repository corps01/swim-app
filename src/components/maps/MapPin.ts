import L from 'leaflet'

export const MAP_PIN_TARGET = 44
export const MAP_PIN_STACK_DISTANCE = 56

interface MapPinOptions {
  image?: string | null
  label: string
  accessibleLabel?: string
  selected?: boolean
  count?: number
  variant?: 'instructor' | 'venue'
  offsetX?: number
  offsetY?: number
}

/** Leaflet accepts a DOM element, so labels and image URLs never enter HTML markup. */
export function createMapPin({ image, label, accessibleLabel = label, selected, count = 1, variant = 'venue', offsetX = 0, offsetY = 0 }: MapPinOptions) {
  const tile = document.createElement('span')
  tile.className = `reference-map-pin reference-map-pin--${variant}${count > 1 ? ' is-cluster' : ''}`
  tile.style.setProperty('--pin-offset-x', `${offsetX}px`)
  tile.style.setProperty('--pin-offset-y', `${offsetY}px`)
  tile.setAttribute('aria-hidden', 'true')

  const initials = document.createElement('span')
  initials.className = 'reference-map-pin-initials'
  initials.textContent = label.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()
  tile.append(initials)

  if (image) {
    const photo = document.createElement('img')
    photo.alt = ''
    photo.addEventListener('error', () => photo.remove(), { once: true })
    photo.src = image
    tile.append(photo)
  }

  const badge = document.createElement('span')
  badge.className = 'reference-map-pin-badge'
  if (count > 1) badge.textContent = String(count)
  else badge.classList.add('reference-map-pin-location')
  tile.append(badge)

  class LabeledPin extends L.DivIcon {
    createIcon(previous?: HTMLElement) {
      const icon = super.createIcon(previous)
      icon.setAttribute('aria-label', accessibleLabel)
      if (selected !== undefined) icon.setAttribute('aria-pressed', String(selected))
      return icon
    }
  }

  return new LabeledPin({
    className: `reference-map-pin-wrap${selected ? ' is-selected' : ''}`,
    html: tile,
    iconSize: [MAP_PIN_TARGET, MAP_PIN_TARGET],
    iconAnchor: [MAP_PIN_TARGET / 2, MAP_PIN_TARGET / 2],
    popupAnchor: [0, -MAP_PIN_TARGET / 2],
  })
}

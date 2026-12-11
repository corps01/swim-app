import { useEffect } from 'react'
import L from 'leaflet'
import { MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import type { LatLngExpression } from 'leaflet'
import './ReferenceMap.css'

export interface MapCoordinates {
  lat: number
  lng: number
}

export interface ReferenceMapPin {
  id: string
  label?: string
  lat: number
  lng: number
  selected?: boolean
  offsetX?: number
  offsetY?: number
  imageUrl?: string | null
}

interface ReferenceMapProps {
  mode: 'picker' | 'search'
  value: MapCoordinates | null
  onChange: (coords: MapCoordinates) => void
  pins?: ReferenceMapPin[]
  activeLocation?: (MapCoordinates & { imageUrl?: string | null; label?: string }) | null
  selectedPinId?: string | null
  onSelectPin?: (id: string) => void
  headerLabel?: string
  readOnly?: boolean
  defaultZoom?: number
}

const DEFAULT_CENTER: LatLngExpression = [39.5, -98.35]
const DEFAULT_ZOOM = 4

function SelectionEvents({ onChange }: { onChange: (coords: MapCoordinates) => void }) {
  useMapEvents({
    click: ({ latlng }) => onChange({ lat: latlng.lat, lng: latlng.lng }),
  })
  return null
}

function SyncMapCenter({ value, defaultZoom }: { value: MapCoordinates | null; defaultZoom: number }) {
  const map = useMap()
  useEffect(() => {
    if (value) map.flyTo([value.lat, value.lng], defaultZoom, { duration: 0.6 })
  }, [defaultZoom, map, value?.lat, value?.lng])
  return null
}

function pinIcon(selected: boolean, offsetX = 0, offsetY = 0, imageUrl?: string | null) {
  const image = imageUrl ? `<img src="${imageUrl.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}" alt="" />` : '<span></span>'
  const icon = L.divIcon({
    className: 'reference-map-pin-wrap',
    html: `<span class="reference-map-pin${selected ? ' is-selected' : ''}${imageUrl ? ' has-image' : ''}" style="--pin-offset-x:${offsetX}px;--pin-offset-y:${offsetY}px">${image}</span>`,
    iconSize: [36, 44],
    iconAnchor: [18, 42],
  })
  return icon
}

export function ReferenceMap({ mode, value, onChange, pins = [], activeLocation, selectedPinId, onSelectPin, headerLabel = mode === 'picker' ? 'Select location' : 'Map', readOnly = false, defaultZoom = 16 }: ReferenceMapProps) {
  const center: LatLngExpression = value ? [value.lat, value.lng] : pins.length ? [pins[0].lat, pins[0].lng] : DEFAULT_CENTER
  const zoom = value || pins.length ? defaultZoom : DEFAULT_ZOOM

  return (
    <section className="reference-map-frame" aria-label={headerLabel}>
      <div className="reference-map-header"><span>{headerLabel}</span></div>
      <MapContainer center={center} zoom={zoom} scrollWheelZoom={!readOnly} doubleClickZoom={!readOnly} dragging={!readOnly} className="reference-map-canvas">
        <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        {mode === 'picker' && !readOnly ? <SelectionEvents onChange={onChange} /> : null}
        <SyncMapCenter value={value} defaultZoom={defaultZoom} />
        {mode === 'picker' && value ? (
          <Marker position={[value.lat, value.lng]} icon={pinIcon(true, 0, 0, activeLocation?.imageUrl)} draggable={!readOnly} eventHandlers={{ dragend: (event) => {
            const point = event.target.getLatLng()
            onChange({ lat: point.lat, lng: point.lng })
          } }}>{activeLocation?.label ? <Popup>{activeLocation.label}</Popup> : null}</Marker>
        ) : null}
        {mode === 'search' ? pins.map((pin) => (
          <Marker key={pin.id} position={[pin.lat, pin.lng]} icon={pinIcon(pin.selected || pin.id === selectedPinId, pin.offsetX, pin.offsetY, pin.imageUrl)} eventHandlers={{ click: () => onSelectPin?.(pin.id) }}>
            {pin.label ? <Popup>{pin.label}</Popup> : null}
          </Marker>
        )) : null}
      </MapContainer>
    </section>
  )
}

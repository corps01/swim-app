import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import { Circle, MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import type { LatLngExpression } from 'leaflet'
import 'leaflet/dist/leaflet.css'
import './ReferenceMap.css'
import { createMapPin, MAP_PIN_STACK_DISTANCE } from './MapPin'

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
  instructorName?: string
}

interface ReferenceMapProps {
  mode: 'picker' | 'search'
  value: MapCoordinates | null
  onChange?: (coords: MapCoordinates) => void
  pins?: ReferenceMapPin[]
  activeLocation?: (MapCoordinates & { imageUrl?: string | null; label?: string }) | null
  selectedPinId?: string | null
  onSelectPin?: (id: string) => void
  headerLabel?: string
  readOnly?: boolean
  onViewportChange?: (bounds: { north: number; south: number; east: number; west: number }) => void
  defaultZoom?: number
  contextLabel?: string
  approximate?: boolean
}

const DEFAULT_CENTER: LatLngExpression = [39.5, -98.35]
const DEFAULT_ZOOM = 4

function SelectionEvents({ onChange }: { onChange: (coords: MapCoordinates) => void }) {
  useMapEvents({
    click: ({ latlng }) => onChange({ lat: latlng.lat, lng: latlng.lng }),
  })
  return null
}

function ReportViewport({ onChange }: { onChange: NonNullable<ReferenceMapProps['onViewportChange']> }) {
  const map = useMap()
  useEffect(() => {
    function report() {
      const bounds = map.getBounds()
      onChange({ north: bounds.getNorth(), south: bounds.getSouth(), east: bounds.getEast(), west: bounds.getWest() })
    }
    const resize = new ResizeObserver(() => {
      if (map.getContainer().clientWidth) map.invalidateSize()
    })
    resize.observe(map.getContainer())
    map.on('moveend resize', report)
    report()
    return () => {
      resize.disconnect()
      map.off('moveend resize', report)
    }
  }, [map, onChange])
  return null
}

function SyncMapCenter({ value, defaultZoom, animate }: { value: MapCoordinates | null; defaultZoom: number; animate: boolean }) {
  const map = useMap()
  useEffect(() => {
    if (!value) return
    const center: LatLngExpression = [value.lat, value.lng]
    if (animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      map.flyTo(center, defaultZoom, { duration: 0.6 })
    } else {
      map.setView(center, defaultZoom, { animate: false })
    }
  }, [animate, defaultZoom, map, value])
  return null
}

const PIN_RAISE = 1000
const EMPTY_PINS: ReferenceMapPin[] = []
const AREA_GRID_DEGREES = 0.02
const AREA_RADIUS_METERS = 800
const AREA_MAX_ZOOM = 15
const STREET_TILES_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const STREET_TILES_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'

function StreetBasemap({ onUnavailable }: { onUnavailable: (unavailable: boolean) => void }) {
  const failed = useRef(false)
  const eventHandlers = useMemo(() => ({
    loading: () => { failed.current = false },
    tileerror: () => { failed.current = true },
    load: () => onUnavailable(failed.current),
  }), [onUnavailable])

  return <TileLayer url={STREET_TILES_URL} attribution={STREET_TILES_ATTRIBUTION} eventHandlers={eventHandlers} />
}

function approximatePoint(point: MapCoordinates): MapCoordinates {
  const snap = (coordinate: number) => Math.round(coordinate / AREA_GRID_DEGREES) * AREA_GRID_DEGREES
  return { lat: snap(point.lat), lng: snap(point.lng) }
}

function SearchPins({ pins, selectedPinId, onSelectPin, approximate }: Pick<ReferenceMapProps, 'pins' | 'selectedPinId' | 'onSelectPin' | 'approximate'>) {
  const map = useMap()
  const [zoom, setZoom] = useState(map.getZoom())
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) })

  const groups = useMemo(() => {
    const buckets = new Map<string, { point: L.Point; pins: ReferenceMapPin[] }[]>()
    const groups: ReferenceMapPin[][] = []
    for (const pin of pins ?? EMPTY_PINS) {
      const point = map.project([pin.lat, pin.lng], zoom)
        .add([pin.offsetX ?? 0, pin.offsetY ?? 0])
      const x = Math.floor(point.x / MAP_PIN_STACK_DISTANCE)
      const y = Math.floor(point.y / MAP_PIN_STACK_DISTANCE)
      let match: ReferenceMapPin[] | undefined
      for (let dx = -1; dx <= 1 && !match; dx++) {
        for (let dy = -1; dy <= 1 && !match; dy++) {
          match = buckets.get(`${x + dx}:${y + dy}`)
            ?.find(group => point.distanceTo(group.point) < MAP_PIN_STACK_DISTANCE)?.pins
        }
      }
      if (match) {
        match.push(pin)
      } else {
        const members = [pin]
        const cell = `${x}:${y}`
        const bucket = buckets.get(cell) ?? []
        bucket.push({ point, pins: members })
        buckets.set(cell, bucket)
        groups.push(members)
      }
    }
    return groups
  }, [map, pins, zoom])

  return groups.map(members => {
    const anchor = members[0]
    const selectedPin = members.find(pin => pin.selected || pin.id === selectedPinId)
    const face = selectedPin ?? anchor
    const label = face.instructorName ?? face.label ?? 'Location'
    const accessibleLabel = members.length > 1
      ? `${members.length} nearby locations: ${members.map(pin => pin.label ?? 'Location').join(', ')}`
      : [face.instructorName, face.label].filter(Boolean).join(' at ') || label
    return <Fragment key={members.map(pin => pin.id).join(',')}>
      {approximate && <Circle center={[anchor.lat, anchor.lng]} radius={AREA_RADIUS_METERS}
        interactive={false} pathOptions={{ className: 'reference-map-area', stroke: false, fillOpacity: 1 }} />}
      <Marker
      position={[anchor.lat, anchor.lng]}
      title={accessibleLabel}
      zIndexOffset={selectedPin ? PIN_RAISE : 0}
      riseOnHover
      icon={createMapPin({
        image: face.imageUrl, label, accessibleLabel, selected: Boolean(selectedPin), count: members.length,
        variant: face.instructorName ? 'instructor' : 'venue', offsetX: anchor.offsetX, offsetY: anchor.offsetY,
      })}
      eventHandlers={{ click: () => { if (members.length === 1) onSelectPin?.(anchor.id) } }}
    >
      {(!onSelectPin || members.length > 1) && <Popup>
        {members.length === 1 ? accessibleLabel : (
          <ul className="reference-map-popup">
            {members.map(pin => <li key={pin.id}>
              {onSelectPin ? <button type="button" aria-pressed={pin.id === selectedPinId}
                onClick={() => { onSelectPin(pin.id); map.closePopup() }}>{[pin.instructorName, pin.label].filter(Boolean).join(' · ') || 'Location'}</button>
                : <span>{pin.label ?? 'Location'}</span>}
            </li>)}
          </ul>
        )}
      </Popup>}
      </Marker>
    </Fragment>
  })
}

export function ReferenceMap({ mode, value, onChange, pins = EMPTY_PINS, activeLocation, selectedPinId, onSelectPin, headerLabel = mode === 'picker' ? 'Select location' : 'Map', readOnly = false, onViewportChange, defaultZoom = 16, contextLabel, approximate = false }: ReferenceMapProps) {
  const previewArea = mode === 'search' && approximate
  const [basemapUnavailable, setBasemapUnavailable] = useState(false)
  const mapValue = useMemo(() => previewArea && value ? approximatePoint(value) : value, [previewArea, value])
  const mapPins = useMemo(() => previewArea ? pins.map(pin => ({ ...pin, ...approximatePoint(pin) })) : pins, [pins, previewArea])
  const maxZoom = previewArea ? AREA_MAX_ZOOM : undefined
  const preferredZoom = previewArea ? Math.min(defaultZoom, AREA_MAX_ZOOM) : defaultZoom
  const center: LatLngExpression = mapValue ? [mapValue.lat, mapValue.lng] : mapPins.length ? [mapPins[0].lat, mapPins[0].lng] : DEFAULT_CENTER
  const zoom = mapValue || mapPins.length ? preferredZoom : DEFAULT_ZOOM

  return (
    <section className={`reference-map-frame${previewArea ? ' reference-map-frame--area' : ''}`} aria-label={headerLabel}>
      <MapContainer center={center} zoom={zoom} maxZoom={maxZoom} scrollWheelZoom={!readOnly} doubleClickZoom={!readOnly} dragging={!readOnly} attributionControl={previewArea} className="reference-map-canvas">
        {previewArea && <StreetBasemap onUnavailable={setBasemapUnavailable} />}
        {mode === 'picker' && !readOnly && onChange ? <SelectionEvents onChange={onChange} /> : null}
        <SyncMapCenter value={mapValue} defaultZoom={preferredZoom} animate={mode === 'picker'} />
        {onViewportChange ? <ReportViewport onChange={onViewportChange} /> : null}
        {mode === 'picker' && value ? (
          <Marker position={[value.lat, value.lng]} title={activeLocation?.label ?? 'Selected location'} icon={createMapPin({ image: activeLocation?.imageUrl, label: activeLocation?.label ?? 'Location', selected: true })} draggable={!readOnly} eventHandlers={{ dragend: (event) => {
            const point = event.target.getLatLng()
            onChange?.({ lat: point.lat, lng: point.lng })
          } }}>{activeLocation?.label ? <Popup>{activeLocation.label}</Popup> : null}</Marker>
        ) : null}
        {mode === 'search' && <SearchPins pins={mapPins} approximate={previewArea} selectedPinId={selectedPinId} onSelectPin={onSelectPin} />}
      </MapContainer>
      <p className="reference-map-basemap-status" role="status">
        {previewArea
          ? basemapUnavailable ? 'Some map tiles are unavailable. Teaching areas are approximate.' : 'Approximate teaching areas'
          : 'Location pins only'}
      </p>
      <div className="reference-map-context">
        <span>{headerLabel}</span>
        {contextLabel && <span role="status">{contextLabel}</span>}
      </div>
    </section>
  )
}

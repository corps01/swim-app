import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  discoverCenter, emptyDiscoverFilters, fetchDiscoverCatalog, queryDiscoverInstructors, withinDiscoverBounds,
} from '../src/lib/api/discover.ts'

const catalog = await fetchDiscoverCatalog()

function query(options = {}) {
  return queryDiscoverInstructors(catalog, {
    origin: discoverCenter, filters: emptyDiscoverFilters, limit: 10, ...options,
  })
}

test('bounds include edges and handle wrapped longitude', () => {
  const bounds = { north: 10, south: -10, west: 170, east: -170 }
  assert.equal(withinDiscoverBounds({ lat: 10, lng: -170 }, bounds), true)
  assert.equal(withinDiscoverBounds({ lat: 0, lng: 179 }, bounds), true)
  assert.equal(withinDiscoverBounds({ lat: 11, lng: 179 }, bounds), false)
  assert.equal(withinDiscoverBounds({ lat: 0, lng: 0 }, bounds), false)
  assert.equal(withinDiscoverBounds({ lat: 0, lng: -175 }, { ...bounds, east: 190 }), true)
})

test('bounds deduplicate instructors and preserve shared venues across pages', () => {
  const bounds = { north: 39.942, south: 39.920, west: -83.024, east: -83.004 }
  const first = query({ bounds, limit: 1 })
  const second = query({ bounds, limit: 1, offset: 1 })
  assert.equal(first.total, 2)
  assert.deepEqual(first.pins.map(pin => pin.id), ['willow'])
  assert.notEqual(first.rows[0].instructor.id, second.rows[0].instructor.id)
  assert.equal(query({ selectedLocationId: 'cedar' }).total, 1)
  assert.equal(query().total, 3)
})

test('price, age and availability must apply to the same offering', () => {
  const filters = { ...emptyDiscoverFilters, ageGroup: 'Teens', maximumPrice: '50' }
  assert.equal(query({ filters }).rows[0].instructor.id, 'jordan')
  assert.equal(query({ filters: { ...filters, available: true } }).total, 0)
})

test('name and venue search combine with specialty and rating filters', () => {
  const filters = { ...emptyDiscoverFilters, search: ' sOuTh CoLuMbUs ', specialty: 'Beginners', minimumRating: '4.5' }
  const found = query({ filters })
  assert.deepEqual(found.rows.map(row => row.instructor.id), ['maya'])
  assert.equal(found.rows[0].nearest.id, 'willow')
  assert.equal(query({ filters: { ...filters, search: ' Jordan ' } }).total, 0)
  assert.equal(query({ filters: { ...emptyDiscoverFilters, search: ' Jordan ' } }).total, 1)
})

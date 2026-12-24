// Where a group's restaurant search starts. Run with:  npm run test:unit
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { startingPointOf } from '../../src/lib/distance.js'

const sam = { id: 'sam', is_host: false, lat: 51.52, lng: -0.1 }
const alex = { id: 'alex', is_host: true, lat: 51.5, lng: -0.14 }
const off = { lat: null, lng: null }

describe('where the search starts', () => {
  test('is where the host is, wherever the others are', () => {
    assert.deepEqual(startingPointOf([sam, alex]), { lat: 51.5, lng: -0.14 })
  })
  test('is the first person with a location, if the host has not shared one', () => {
    assert.deepEqual(startingPointOf([{ ...alex, ...off }, sam, { ...sam, lat: 51.6 }]), { lat: 51.52, lng: -0.1 })
  })
  test('is nowhere if nobody has shared a location', () => {
    assert.equal(startingPointOf([{ ...alex, ...off }]), null)
    assert.equal(startingPointOf([]), null)
  })
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { compareEmployeesNewestFirst } from '../lib/employeeDirectorySort.mjs'

const sorted = (records) => [...records].sort(compareEmployeesNewestFirst)

test('EMP-008 registered last appears above EMP-003 through EMP-007', () => {
  const people = [3, 4, 5, 6, 7, 8].map(n => ({ id: `EMP-${String(n).padStart(3, '0')}` }))
  assert.deepEqual(sorted(people).map(e => e.id),
    ['EMP-008','EMP-007','EMP-006','EMP-005','EMP-004','EMP-003'])
})

test('registration order is not changed by backdated joining date', () => {
  const people = [
    { id: 'EMP-007', joinDate: '2026-12-18' },
    { id: 'EMP-008', joinDate: '2024-01-01' }
  ]
  assert.equal(sorted(people)[0].id, 'EMP-008')
})

test('sorting a filtered list remains newest first and does not mutate original', () => {
  const people = [{ id: 'EMP-006', department: 'IT' }, { id: 'EMP-008', department: 'IT' }, { id: 'EMP-007', department: 'HR' }]
  const filtered = people.filter(e => e.department === 'IT')
  assert.deepEqual(sorted(filtered).map(e => e.id), ['EMP-008','EMP-006'])
  assert.deepEqual(people.map(e => e.id), ['EMP-006','EMP-008','EMP-007'])
})

test('handles empty, custom codes and invalid/missing dates safely', () => {
  const people = [
    { id: 'legacy-a', createdAt: '2026-01-01' },
    { id: 'legacy-b', createdAt: '2026-12-01' },
    { id: 'legacy-c', createdAt: 'bad-date' }
  ]
  assert.deepEqual(sorted(people).map(e => e.id), ['legacy-b','legacy-a','legacy-c'])
  assert.deepEqual(sorted([]), [])
})

test('EMP-009 goes first even when API returns oldest-first', () => {
  const list = ['EMP-003','EMP-004','EMP-008','EMP-009'].map(id => ({id}))
  assert.equal(sorted(list)[0].id, 'EMP-009')
})

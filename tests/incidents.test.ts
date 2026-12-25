import { expect, test } from 'vitest'
import { type State, decide } from '../src/server/incidents.ts'

function play(results: boolean[]) {
  let state: State = { status: 'unknown', failures: 0 }
  return results.map((ok) => {
    const decision = decide(state, ok)
    state = decision
    return decision.action
  })
}

test('opens an incident on the third failure in a row, and only once', () => {
  expect(play([true, false, false, false, false])).toEqual(['none', 'none', 'none', 'open', 'none'])
})

test('a success in between resets the count', () => {
  expect(play([true, false, false, true, false, false])).not.toContain('open')
})

test('the first success after an outage resolves the incident', () => {
  expect(play([false, false, false, true, true])).toEqual(['none', 'none', 'open', 'resolve', 'none'])
})

test('a brief failure leaves the monitor marked up', () => {
  expect(decide({ status: 'up', failures: 0 }, false)).toEqual({ status: 'up', failures: 1, action: 'none' })
})

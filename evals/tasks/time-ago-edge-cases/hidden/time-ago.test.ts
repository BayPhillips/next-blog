import { describe, it, expect, beforeAll, afterAll, jest } from '@jest/globals'
import { timeAgo } from '@/lib/date-utils'

const NOW = new Date('2026-01-15T12:00:00.000Z').getTime()
const SEC = 1000
const MIN = 60 * SEC
const HOUR = 60 * MIN
const DAY = 24 * HOUR
const at = (offsetMs: number) => new Date(NOW + offsetMs).toISOString()

describe('timeAgo', () => {
  beforeAll(() => {
    jest.useFakeTimers()
    jest.setSystemTime(NOW)
  })
  afterAll(() => {
    jest.useRealTimers()
  })

  it('keeps past dates working', () => {
    expect(timeAgo(at(-30 * SEC))).toBe('30 seconds ago')
    expect(timeAgo(at(-1 * MIN))).toBe('1 minute ago')
    expect(timeAgo(at(-3 * DAY))).toBe('3 days ago')
    expect(timeAgo(at(-14 * DAY))).toBe('2 weeks ago')
    expect(timeAgo(at(-400 * DAY))).toBe('1 year ago')
  })

  it('says "just now" within a second', () => {
    expect(timeAgo(at(0))).toBe('just now')
    expect(timeAgo(at(-500))).toBe('just now')
    expect(timeAgo(at(500))).toBe('just now')
  })

  it('returns "Invalid date" for unparseable input', () => {
    expect(timeAgo('not a date')).toBe('Invalid date')
    expect(timeAgo('')).toBe('Invalid date')
  })

  it('describes future dates', () => {
    expect(timeAgo(at(45 * SEC))).toBe('in 45 seconds')
    expect(timeAgo(at(1 * MIN))).toBe('in 1 minute')
    expect(timeAgo(at(2 * HOUR))).toBe('in 2 hours')
    expect(timeAgo(at(1 * DAY))).toBe('in 1 day')
    expect(timeAgo(at(800 * DAY))).toBe('in 2 years')
  })
})

import { describe, it, expect } from '@jest/globals'
import { readingTime } from '@/lib/utils'

const words = (n: number) => Array.from({ length: n }, (_, i) => `word${i}`).join(' ')

describe('readingTime', () => {
  it('returns 0 for empty or whitespace-only text', () => {
    expect(readingTime('')).toBe(0)
    expect(readingTime('   \n\t  ')).toBe(0)
  })

  it('returns at least 1 minute for any text', () => {
    expect(readingTime('hello')).toBe(1)
  })

  it('rounds up at the default 200 words per minute', () => {
    expect(readingTime(words(200))).toBe(1)
    expect(readingTime(words(201))).toBe(2)
    expect(readingTime(words(1000))).toBe(5)
  })

  it('splits words on any run of whitespace', () => {
    expect(readingTime('a  b\n\tc   d', 1)).toBe(4)
    expect(readingTime('  leading and trailing  ', 1)).toBe(3)
  })

  it('honours a custom words-per-minute', () => {
    expect(readingTime(words(300), 100)).toBe(3)
    expect(readingTime(words(301), 100)).toBe(4)
  })

  it('throws RangeError for invalid words-per-minute', () => {
    for (const wpm of [0, -5, NaN, Infinity]) {
      expect(() => readingTime('hello', wpm)).toThrow(RangeError)
    }
  })
})

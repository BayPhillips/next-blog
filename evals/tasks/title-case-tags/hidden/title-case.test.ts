import { describe, it, expect } from '@jest/globals'
import { toTitleCase } from '@/lib/utils'

describe('toTitleCase', () => {
  it('splits kebab-case and snake_case slugs', () => {
    expect(toTitleCase('machine-learning')).toBe('Machine Learning')
    expect(toTitleCase('building_with_ai')).toBe('Building with AI')
    expect(toTitleCase('in-the-loop')).toBe('In the Loop')
  })

  it('keeps minor words lower case except first and last', () => {
    expect(toTitleCase('the art of war')).toBe('The Art of War')
    expect(toTitleCase('what to look for')).toBe('What to Look For')
    expect(toTitleCase('a')).toBe('A')
  })

  it('normalizes case and whitespace', () => {
    expect(toTitleCase('  hello   WORLD  ')).toBe('Hello World')
    expect(toTitleCase('')).toBe('')
  })

  it('still applies overrides', () => {
    expect(toTitleCase('NEXTJS-tips')).toBe('Next.js Tips')
    expect(toTitleCase('reflexai')).toBe('ReflexAI')
    expect(toTitleCase('intro to ai')).toBe('Intro to AI')
  })
})

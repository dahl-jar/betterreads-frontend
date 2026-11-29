import { describe, expect, it } from 'vitest'

import { DARK_AGE, GOLDEN_SON, IRON_GOLD, MORNING_STAR, RED_RISING } from '@/testing/readingHistory'

import { finishedIn } from '../utils/readingCalendar'

const SHELF = [MORNING_STAR, GOLDEN_SON, IRON_GOLD, RED_RISING, DARK_AGE]
const REREAD = { ...GOLDEN_SON, status: 'CURRENTLY_READING' as const }

describe('readingCalendar', () => {
  it.each([
    ['a month oldest first', SHELF, '2026-06', ['Red Rising', 'Golden Son']],
    ['a year newest first', SHELF, '2026', ['Golden Son', 'Red Rising', 'Morning Star']],
    [
      'a month without a book no longer on the Read shelf',
      [RED_RISING, REREAD],
      '2026-06',
      ['Red Rising'],
    ],
  ])('should list %s', (_order, shelf, period, titles) => {
    const listed = finishedIn(shelf, period)

    expect(listed.map((entry) => entry.title)).toEqual(titles)
  })
})

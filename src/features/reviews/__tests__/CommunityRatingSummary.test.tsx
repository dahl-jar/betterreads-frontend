import { describe, expect, it } from 'vitest'

import { render, screen } from '@/testing/test-utils'

import { type CommunityRating } from '../api/getCommunityRating'
import { CommunityRatingSummary } from '../components/CommunityRatingSummary'

const rated: CommunityRating = {
  average: 4.67,
  count: 3,
  distribution: [
    { star: 5, count: 2 },
    { star: 4, count: 1 },
    { star: 3, count: 0 },
    { star: 2, count: 0 },
    { star: 1, count: 0 },
  ],
}

describe('CommunityRatingSummary', () => {
  it('should list the stars from one up to five', () => {
    render(<CommunityRatingSummary rating={rated} />)

    const bars = screen.getAllByRole('listitem')

    expect(bars.map((bar) => bar.getAttribute('aria-label'))).toEqual([
      '1 star: 0 (0%)',
      '2 stars: 0 (0%)',
      '3 stars: 0 (0%)',
      '4 stars: 1 (33%)',
      '5 stars: 2 (67%)',
    ])
  })
})

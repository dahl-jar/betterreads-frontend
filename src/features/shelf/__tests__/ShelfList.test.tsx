import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { setRefreshHandler } from '@/lib/api/client'
import { clearAccessToken } from '@/lib/api/token'
import { stubSignedIn } from '@/testing/authHandlers'
import shelfEntry from '@/testing/mocks/shelf-entry.json'
import { server } from '@/testing/msw-server'
import { GOLDEN_SON, MORNING_STAR, RED_RISING } from '@/testing/readingHistory'
import { renderWithProviders, screen, waitFor, within } from '@/testing/test-utils'

import { ShelfList } from '../components/ShelfList'

const SHELF_URL = 'http://localhost:8080/api/v1/me/books'

const DUNE = shelfEntry
const FAVORITE_READ = { ...RED_RISING, favorite: true, addedAt: '2026-02-01', myRating: 5 }
const EARLIER_READ = { ...GOLDEN_SON, addedAt: '2026-01-15', myRating: 3 }
const BEING_READ = {
  ...MORNING_STAR,
  status: 'CURRENTLY_READING',
  addedAt: '2026-05-30',
  startedAt: '2026-06-01',
  finishedAt: null,
  myRating: 2,
}
const SHELF = [DUNE, FAVORITE_READ, EARLIER_READ, BEING_READ]
const failingRating = () => vi.fn(() => Promise.reject(new Error('rating failed')))

function stubShelf(shelf: Record<string, unknown>[] = SHELF) {
  server.use(http.get(SHELF_URL, () => HttpResponse.json({ data: shelf })))
}

function renderShelfList(onRate = vi.fn(() => Promise.resolve())) {
  return { onRate, ...renderWithProviders(<ShelfList onRate={onRate} />) }
}

function rowOf(title: string) {
  const row = screen
    .getAllByRole('listitem')
    .find((item) => within(item).queryByRole('link', { name: title }) !== null)
  if (row === undefined) {
    throw new Error(`No row for ${title}`)
  }
  return within(row)
}

function firstOf<T>(elements: T[]): T {
  const [element] = elements
  if (element === undefined) {
    throw new Error('No matching element')
  }
  return element
}

type User = ReturnType<typeof renderWithProviders>['user']

async function renderLoadedShelf(
  shelf: Record<string, unknown>[] = SHELF,
  onRate?: Parameters<typeof renderShelfList>[0],
) {
  stubShelf(shelf)
  const rendered = renderShelfList(onRate)
  await screen.findByRole('link', { name: String(shelf[0]?.title) })
  return rendered
}

beforeEach(() => {
  stubSignedIn()
})

afterEach(() => {
  clearAccessToken()
  setRefreshHandler(undefined)
})

describe('ShelfList', () => {
  it.each([
    {
      view: 'a row',
      rate: async (user: User) => {
        await user.click(
          firstOf(rowOf('Golden Son').getAllByRole('button', { name: 'Rate 5 of 5' })),
        )
      },
    },
    {
      view: 'a cover',
      rate: async (user: User) => {
        await user.click(screen.getByRole('button', { name: 'Cover view' }))
        await user.click(firstOf(screen.getAllByRole('button', { name: 'Rate 5 of 5' })))
      },
    },
  ])('should restore the old rating when saving fails from $view', async ({ view, rate }) => {
    const { user } = await renderLoadedShelf(SHELF, failingRating())

    await rate(user)

    expect(await screen.findByText('Could not save your rating. Try again.')).toBeInTheDocument()
    if (view === 'a row') {
      await waitFor(() =>
        expect(
          firstOf(rowOf('Golden Son').getAllByRole('button', { name: 'Rate 5 of 5' })),
        ).toHaveAttribute('aria-pressed', 'false'),
      )
      expect(
        firstOf(rowOf('Golden Son').getAllByRole('button', { name: 'Rate 3 of 5' })),
      ).toHaveAttribute('aria-pressed', 'true')
    }
  })
})

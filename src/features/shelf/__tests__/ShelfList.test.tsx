import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { setRefreshHandler } from '@/lib/api/client'
import { stubSignedIn } from '@/testing/authHandlers'
import { holdResponse } from '@/testing/holdResponse'
import { server } from '@/testing/msw-server'
import { GOLDEN_SON } from '@/testing/readingHistory'
import { renderWithProviders, screen, waitFor } from '@/testing/test-utils'

import { ShelfList } from '../components/ShelfList'

const SHELF_URL = 'http://localhost:8080/api/v1/me/books'

const EARLIER_READ = { ...GOLDEN_SON, addedAt: '2026-01-15', myRating: 3 }

async function renderLoadedShelf() {
  server.use(http.get(SHELF_URL, () => HttpResponse.json({ data: [EARLIER_READ] })))
  const save = holdResponse()
  async function onRate() {
    await save.held
    throw new Error('rating failed')
  }
  const { user } = renderWithProviders(<ShelfList onRate={onRate} />)
  await screen.findByRole('link', { name: EARLIER_READ.title })
  return { user, rejectSave: save.release }
}

function firstOf<T>(elements: T[]): T {
  const [element] = elements
  if (element === undefined) {
    throw new Error('No matching element')
  }
  return element
}

beforeEach(() => {
  stubSignedIn()
})

afterEach(() => {
  setRefreshHandler(undefined)
})

describe('ShelfList', () => {
  it.each(['List view', 'Cover view'])(
    'should restore the old rating when saving fails in %s',
    async (view) => {
      const { user, rejectSave } = await renderLoadedShelf()
      await user.click(screen.getByRole('button', { name: view }))

      const star = firstOf(screen.getAllByRole('button', { name: 'Rate 5 of 5' }))
      await user.click(star)
      expect(star).toHaveAttribute('aria-pressed', 'true')
      rejectSave()

      expect(await screen.findByText('Could not save your rating. Try again.')).toBeInTheDocument()
      await waitFor(() => {
        expect(firstOf(screen.getAllByRole('button', { name: 'Rate 5 of 5' }))).toHaveAttribute(
          'aria-pressed',
          'false',
        )
        expect(firstOf(screen.getAllByRole('button', { name: 'Rate 3 of 5' }))).toHaveAttribute(
          'aria-pressed',
          'true',
        )
      })
    },
  )
})

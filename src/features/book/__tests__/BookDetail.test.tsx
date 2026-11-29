import { beforeEach, describe, expect, it } from 'vitest'

import { stubSignedOut } from '@/testing/authHandlers'
import { renderWithProviders, screen, within } from '@/testing/test-utils'

import type { BookDetail as BookDetailData } from '../api/getBook'
import { BookDetail } from '../components/BookDetail'

import bookDetail from './mocks/book-detail.json'

const fullBook: BookDetailData = {
  ...bookDetail,
  title: 'Hunters of Dune',
  subtitle: 'Sequel to Chapterhouse',
  authors: ['Brian Herbert', 'Kevin J. Anderson'],
  contributors: [
    { authorId: 11, name: 'Brian Herbert', role: 'AUTHOR' },
    { authorId: 12, name: 'Kevin J. Anderson', role: 'AUTHOR' },
  ],
  description: 'A Dune universe novel.',
  averageRating: 3.9,
  seriesName: 'Dune',
  seriesPosition: 7,
  series: undefined,
}

function seriesHref(name: string) {
  return `/series/${name}`
}

function authorHref(authorId: number) {
  return `/authors/${authorId}`
}

describe('BookDetail', () => {
  beforeEach(() => {
    stubSignedOut()
  })

  it.each([
    {
      case: 'the book rating',
      book: fullBook,
      hardcoverRating: undefined,
      text: [/3\.9/, '300,000 ratings'],
    },
    {
      case: 'the given rating',
      book: fullBook,
      hardcoverRating: { average: 4.25, count: 1_400_000 },
      text: [/4\.25/, '1,400,000 ratings'],
    },
    {
      case: 'no rating',
      book: { ...fullBook, averageRating: undefined, ratingCount: undefined },
      hardcoverRating: undefined,
      text: ['No ratings yet'],
    },
  ])(
    'should show the Hardcover rating of the book from $case',
    ({ book, hardcoverRating, text }) => {
      renderWithProviders(
        <BookDetail
          book={book}
          hardcoverRating={hardcoverRating}
          seriesHref={seriesHref}
          authorHref={authorHref}
        />,
      )

      const hardcover = screen.getByRole('group', { name: 'Hardcover' })

      for (const expected of text) {
        expect(within(hardcover).getByText(expected)).toBeInTheDocument()
      }
    },
  )
})

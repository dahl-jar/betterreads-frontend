import { describe, expect, it } from 'vitest'

import { applyFormat } from '../utils/applyFormat'

const LONG_TEXT = 'one\ntwo\nthree\nfour'

describe('applyFormat', () => {
  it.each([
    {
      kind: 'bold',
      value: 'Hello world',
      start: 6,
      end: 11,
      result: 'Hello **world**',
      from: 8,
      to: 13,
    },
    {
      kind: 'italic',
      value: 'Hello world',
      start: 6,
      end: 11,
      result: 'Hello *world*',
      from: 7,
      to: 12,
    },
    {
      kind: 'bold',
      value: 'one\n\ntwo',
      start: 0,
      end: 8,
      result: '**one**\n\n**two**',
      from: 0,
      to: 16,
    },
    {
      kind: 'quote',
      value: LONG_TEXT,
      start: 5,
      end: 10,
      result: 'one\n> two\n> three\nfour',
      from: 17,
      to: 17,
    },
    {
      kind: 'ul',
      value: LONG_TEXT,
      start: 5,
      end: 10,
      result: 'one\n- two\n- three\nfour',
      from: 17,
      to: 17,
    },
  ] as const)(
    'should mark every line the selection touches for $kind',
    ({ kind, value, start, end, result, from, to }) => {
      const formatted = applyFormat({ value, start, end }, kind)

      expect(formatted).toEqual({ value: result, start: from, end: to })
    },
  )
})

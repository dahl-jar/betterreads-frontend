import { type ComponentProps } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { render, screen, userEvent } from '@/testing/test-utils'

import { ReviewEditor } from '../components/ReviewEditor'

type ReviewEditorProps = ComponentProps<typeof ReviewEditor>

function renderEditor(overrides: Partial<ReviewEditorProps> = {}) {
  const props: ReviewEditorProps = {
    review: undefined,
    rating: 4,
    pending: false,
    onRate: vi.fn(),
    onSubmit: vi.fn(),
    onCancel: vi.fn(),
    onTextChange: vi.fn(),
    ...overrides,
  }
  return { user: userEvent.setup(), props, ...render(<ReviewEditor {...props} />) }
}

describe('ReviewEditor', () => {
  it('should report the formatted text as a change', async () => {
    const { user, props } = renderEditor()
    await user.click(screen.getByRole('button', { name: 'Bold' }))

    expect(props.onTextChange).toHaveBeenLastCalledWith('body', '**bold text**')
  })
})

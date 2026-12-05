import { describe, expect, it } from 'vitest'

import { render, screen } from '@/testing/test-utils'

import { Markdown } from '../Markdown'

describe('Markdown', () => {
  it('should drop raw HTML, images and non-web link targets', () => {
    const source = [
      'Before <button>Press</button> after.',
      '<script>alert(1)</script>',
      '[run](javascript:alert(1)) and [mail](mailto:user@example.test)',
      'Cover: ![the cover](https://example.test/cover.png)',
    ].join('\n\n')

    const { container } = render(<Markdown source={source} />)

    expect(screen.getByText(/before/i)).toBeInTheDocument()
    expect(screen.queryByText(/<button>/)).toBeNull()
    expect(screen.queryByText(/alert\(1\)/)).toBeNull()
    expect(screen.getByText('run')).toBeInTheDocument()
    expect(screen.getByText('mail')).toBeInTheDocument()
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByText(/cover:/i)).toBeInTheDocument()
    expect(container.querySelector('img')).toBeNull()
  })

  it('should open an https link in a new tab', () => {
    render(<Markdown source="[review](https://example.test/review)" />)

    const link = screen.getByRole('link', { name: 'review' })
    expect(link).toHaveAttribute('href', 'https://example.test/review')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer nofollow')
    expect(link).toHaveAttribute('target', '_blank')
  })
})

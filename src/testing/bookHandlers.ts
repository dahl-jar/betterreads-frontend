import { http, HttpResponse } from 'msw'

import { server } from './msw-server'

export function stubEmptyBookList(): void {
  server.use(http.get('http://localhost:8080/api/v1/books', () => HttpResponse.json({ data: [] })))
}

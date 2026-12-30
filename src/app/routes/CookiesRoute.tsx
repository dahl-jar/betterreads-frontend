import { StaticPage } from '@/app/components/StaticPage'

export function CookiesRoute() {
  return (
    <StaticPage
      title="Cookie policy"
      lead="BetterReads uses two cookies."
      sections={[
        {
          heading: 'The sign-in cookies',
          body: 'One signs your requests, the other renews your session. If you tick Remember me, they last up to 30 days from when you log in. If not, they end when you close your browser, or after 24 hours. Logging out removes them.',
        },
        {
          heading: 'No tracking',
          body: 'We use no cookies for ads, analytics, or tracking. Nothing is optional, so there are no cookie settings to choose.',
        },
      ]}
    />
  )
}

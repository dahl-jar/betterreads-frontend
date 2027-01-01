import { register } from '../api/register'

import { EmailRequestForm } from './EmailRequestForm'

const CONFIRMATION =
  'Check your inbox for the next steps. If you don’t see an email, check your spam folder.'

export function RegisterForm() {
  return (
    <EmailRequestForm
      send={register}
      confirmation={CONFIRMATION}
      submitLabel="Send sign-up link"
      resendLabel="Send again"
    />
  )
}

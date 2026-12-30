export type CurrentUser = {
  username: string
  email: string
  emailVerified: boolean
}

export type RegisterInput = {
  username: string
  email: string
  password: string
}

export type LoginInput = {
  identifier: string
  password: string
  rememberMe: boolean
}

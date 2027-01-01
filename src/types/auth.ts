export type CurrentUser = {
  username: string
  email: string
}

export type LoginInput = {
  identifier: string
  password: string
  rememberMe: boolean
}

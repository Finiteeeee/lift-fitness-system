import { request, type Profile, type Session } from './request'
export const login = (username: string, password: string) =>
  request<Session>('/api/auth/login', { username, password, client: 'coach-web' })
export const me = () => request<Profile>('/api/auth/me')
export const logout = () => request<void>('/api/auth/logout', {})

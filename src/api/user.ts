import { request } from '../utils/request'

export interface UserProfile {
  id: number
  username: string
  gender: string
  age: number
  height: number
  weight: number
  goal: string
  status: number
  createTime: string
  role: 'ADMIN' | 'COACH' | 'MEMBER'
  gymId: number
  activePlanId: number | null
}

export interface LoginResponse {
  accessToken: string
  tokenType: string
  expiresIn: number
  user: UserProfile
}

export function loginOrRegister(username: string, password: string) {
  return request<LoginResponse>('/api/auth/login', {
    method: 'POST',
    data: { username, password }
  })
}

export const getMe = () => request<UserProfile>('/api/auth/me')
export const logout = () => request<void>('/api/auth/logout', { method: 'POST' })

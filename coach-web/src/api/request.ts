export interface Profile {
  id: number
  username: string
  role: 'ADMIN' | 'COACH' | 'MEMBER'
  gymId: number
  goal: string
  gender: string
  age: number | null
  height: number | null
  weight: number | null
  activePlanId: number | null
  status: number
}
export interface Session {
  accessToken: string
  user: Profile
}
const key = 'lift.coach.session'
export function session(): Session | null {
  try {
    return JSON.parse(sessionStorage.getItem(key) || 'null')
  } catch {
    return null
  }
}
export function saveSession(value: Session | null) {
  value ? sessionStorage.setItem(key, JSON.stringify(value)) : sessionStorage.removeItem(key)
}
export async function request<T>(path: string, body?: unknown): Promise<T> {
  const token = path === '/api/auth/login' ? null : session()?.accessToken
  const response = await fetch(`${import.meta.env.VITE_API_BASE_URL || ''}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  })
  const result = await response.json().catch(() => ({ msg: '服务响应异常，请重试' }))
  if (response.status === 401 && path !== '/api/auth/login') {
    saveSession(null)
    window.dispatchEvent(new Event('lift:expired'))
  }
  if (!response.ok || result.code !== 200) throw new Error(result.msg || '请求失败，请重试')
  return result.data
}

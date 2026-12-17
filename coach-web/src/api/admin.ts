import { request, type Profile } from './request'
export const getUsers = () => request<Profile[]>('/api/admin/users')
export const setRole = (id: number, role: string) =>
  request<void>(`/api/admin/user/${id}/role`, { role })
export const setStatus = (id: number, status: number) =>
  request<void>(`/api/admin/user/${id}/status`, { status })
export const bindMember = (coachId: number, memberId: number) =>
  request<void>('/api/admin/bind', { coachId, memberId })
export const unbindMember = (memberId: number) => request<void>(`/api/admin/unbind/${memberId}`, {})
export interface Binding {
  id: number
  coachId: number
  coachName: string
  memberId: number
  memberName: string
}
export const getBindings = () => request<Binding[]>('/api/admin/bindings')

import { defineStore } from 'pinia'
import { session, saveSession, type Session } from '../api/request'
export const useUserStore = defineStore('user', {
  state: () => ({ profile: session()?.user || null }),
  actions: {
    setSession(value: Session | null) {
      saveSession(value)
      this.profile = value?.user || null
    }
  }
})

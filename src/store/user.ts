import { defineStore } from 'pinia'
import type { UserProfile, LoginResponse } from '../api/user'
import { usePlanStore } from './plan'

export const useUserStore = defineStore('user', {
  state: () => ({
    profile: (uni.getStorageSync('lift.auth')?.accessToken
      ? uni.getStorageSync('lift.auth').profile
      : null) as UserProfile | null
  }),
  actions: {
    setProfile(profile: UserProfile) {
      this.profile = profile
      usePlanStore().activePlanId = profile.activePlanId ?? null
      const session = uni.getStorageSync('lift.auth')
      if (session?.accessToken) uni.setStorageSync('lift.auth', { ...session, profile })
    },
    setSession(response: LoginResponse) {
      usePlanStore().clearActivePlan()
      uni.setStorageSync('lift.auth', { accessToken: response.accessToken, profile: response.user })
      this.setProfile(response.user)
    },
    clearProfile() {
      this.profile = null
      uni.removeStorageSync('lift.auth')
      usePlanStore().clearActivePlan()
    }
  }
})

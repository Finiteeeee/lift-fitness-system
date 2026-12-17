import { defineStore } from 'pinia'

export const usePlanStore = defineStore('plan', {
  state: () => ({
    activePlanId: null as number | null
  }),
  actions: {
    setActivePlanId(planId: number) {
      this.activePlanId = planId
    },
    clearActivePlan() {
      this.activePlanId = null
    }
  }
})

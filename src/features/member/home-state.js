import { ref } from 'vue'
import { useMemberState } from '../../navigation/member-tabs'

export function useHomeState() {
  return useMemberState('home', () => ({
    currentPlanName: ref(''),
    today: ref(null),
    todayError: ref(''),
    exercises: ref([]),
    lastRecords: ref({}),
    lastRecordErrors: ref({}),
    loadingPlan: ref(true),
    selectedPlanId: ref(null),
    loadVersion: ref(0)
  }))
}

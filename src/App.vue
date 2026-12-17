<script>
import { getMe } from './api/user'
import { useUserStore } from './store/user'
// #ifdef APP-PLUS
import { applyAndroidNavigationBar } from './utils/android-window'
// #endif
export default {
  onLaunch() {
    console.log('Fitness app launched')
  },
  onShow() {
    uni.$emit('app:show')
    if (uni.getStorageSync('lift.auth')?.accessToken) {
      void getMe()
        .then((profile) => useUserStore().setProfile(profile))
        .catch(() => {
          // 401 is handled centrally. Offline requests must not silently erase a valid session.
        })
    }
    // #ifdef APP-PLUS
    try {
      applyAndroidNavigationBar(plus)
    } catch (error) {
      console.warn('Android navigation bar appearance could not be applied', error)
    }
    // #endif
  },
  onHide() {
    uni.$emit('app:hide')
  }
}
</script>

<style lang="scss">
@use './styles/app.scss';
</style>

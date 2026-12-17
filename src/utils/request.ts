let BASE_URL = import.meta.env?.VITE_API_BASE_URL || 'http://localhost:8080'
// HBuilder may rewrite localhost during native debugging. Keep App test routing separate from H5.
// #ifdef APP-PLUS
BASE_URL = import.meta.env?.VITE_APP_API_BASE_URL || BASE_URL
// #endif

export interface ApiResult<T> {
  code: number
  msg: string
  data: T
}

interface RequestOptions {
  method?: 'GET' | 'POST'
  data?: Record<string, unknown>
}

let redirectingToLogin = false
function expireSession() {
  uni.removeStorageSync?.('lift.auth')
  uni.$emit?.('auth:expired')
  if (typeof getCurrentPages !== 'function') return
  const pages = getCurrentPages()
  if (pages[pages.length - 1]?.route === 'pages/login/login' || redirectingToLogin) return
  redirectingToLogin = true
  uni.reLaunch({
    url: '/pages/login/login',
    complete: () => {
      redirectingToLogin = false
    }
  })
}

export function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  return new Promise((resolve, reject) => {
    const isLogin = ['/api/auth/login', '/api/user/login'].includes(path)
    // An expired Bearer token would be rejected before the login controller runs.
    const token = isLogin ? null : uni.getStorageSync?.('lift.auth')?.accessToken
    uni.request({
      url: `${BASE_URL}${path}`,
      method: options.method ?? 'GET',
      data: options.data,
      header: token ? { Authorization: `Bearer ${token}` } : {},
      success: (response) => {
        if (response.statusCode === 401 && !isLogin) {
          expireSession()
        }
        if (response.statusCode < 200 || response.statusCode >= 300) {
          const body = response.data as Partial<ApiResult<unknown>>
          reject(new Error(body?.msg || `请求失败（${response.statusCode}）`))
          return
        }

        const result = response.data as ApiResult<T>
        if (result.code !== 200) {
          reject(new Error(result.msg || '请求失败'))
          return
        }
        resolve(result.data)
      },
      fail: (error) => {
        let message = error.errMsg || '网络连接失败'
        // Interview diagnostics expose only the host, never credentials, payloads or tokens.
        if (import.meta.env?.VITE_INTERVIEW_DIAGNOSTICS === 'true') {
          const host = BASE_URL.match(/^https?:\/\/(?:[^/@]+@)?([^/?#]+)/i)?.[1] || '未配置'
          message += `\n演示接口：${host}`
          console.warn('[Lift API 连接失败]', message)
        }
        reject(new Error(message))
      }
    })
  })
}

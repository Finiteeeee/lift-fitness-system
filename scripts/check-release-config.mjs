import { isIP } from 'node:net'
import { pathToFileURL } from 'node:url'
import { loadEnv } from 'vite'

function checkApiOrigin(name, value) {
  let url
  try {
    url = new URL(value)
  } catch {
    throw new Error(name + ' 必须配置为正式 HTTPS API 域名')
  }

  const host = url.hostname.replace(/\.$/, '')
  const temporary = /(?:^|\.)trycloudflare\.com$/.test(host)
  const local = !host.includes('.') || /\.(?:localhost|local|test|invalid|example)$/.test(host)
  if (
    url.protocol !== 'https:' ||
    value !== url.origin ||
    url.username ||
    url.password ||
    url.port ||
    url.pathname !== '/' ||
    url.search ||
    url.hash ||
    temporary ||
    local ||
    isIP(host)
  ) {
    throw new Error(name + ' 必须使用正式 HTTPS 域名，且只填写站点源')
  }
}

export function checkReleaseConfig(env) {
  checkApiOrigin('VITE_API_BASE_URL', env.VITE_API_BASE_URL)
  if (env.VITE_APP_API_BASE_URL) {
    checkApiOrigin('VITE_APP_API_BASE_URL', env.VITE_APP_API_BASE_URL)
  }
  if (env.VITE_INTERVIEW_DIAGNOSTICS === 'true') {
    throw new Error('请关闭 VITE_INTERVIEW_DIAGNOSTICS 后再构建发行包')
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    checkReleaseConfig(loadEnv('production', process.cwd()))
    console.log('发行 API 配置预检通过')
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}

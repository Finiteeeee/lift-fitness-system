// Check real API responses over time; a running connector alone does not prove public reachability.
export async function verifyInterviewConnection(
  baseUrl,
  {
    samples = 4,
    intervalMs = 10000,
    fetcher = fetch,
    pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  } = {}
) {
  for (let i = 0; i < samples; i++) {
    let response
    try {
      response = await fetcher(baseUrl + '/api/action/list', {
        signal: AbortSignal.timeout(10000),
        headers: { Connection: 'close' },
        cache: 'no-store'
      })
    } catch (cause) {
      throw Error('公网通道请求失败或超时，暂不生成预览码；请检查电脑网络及隧道日志', { cause })
    }
    if (!response.ok) throw Error(`公网通道检查失败：HTTP ${response.status}，请检查隧道日志`)
    const body = await response.json()
    if (body.code !== 200 || !Array.isArray(body.data) || body.data.length !== 48)
      throw Error('公网动作接口未返回预期的48个动作，暂不交付预览码')
    if (i < samples - 1) await pause(intervalMs)
  }
}

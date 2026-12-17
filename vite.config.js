import { defineConfig } from 'vite'
import uniModule from '@dcloudio/vite-plugin-uni'

export default defineConfig({
  plugins: [uniModule.default()],
  server: { host: '0.0.0.0' }
})

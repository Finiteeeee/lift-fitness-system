// Development-only SVG rasterization. Runtime pages use packaged PNG images on every target.
import { chromium } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

export const iconNames = ['home', 'plan', 'action', 'mine', 'arrow', 'search', 'bolt']
const paths = {
  home: '<path d="m3.5 10 8.5-7 8.5 7v9a2 2 0 0 1-2 2h-4.2v-6.5H9.7V21H5.5a2 2 0 0 1-2-2v-9Z"/>',
  plan: '<rect x="4" y="5" width="16" height="16" rx="3"/><path d="M8 3v4M16 3v4M4 10h16M8 14h3M8 17h7"/>',
  action: '<path d="M3 9v6M6 7v10M8 12h8M18 7v10M21 9v6"/>',
  mine: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-1.5a8 8 0 0 1 16 0V21H4Z"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  search: '<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.2 4.2"/>',
  bolt: '<path d="M13.2 2.8 5.6 13h5l-.5 8.2L18.4 11h-5.1l-.1-8.2Z"/>'
}
const colors = { accent: '#CCFF00', muted: '#A1A1AA', ink: '#000000' }
const output = fileURLToPath(new URL('../src/static/icons/', import.meta.url))
await mkdir(output, { recursive: true })
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 72, height: 72 } })
  for (const name of iconNames) {
    for (const [tone, color] of Object.entries(colors)) {
      const paint = name === 'bolt' ? `fill="${color}" stroke="none"` : `fill="none" stroke="${color}"`
      await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:72px;height:72px}</style><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" ${paint} stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`)
      await page.screenshot({ path: `${output}/${name}-${tone}.png`, omitBackground: true })
    }
  }
} finally {
  await browser.close()
}
console.log('Generated 21 packaged PNG icons.')

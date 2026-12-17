// Development-only rasterization. No inline SVG, external image host or image API at runtime.
import { chromium } from '@playwright/test'
import { readFile, mkdir } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
const groups={chest:[4],back:[12,9],legs:[10,11,8],shoulders:[2],arms:[1,5],core:[6,14]}
const src='assets/action-sources/', output='src/static/action-images/muscles/'
await mkdir(output,{recursive:true})
const url=async name=>'data:image/svg+xml;base64,'+Buffer.from(await readFile(src+name,'utf8')).toString('base64')
const front=await url('body-front.svg'),back=await url('body-back.svg')
const browser=await chromium.launch()
try {
 const page=await browser.newPage({viewport:{width:440,height:440},deviceScaleFactor:1})
 for(const [name,ids] of Object.entries(groups)) {
  const overlays=await Promise.all(ids.map(async id=>({id,url:await url('muscle-'+id+'.svg')})))
  const rear=new Set([5,8,9,11,12])
  await page.setContent(`<style>*{box-sizing:border-box}body{margin:0;background:#f4f5f2;display:flex;justify-content:center;padding-top:35px}section{position:relative;width:200px;height:362px;margin:0 6px}img{position:absolute;inset:0;width:200px;height:362px}.base{filter:grayscale(1);opacity:.65}.highlight{filter:hue-rotate(35deg) saturate(.9);opacity:.85}</style>${[false,true].map(isBack=>`<section><img class="base" src="${isBack?back:front}">${overlays.filter(item=>rear.has(item.id)===isBack).map(item=>`<img class="highlight" src="${item.url}">`).join('')}</section>`).join('')}`)
  await page.evaluate(()=>Promise.all(Array.from(document.images).map(img=>img.decode())))
  await page.screenshot({path:output+name+'.png'})
 }
} finally {await browser.close()}
execFileSync('python',['-c',"from pathlib import Path; from PIL import Image; [(Image.open(p).convert('RGB').quantize(colors=96).save(p,optimize=True)) for p in Path('src/static/action-images/muscles').glob('*.png')]"])
console.log('Rendered six local anatomical muscle maps')

#!/usr/bin/env node
/**
 * Renders scripts/icon-source.svg into the PNG sizes the home-screen app needs.
 *
 * Needs playwright-core and a local Chrome:  npm i -D playwright-core && node scripts/build-icons.mjs
 * The PNGs are committed, so this only has to run when the mark changes.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const rounded = await readFile(new URL('./icon-source.svg', import.meta.url), 'utf8');
const maskableSvg = await readFile(new URL('./icon-maskable-source.svg', import.meta.url), 'utf8');
const out = (name) => new URL(`../public/icons/${name}`, import.meta.url);

const page = (size, maskable) =>
  `<!doctype html><html><body style="margin:0"><div style="width:${size}px;height:${size}px">${
    maskable ? maskableSvg : rounded
  }</div></body></html>`;

const browser = await chromium.launch({ channel: 'chrome' });
for (const [name, size, maskable] of [
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['icon-maskable-512.png', 512, true],
  ['apple-touch-icon.png', 180, false],
]) {
  const tab = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  await tab.setContent(page(size, maskable));
  // The SVG is authored at 512; the wrapper scales it to the size being written.
  await tab.addStyleTag({ content: 'svg{width:100%;height:100%;display:block}' });
  await writeFile(out(name), await tab.screenshot({ omitBackground: !maskable }));
  await tab.close();
  console.log(`public/icons/${name}`);
}
await browser.close();

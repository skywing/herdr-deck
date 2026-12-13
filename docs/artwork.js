const { chromium } = require('playwright-core')
const { pathToFileURL } = require('node:url')
const { pages } = require('../src/catalog')
const assert = require('node:assert/strict')

async function capture() {
  const browser = await chromium.launch({ headless: true })
  try {
    const tab = await browser.newPage({ viewport: { width: 1000, height: 950 }, deviceScaleFactor: 2 })
    await tab.goto(pathToFileURL('herdr-deck.html').href)
    const buttons = tab.locator('nav button')
    assert.equal(await buttons.count(), pages.length)
    for (const [i, page] of pages.entries()) {
      await buttons.nth(i).click()
      assert.ok((await tab.locator('nav .active').innerText()).includes(page.name))
      assert.equal(await tab.locator('section button').count(), page.keys.length)
      const slug = page.name.toLowerCase().replaceAll(' ', '-')
      await tab.locator('main').screenshot({ path: 'docs/' + slug + '.png' })
    }
  } finally {
    await browser.close()
  }
}

capture().catch((error) => {
  console.error(error)
  process.exitCode = 1
})

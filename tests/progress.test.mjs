import test from "node:test"
import assert from "node:assert/strict"
import { parseProgress, readProgress, readPagerCenter, formatProgress } from "../src/progress.mjs"

test("只读取有效的全书进度，章节字数为零或异常时不会计算百分比", () => {
  assert.equal(parseProgress("当前已读到 12.5%"), 12.5)
  assert.equal(parseProgress("读到 0%"), 0)
  assert.equal(parseProgress("读到 150%"), 100)
  assert.equal(parseProgress("推荐值 74%"), null)
  assert.equal(parseProgress("读到 NaN%"), null)
  assert.equal(parseProgress("读到 " + "9".repeat(400) + "%"), null)
  const doc = { querySelector: () => null, querySelectorAll: () => [] }
  assert.equal(readProgress(doc), null)
  assert.equal(formatProgress(NaN), "--")
})

test("优先选择当前章节进度并回退到笔记", () => {
  const doc = {
    querySelector: () => ({ textContent: "读到 21%" }),
    querySelectorAll: () => [{ textContent: "读到 80%" }]
  }
  assert.equal(readProgress(doc), 21)
  doc.querySelector = () => ({ textContent: null })
  assert.equal(readProgress(doc), 80)
})

test("异常和隐藏的翻页按钮不会导致 NaN 或除零", () => {
  const button = (rect, style = {}) => ({ getBoundingClientRect: () => rect, style })
  const good = button({ top: 80, width: 20, height: 40 })
  const bad = button({ top: NaN, width: 20, height: 0 })
  const hidden = button({ top: 0, width: 20, height: 20 }, { display: "none" })
  const doc = { querySelectorAll: () => [bad, hidden, good, {}] }
  assert.equal(readPagerCenter(doc, (node) => node.style), 100)
  doc.querySelectorAll = () => [bad, hidden]
  assert.equal(readPagerCenter(doc, (node) => node.style), null)
})

test("双栏和滚屏切换时重新定位，零页数据不会被当作进度", () => {
  let buttons = [{ getBoundingClientRect: () => ({ top: 60, width: 20, height: 40 }) }]
  const doc = { querySelector: () => ({ textContent: "第 0 / 0 页" }), querySelectorAll: (selector) =>
    selector === ".renderTarget_pager_button" ? buttons : [{ textContent: "第 0 / 0 页" }] }
  const style = () => ({})
  assert.equal(readPagerCenter(doc, style), 80)
  assert.equal(readProgress(doc), null)
  buttons = []
  assert.equal(readPagerCenter(doc, style), null)
  buttons = [{ getBoundingClientRect: () => ({ top: 120, width: 20, height: 20 }) }]
  assert.equal(readPagerCenter(doc, style), 130)
})

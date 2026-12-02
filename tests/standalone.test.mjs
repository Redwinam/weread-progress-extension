import test from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { runInNewContext } from "node:vm"
import { formatProgress, readPagerCenter } from "../src/progress.mjs"

for (const [file, key] of [["arc-boost.js", "__WR_READING_PROGRESS_BOOST__"], ["main.js", "__WR_READING_PROGRESS_USERSCRIPT__"]]) {
  test(`${file} 重复注入和卸载时清理等待中的启动监听`, async () => {
    const source = await readFile(new URL(`../${file}`, import.meta.url), "utf8")
    const target = () => ({
      listeners: new Map(),
      addEventListener(type, fn) { this.listeners.set(type, fn) },
      removeEventListener(type, fn) { if (this.listeners.get(type) === fn) this.listeners.delete(type) }
    })
    const document = { ...target(), readyState: "loading" }
    const window = target()
    const context = { window, document }
    runInNewContext(source, context)
    const first = window[key]
    assert.equal(document.listeners.size, 1)
    runInNewContext(source, context)
    assert.notEqual(window[key], first)
    assert.equal(document.listeners.size, 1)
    assert.equal(window.listeners.size, 1)
    window.listeners.get("pagehide")({ persisted: false })
    assert.equal(document.listeners.size, 0)
    assert.equal(window.listeners.size, 0)
    assert.equal(window[key], undefined)
  })
}

test("无刷新切章及双栏、滚屏切换复用挂件并更新内容和位置", async () => {
  const source = await readFile(new URL("../src/standalone/widget.mjs", import.meta.url), "utf8")
  const createWidget = runInNewContext(source.replace("export function", "function") + "\ncreateWidget", { formatProgress, readPagerCenter })
  const elements = new Map()
  let chapter = "第一章", buttons = [{ getBoundingClientRect: () => ({ top: 80, width: 20, height: 40 }) }]
  const doc = {
    getElementById: (id) => elements.get(id),
    querySelector: (selector) => selector.includes("title_text") ? { textContent: chapter } : null,
    querySelectorAll: () => buttons,
    createElement() {
      const properties = new Map(), nodes = { ".wrp-value": {}, ".wrp-chapter": {} }
      return {
        style: { setProperty: (key, value) => properties.set(key, value), removeProperty: (key) => properties.delete(key) },
        properties, nodes, classList: { add() {}, remove() {} },
        addEventListener() {}, setAttribute() {}, querySelector: (selector) => nodes[selector],
        getBoundingClientRect: () => ({ height: 40 }),
        remove() { this.isConnected = false; elements.delete(this.id) }
      }
    }
  }
  doc.head = doc.body = { appendChild(element) { element.isConnected = true; elements.set(element.id, element) } }
  const win = { innerHeight: 800, getComputedStyle: () => ({}) }
  const widget = createWidget(doc, win, "boost", "", () => {})
  widget.render(12)
  const root = elements.get(widget.id)
  assert.equal(root.nodes[".wrp-chapter"].textContent, "第一章")
  assert.equal(root.properties.get("--wrp-bottom"), "680px")
  chapter = "第二章"
  buttons = []
  widget.render(12)
  widget.render(12)
  assert.equal(elements.get(widget.id), root)
  assert.equal(root.nodes[".wrp-chapter"].textContent, "第二章")
  assert.equal(root.properties.has("--wrp-bottom"), false)
  widget.render(13)
  assert.equal(root.nodes[".wrp-value"].textContent, "13%")
  widget.destroy()
  assert.equal(elements.size, 0)
})

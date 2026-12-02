import test from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { runInNewContext } from "node:vm"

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

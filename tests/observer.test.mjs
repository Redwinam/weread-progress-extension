import test from "node:test"
import assert from "node:assert/strict"
import { observeReader } from "../src/observer.mjs"

function fixture() {
  let next = 1
  const frames = new Map(), timers = new Map(), intervals = new Map()
  const target = () => ({
    listeners: new Map(),
    addEventListener(type, fn) { this.listeners.set(type, fn) },
    removeEventListener(type, fn) { if (this.listeners.get(type) === fn) this.listeners.delete(type) }
  })
  const doc = { ...target(), documentElement: {}, hidden: false }
  const win = { ...target(),
    requestAnimationFrame(fn) { const id = next++; frames.set(id, fn); return id },
    cancelAnimationFrame(id) { frames.delete(id) },
    setTimeout(fn, delay) { const id = next++; timers.set(id, { fn, delay }); return id },
    clearTimeout(id) { timers.delete(id) },
    setInterval(fn) { const id = next++; intervals.set(id, fn); return id },
    clearInterval(id) { intervals.delete(id) },
    MutationObserver: class { constructor(fn) { this.callback = fn; win.observer = this } observe() {} disconnect() { this.disconnected = true } }
  }
  const flush = () => { const pending = [...frames.values()]; frames.clear(); pending.forEach((fn) => fn()) }
  return { win, doc, frames, timers, intervals, flush }
}

test("高频切章事件合并刷新并替换延时任务，销毁释放所有资源", () => {
  const f = fixture()
  let count = 0
  const observer = observeReader(f.win, f.doc, () => count++, (target) => target.own)
  f.win.observer.callback([{ target: { own: true } }])
  assert.equal(f.frames.size, 1)
  f.flush()
  assert.equal(count, 1)
  f.win.observer.callback([{ target: { own: false } }])
  for (let i = 0; i < 20; i++) observer.followUp()
  assert.equal(f.frames.size, 1)
  assert.equal(f.timers.size, 4)
  assert.equal(f.intervals.size, 1)
  f.flush()
  assert.equal(count, 2)
  observer.destroy()
  observer.destroy()
  assert.equal(f.win.observer.disconnected, true)
  assert.equal(f.timers.size + f.frames.size + f.intervals.size, 0)
  assert.equal(f.win.listeners.size + f.doc.listeners.size, 0)
  observer.followUp()
  assert.equal(f.frames.size, 0)
})

test("持续 DOM 变更按时间节流并在销毁时取消尾随刷新", () => {
  const f = fixture()
  let count = 0
  const observer = observeReader(f.win, f.doc, () => count++)
  f.flush()
  for (let i = 0; i < 1000; i++) f.win.observer.callback([{ target: {} }])
  assert.equal(f.timers.size, 1)
  assert.equal(f.frames.size, 0)
  const [id, timer] = [...f.timers][0]
  assert.equal(timer.delay, 100)
  f.timers.delete(id)
  timer.fn()
  f.flush()
  assert.equal(count, 2)
  f.win.observer.callback([{ target: {} }])
  observer.destroy()
  assert.equal(f.timers.size, 0)
  timer.fn()
  f.flush()
  assert.equal(count, 2)
})

test("页面卸载清理，往返缓存保留监听", () => {
  const f = fixture()
  observeReader(f.win, f.doc, () => {})
  const pagehide = f.win.listeners.get("pagehide")
  pagehide({ persisted: true })
  assert.equal(f.intervals.size, 1)
  pagehide({ persisted: false })
  assert.equal(f.intervals.size, 0)
  assert.equal(f.win.observer.disconnected, true)
})

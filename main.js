// ==UserScript==
// @name         Weread-Progress-Show
// @namespace    https://github.com/ralix/Weread-Progress-Show
// @version      2.1.1
// @description  在微信读书网页版底部居中显示阅读进度条
// @match        https://weread.qq.com/web/reader*
// @grant        GM_addStyle
// @run-at       document-idle
// ==/UserScript==
// 由 scripts/build-standalone.mjs 生成，请编辑 src/ 中的源码。
(function () {
"use strict";
function parseProgress(text) {
  if (typeof text !== "string") return null
  const match = text.match(/(?:当前)?(?:已)?读到\s*(\d+(?:\.\d+)?)\s*%/)
  if (!match) return null
  const value = Number(match[1])
  return Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : null }
function readProgress(doc) {
  const selected = doc.querySelector(
    ".readerCatalog_list_item_selected .readerCatalog_list_item_meta_progress"
  )
  const value = parseProgress(selected?.textContent)
  if (value !== null) return value
  for (const selector of [
    ".wr_reader_note_panel_header_cell_info_info",
    '.readerCatalog [class*="progress"], .readerNotePanel [class*="info"]'
  ]) {
    for (const node of doc.querySelectorAll(selector)) {
      const progress = parseProgress(node?.textContent)
      if (progress !== null) return progress     }   }
  return null }
function formatProgress(value) {
  if (!Number.isFinite(value)) return "--"
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, "") }
function readPagerCenter(doc, getStyle) {
  const centers = Array.from(doc.querySelectorAll(".renderTarget_pager_button"))
    .map((button) => {
      if (typeof button?.getBoundingClientRect !== "function") return null
      const rect = button.getBoundingClientRect()
      const style = getStyle(button)
      if (!rect || !style || !Number.isFinite(rect.top) ||
          !Number.isFinite(rect.height) || !Number.isFinite(rect.width) ||
          rect.width <= 0 || rect.height <= 0 ||
          style.display === "none" || style.visibility === "hidden") return null
      const center = rect.top + rect.height / 2
      return Number.isFinite(center) ? center : null     }).filter((center) => center !== null)
  if (!centers.length) return null
  const center = centers.reduce((mean, value) => mean + value / centers.length, 0)
  return Number.isFinite(center) ? center : null }

function observeReader(win, doc, refresh, isOwnMutation = () => false) {
  let stopped = false
  let frame = null
  let mutationTimer = null
  let timers = []
  const cleanups = []
  const queue = () => {
    if (stopped || frame !== null) return
    frame = win.requestAnimationFrame(() => {
      frame = null
      if (!stopped) refresh()     })   }
  const followUp = () => {
    if (stopped) return
    timers.forEach((timer) => win.clearTimeout(timer))
    timers = []
    queue()
    for (const delay of [120, 520, 1400]) {
      const timer = win.setTimeout(() => {
        timers = timers.filter((item) => item !== timer)
        queue()       }, delay)
      timers.push(timer)     }   }
  const on = (target, type, listener, options) => {
    target.addEventListener(type, listener, options)
    cleanups.push(() => target.removeEventListener(type, listener, options))   }
  const observer = new win.MutationObserver((mutations) => {
    if (stopped || mutationTimer !== null || !mutations.some((mutation) => !isOwnMutation(mutation.target))) return
    mutationTimer = win.setTimeout(() => {
      mutationTimer = null
      queue()     }, 100)   })
  if (doc.documentElement) observer.observe(doc.documentElement, {
    subtree: true, childList: true, characterData: true,
    attributes: true, attributeFilter: ["class"]   })
  on(doc, "click", followUp, true)
  on(doc, "keyup", followUp, true)
  on(doc, "visibilitychange", () => { if (!doc.hidden) followUp() })
  on(win, "scroll", queue, { passive: true })
  on(win, "resize", followUp, { passive: true })
  on(win, "hashchange", followUp)
  on(win, "popstate", followUp)
  const interval = win.setInterval(queue, 3000)
  const destroy = () => {
    if (stopped) return
    stopped = true
    observer.disconnect()
    win.clearInterval(interval)
    if (mutationTimer !== null) win.clearTimeout(mutationTimer)
    timers.forEach((timer) => win.clearTimeout(timer))
    if (frame !== null) win.cancelAnimationFrame(frame)
    cleanups.forEach((cleanup) => cleanup())   }
  on(win, "pagehide", (event) => { if (!event.persisted) destroy() })
  queue()
  return { queue, followUp, destroy } }

function createWidget(doc, win, kind, css, followUp) {
  const boost = kind === "boost"
  const id = boost ? "wr-boost-reading-progress" : "wr-progress-pill"
  const styleId = id + "-style"
  let lastProgress = null
  let root = null
  const remove = () => { doc.getElementById(id)?.remove(); root = null }
  doc.getElementById(styleId)?.remove()
  const style = doc.createElement("style")
  style.id = styleId
  style.textContent = css
  ;(doc.head || doc.documentElement).appendChild(style)
  function ensureRoot() {
    if (root?.isConnected) return root
    remove()
    if (!doc.body) return null
    root = doc.createElement("button")
    root.id = id
    root.type = "button"
    root.innerHTML = boost
      ? '<span class="wrp-topline"><span class="wrp-label">全书进度</span><span class="wrp-chapter"></span><strong class="wrp-value">--%</strong></span><span class="wrp-track" aria-hidden="true"><span class="wrp-fill"></span></span>'
      : '<span class="wrp-track"><span class="wrp-fill"></span></span><span class="wrp-value">…</span>'
    root.addEventListener("click", () => {
      doc.querySelector(".readerControls_item.catalog")?.click()
      followUp()     })
    doc.body.appendChild(root)
    return root   }
  function render(progress) {
    const element = ensureRoot()
    if (!element) return
    const chapter = (doc.querySelector(".readerCatalog_list_item_selected .readerCatalog_list_item_title_text")?.textContent ||
      doc.querySelector(".renderTargetPageInfo_header_chapterTitle")?.textContent || "当前章节").trim()
    const value = formatProgress(progress)
    element.style.setProperty("--wrp-progress", progress + "%")
    element.title = chapter + " · 已读 " + value + "%（点击打开目录）"
    element.setAttribute("aria-label", "全书阅读进度 " + value + "%，" + chapter + "，点击打开目录")
    const valueNode = element.querySelector(".wrp-value")
    const chapterNode = element.querySelector(".wrp-chapter")
    if (valueNode && valueNode.textContent !== value + "%") valueNode.textContent = value + "%"
    if (chapterNode && chapterNode.textContent !== chapter) chapterNode.textContent = chapter
    if (boost) {
      const center = readPagerCenter(doc, win.getComputedStyle.bind(win))
      const height = element.getBoundingClientRect().height
      if (center !== null && Number.isFinite(height) && Number.isFinite(win.innerHeight)) {
        element.style.setProperty("--wrp-bottom", Math.max(18, Math.round(win.innerHeight - center - height / 2)) + "px")       } else element.style.removeProperty("--wrp-bottom")
      if (lastProgress !== null && lastProgress !== progress) {
        element.classList.remove("wrp-changed")
        void element.offsetWidth
        element.classList.add("wrp-changed")       }
      element.classList.add("wrp-visible")     }
    lastProgress = progress   }
  return { render, remove, destroy() { remove(); style.remove() }, id } }

function startStandalone(win, doc, kind, css) {
  const key = kind === "boost" ? "__WR_READING_PROGRESS_BOOST__" : "__WR_READING_PROGRESS_USERSCRIPT__"
  win[key]?.destroy()
  let observer = null
  let widget = null
  let stopped = false
  const ready = () => {
    if (stopped || observer) return
    widget = createWidget(doc, win, kind, css, () => observer?.followUp())
    const refresh = () => {
      if (win.location.hostname !== "weread.qq.com" || !win.location.pathname.startsWith("/web/reader")) {
        widget.remove()
        return       }
      const progress = readProgress(doc)
      if (progress === null) widget.remove()
      else widget.render(progress)     }
    observer = observeReader(win, doc, refresh, (target) => {
      const element = target.nodeType === 1 ? target : target.parentElement
      return Boolean(element?.closest?.("#" + widget.id))     })   }
  const destroy = () => {
    if (stopped) return
    stopped = true
    doc.removeEventListener("DOMContentLoaded", ready)
    win.removeEventListener("pagehide", onPageHide)
    observer?.destroy()
    widget?.destroy()
    if (win[key]?.destroy === destroy) delete win[key]   }
  const onPageHide = (event) => { if (!event.persisted) destroy() }
  win[key] = { destroy, refresh: () => observer?.followUp() }
  win.addEventListener("pagehide", onPageHide)
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", ready, { once: true })
  else ready() }

startStandalone(window, document, "userscript", "#wr-progress-pill { --wrp-progress: 0%; position: fixed; left: 50%; bottom: 20px; transform: translateX(-50%); z-index: 99999; display: flex; align-items: center; gap: 10px; padding: 7px 14px; border-radius: 999px; background: rgba(255,255,255,.72); border: 1px solid rgba(0,0,0,.06); box-shadow: 0 4px 16px rgba(0,0,0,.08); backdrop-filter: blur(12px) saturate(1.4); font-family: -apple-system, \"PingFang SC\", \"Helvetica Neue\", sans-serif; cursor: pointer; opacity: .55; transition: opacity .3s, transform .3s; }\n#wr-progress-pill:hover { opacity: 1; transform: translateX(-50%) translateY(-2px); }\nbody[data-theme=\"dark\"] #wr-progress-pill { background: rgba(30,30,32,.72); border-color: rgba(255,255,255,.08); }\n#wr-progress-pill .wrp-track { width: 140px; height: 6px; border-radius: 999px; background: rgba(128,128,128,.25); overflow: hidden; }\n#wr-progress-pill .wrp-fill { display: block; height: 100%; width: var(--wrp-progress); border-radius: inherit; background: linear-gradient(90deg,#07c160,#00b8d4); transition: width .4s; }\n#wr-progress-pill .wrp-value { font-size: 12px; font-weight: 600; color: rgba(0,0,0,.75); font-variant-numeric: tabular-nums; min-width: 3.2em; text-align: right; }\nbody[data-theme=\"dark\"] #wr-progress-pill .wrp-value { color: rgba(255,255,255,.85); }\n");
})();

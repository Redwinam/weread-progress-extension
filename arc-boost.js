// Arc Boost：将本文件全部内容粘贴到 JavaScript 编辑器。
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

startStandalone(window, document, "boost", "    #wr-boost-reading-progress {\n      --wrp-progress: 0%;\n      --wrp-surface: rgba(255, 255, 255, .82);\n      --wrp-border: rgba(28, 35, 43, .09);\n      --wrp-text: #202832;\n      --wrp-muted: #7c858f;\n      --wrp-track: rgba(32, 40, 50, .10);\n      --wrp-accent: #5d646e;\n\n      position: fixed;\n      z-index: 2147483646;\n      left: 50%;\n      bottom: var(--wrp-bottom, max(18px, env(safe-area-inset-bottom)));\n      display: block;\n      width: clamp(270px, 30vw, 390px);\n      min-height: 47px;\n      box-sizing: border-box;\n      padding: 4px 14px 11px;\n      overflow: hidden;\n      color: var(--wrp-text);\n      background: var(--wrp-surface);\n      border: 1px solid var(--wrp-border);\n      border-radius: 15px;\n      box-shadow:\n        0 12px 34px rgba(25, 31, 39, .13),\n        0 2px 8px rgba(25, 31, 39, .05),\n        inset 0 1px 0 rgba(255, 255, 255, .45);\n      backdrop-filter: blur(18px) saturate(145%);\n      -webkit-backdrop-filter: blur(18px) saturate(145%);\n      appearance: none;\n      -webkit-appearance: none;\n      outline: none;\n      cursor: pointer;\n      user-select: none;\n      -webkit-user-select: none;\n      font-family: -apple-system, BlinkMacSystemFont, \"Segoe UI\", \"PingFang SC\",\n        \"Hiragino Sans GB\", \"Microsoft YaHei\", sans-serif;\n      font-variant-numeric: tabular-nums;\n      text-align: left;\n      opacity: 0;\n      transform: translateX(-50%) translateY(8px);\n      transition:\n        opacity 220ms ease,\n        transform 280ms cubic-bezier(.2, .8, .2, 1),\n        box-shadow 220ms ease,\n        background-color 220ms ease;\n    }\n\n    #wr-boost-reading-progress.wrp-visible {\n      opacity: .88;\n      transform: translateX(-50%) translateY(0);\n    }\n\n    #wr-boost-reading-progress.wrp-visible:hover,\n    #wr-boost-reading-progress.wrp-visible:focus-visible {\n      opacity: 1;\n      transform: translateX(-50%) translateY(-2px);\n      box-shadow:\n        0 16px 42px rgba(25, 31, 39, .17),\n        0 3px 10px rgba(25, 31, 39, .07),\n        inset 0 1px 0 rgba(255, 255, 255, .5);\n    }\n\n    #wr-boost-reading-progress .wrp-topline {\n      display: flex;\n      align-items: center;\n      min-width: 0;\n      height: 20px;\n      line-height: 20px;\n    }\n\n    #wr-boost-reading-progress .wrp-label {\n      flex: 0 0 auto;\n      margin-right: 8px;\n      color: var(--wrp-text);\n      font-size: 12px;\n      font-weight: 620;\n      letter-spacing: .01em;\n    }\n\n    #wr-boost-reading-progress .wrp-chapter {\n      min-width: 0;\n      flex: 1 1 auto;\n      overflow: hidden;\n      color: var(--wrp-muted);\n      font-size: 11px;\n      font-weight: 450;\n      white-space: nowrap;\n      text-overflow: ellipsis;\n    }\n\n    #wr-boost-reading-progress .wrp-value {\n      flex: 0 0 auto;\n      min-width: 42px;\n      margin-left: 10px;\n      color: var(--wrp-text);\n      font-size: 13px;\n      font-weight: 680;\n      letter-spacing: -.01em;\n      text-align: right;\n    }\n\n    #wr-boost-reading-progress .wrp-track {\n      position: absolute;\n      right: 14px;\n      bottom: 8px;\n      left: 14px;\n      height: 4px;\n      overflow: hidden;\n      background: var(--wrp-track);\n      border-radius: 999px;\n    }\n\n    #wr-boost-reading-progress .wrp-fill {\n      display: block;\n      width: var(--wrp-progress);\n      height: 100%;\n      background: var(--wrp-accent);\n      border-radius: inherit;\n      box-shadow: 0 0 7px rgba(93, 100, 110, .22);\n      transition: width 420ms cubic-bezier(.2, .8, .2, 1);\n    }\n\n    #wr-boost-reading-progress.wrp-changed .wrp-value {\n      animation: wrp-boost-value-pop 320ms cubic-bezier(.2, .8, .2, 1);\n    }\n\n    body.wr_darkTheme #wr-boost-reading-progress,\n    body.wr_reader_darkTheme #wr-boost-reading-progress,\n    body[class*=\"darkTheme\"] #wr-boost-reading-progress {\n      --wrp-surface: rgba(31, 35, 41, .82);\n      --wrp-border: rgba(255, 255, 255, .10);\n      --wrp-text: rgba(255, 255, 255, .92);\n      --wrp-muted: rgba(255, 255, 255, .53);\n      --wrp-track: rgba(255, 255, 255, .12);\n      --wrp-accent: #858c96;\n      box-shadow:\n        0 14px 38px rgba(0, 0, 0, .32),\n        0 2px 8px rgba(0, 0, 0, .18),\n        inset 0 1px 0 rgba(255, 255, 255, .06);\n    }\n\n    @keyframes wrp-boost-value-pop {\n      0% { opacity: .45; transform: translateY(2px); }\n      100% { opacity: 1; transform: translateY(0); }\n    }\n\n    @media (max-width: 700px) {\n      #wr-boost-reading-progress {\n        bottom: max(12px, env(safe-area-inset-bottom));\n        width: min(84vw, 340px);\n      }\n    }\n\n    @media (prefers-reduced-motion: reduce) {\n      #wr-boost-reading-progress,\n      #wr-boost-reading-progress .wrp-fill {\n        transition-duration: .01ms !important;\n      }\n\n      #wr-boost-reading-progress.wrp-changed .wrp-value {\n        animation: none;\n      }\n    }\n");
})();

export function createWidget(doc, win, kind, css, followUp) {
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
      followUp()
    })
    doc.body.appendChild(root)
    return root
  }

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
        element.style.setProperty("--wrp-bottom", Math.max(18, Math.round(win.innerHeight - center - height / 2)) + "px")
      } else element.style.removeProperty("--wrp-bottom")
      if (lastProgress !== null && lastProgress !== progress) {
        element.classList.remove("wrp-changed")
        void element.offsetWidth
        element.classList.add("wrp-changed")
      }
      element.classList.add("wrp-visible")
    }
    lastProgress = progress
  }
  return { render, remove, destroy() { remove(); style.remove() }, id }
}

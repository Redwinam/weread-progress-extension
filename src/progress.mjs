// 只读取明确标记为“读到”的全书进度，不按页码或章节字数猜测。
export function parseProgress(text) {
  if (typeof text !== "string") return null
  const match = text.match(/(?:当前)?(?:已)?读到\s*(\d+(?:\.\d+)?)\s*%/)
  if (!match) return null
  const value = Number(match[1])
  return Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : null
}

export function readProgress(doc) {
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
      if (progress !== null) return progress
    }
  }
  return null
}

export function formatProgress(value) {
  if (!Number.isFinite(value)) return "--"
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, "")
}

export function readPagerCenter(doc, getStyle) {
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
      return Number.isFinite(center) ? center : null
    }).filter((center) => center !== null)
  if (!centers.length) return null
  const center = centers.reduce((mean, value) => mean + value / centers.length, 0)
  return Number.isFinite(center) ? center : null
}

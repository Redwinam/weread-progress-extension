export function startStandalone(win, doc, kind, css) {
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
        return
      }
      const progress = readProgress(doc)
      if (progress === null) widget.remove()
      else widget.render(progress)
    }
    observer = observeReader(win, doc, refresh, (target) => {
      const element = target.nodeType === 1 ? target : target.parentElement
      return Boolean(element?.closest?.("#" + widget.id))
    })
  }
  const destroy = () => {
    if (stopped) return
    stopped = true
    doc.removeEventListener("DOMContentLoaded", ready)
    win.removeEventListener("pagehide", onPageHide)
    observer?.destroy()
    widget?.destroy()
    if (win[key]?.destroy === destroy) delete win[key]
  }
  const onPageHide = (event) => { if (!event.persisted) destroy() }
  win[key] = { destroy, refresh: () => observer?.followUp() }
  win.addEventListener("pagehide", onPageHide)
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", ready, { once: true })
  else ready()
}

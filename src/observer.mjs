// 合并刷新请求，替换旧的延时任务，并在销毁时释放所有资源。
export function observeReader(win, doc, refresh, isOwnMutation = () => false) {
  let stopped = false
  let frame = null
  let mutationTimer = null
  let timers = []
  const cleanups = []
  const queue = () => {
    if (stopped || frame !== null) return
    frame = win.requestAnimationFrame(() => {
      frame = null
      if (!stopped) refresh()
    })
  }
  const followUp = () => {
    if (stopped) return
    timers.forEach((timer) => win.clearTimeout(timer))
    timers = []
    queue()
    for (const delay of [120, 520, 1400]) {
      const timer = win.setTimeout(() => {
        timers = timers.filter((item) => item !== timer)
        queue()
      }, delay)
      timers.push(timer)
    }
  }
  const on = (target, type, listener, options) => {
    target.addEventListener(type, listener, options)
    cleanups.push(() => target.removeEventListener(type, listener, options))
  }
  const observer = new win.MutationObserver((mutations) => {
    if (stopped || mutationTimer !== null || !mutations.some((mutation) => !isOwnMutation(mutation.target))) return
    mutationTimer = win.setTimeout(() => {
      mutationTimer = null
      queue()
    }, 100)
  })
  if (doc.documentElement) observer.observe(doc.documentElement, {
    subtree: true, childList: true, characterData: true,
    attributes: true, attributeFilter: ["class"]
  })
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
    cleanups.forEach((cleanup) => cleanup())
  }
  on(win, "pagehide", (event) => { if (!event.persisted) destroy() })
  queue()
  return { queue, followUp, destroy }
}

import type { CSSProperties } from "react"
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import type { PlasmoCSConfig, PlasmoGetStyle } from "plasmo"

import cssText from "data-text:~/contents/weread-progress.css"
import { formatProgress, readPagerCenter, readProgress } from "../src/progress.mjs"
import { observeReader } from "../src/observer.mjs"

export const config: PlasmoCSConfig = {
  matches: ["https://weread.qq.com/web/reader*"],
  run_at: "document_idle"
}

export const getStyle: PlasmoGetStyle = () => {
  const style = document.createElement("style")
  style.textContent = cssText
  return style
}

type ReaderState = { progress: number; dark: boolean }
type ProgressStyle = CSSProperties & { "--wrp-bottom": string; "--wrp-progress": string }

function ProgressOverlay() {
  const [reader, setReader] = useState<ReaderState | null>(null)
  const [bottom, setBottom] = useState<number | null>(null)
  const rootRef = useRef<HTMLButtonElement>(null)
  const followUpRef = useRef<() => void>(() => {})

  const updatePosition = useCallback(() => {
    const root = rootRef.current
    const center = readPagerCenter(document, getComputedStyle)
    if (!root || center === null) {
      setBottom(null)
      return
    }
    const height = root.getBoundingClientRect().height
    if (!Number.isFinite(height) || !Number.isFinite(window.innerHeight)) {
      setBottom(null)
      return
    }
    const next = Math.max(18, Math.round(window.innerHeight - center - height / 2))
    setBottom((current) => current === next ? current : next)
  }, [])

  const refresh = useCallback(() => {
    const progress = readProgress(document)
    if (progress !== null) {
      const dark = /darkTheme/i.test(document.body?.className || "")
      setReader((current) => current?.progress === progress && current.dark === dark
        ? current : { progress, dark })
    } else {
      setReader(null)
    }
    updatePosition()
  }, [updatePosition])

  useLayoutEffect(() => {
    if (reader) updatePosition()
  }, [reader, updatePosition])

  useEffect(() => {
    const observer = observeReader(window, document, refresh)
    followUpRef.current = observer.followUp
    return () => {
      followUpRef.current = () => {}
      observer.destroy()
    }
  }, [refresh])

  if (!reader) return null
  const displayValue = formatProgress(reader.progress)
  const style: ProgressStyle = {
    "--wrp-bottom": `${bottom ?? 18}px`,
    "--wrp-progress": `${reader.progress}%`
  }
  const openCatalog = () => {
    document.querySelector<HTMLElement>(".readerControls_item.catalog")?.click()
    followUpRef.current()
  }
  return (
    <button
      ref={rootRef}
      type="button"
      className="wrp-root"
      data-theme={reader.dark ? "dark" : "light"}
      data-position-ready={bottom === null ? "false" : "true"}
      style={style}
      title={`全书进度 ${displayValue}%（点击打开目录）`}
      aria-label={`全书阅读进度 ${displayValue}%，点击打开目录`}
      onClick={openCatalog}>
      <span className="wrp-track" aria-hidden="true">
        <span className="wrp-fill" />
      </span>
      <strong className="wrp-value">{displayValue}%</strong>
    </button>
  )
}

export default ProgressOverlay

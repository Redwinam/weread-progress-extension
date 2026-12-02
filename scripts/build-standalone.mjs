import { readFile, writeFile } from "node:fs/promises"

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8")
const modules = await Promise.all([
  "src/progress.mjs", "src/observer.mjs", "src/standalone/widget.mjs", "src/standalone/entry.mjs"
].map(read))
const shared = modules.map((source) => source.replace(/^export /gm, "").replace(/^\s*\/\/.*\n/gm, "").replace(/^\s*\n/gm, "").replace(/\n(?=\s*})/g, " ")).join("\n")
const userscript = `// ==UserScript==
// @name         Weread-Progress-Show
// @namespace    https://github.com/ralix/Weread-Progress-Show
// @version      2.1.1
// @description  在微信读书网页版底部居中显示阅读进度条
// @match        https://weread.qq.com/web/reader*
// @grant        GM_addStyle
// @run-at       document-idle
// ==/UserScript==`
for (const [output, kind, cssPath, header] of [
  ["arc-boost.js", "boost", "src/standalone.css", "// Arc Boost：将本文件全部内容粘贴到 JavaScript 编辑器。"],
  ["main.js", "userscript", "src/standalone/userscript.css", userscript]
]) {
  const css = await read(cssPath)
  const result = `${header}\n// 由 scripts/build-standalone.mjs 生成，请编辑 src/ 中的源码。\n(function () {\n"use strict";\n${shared}\nstartStandalone(window, document, ${JSON.stringify(kind)}, ${JSON.stringify(css)});\n})();\n`
  await writeFile(new URL(`../${output}`, import.meta.url), result)
}

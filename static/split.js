import { setupDrop, downloadBlob } from "./common.js"

document.addEventListener("DOMContentLoaded", () => {
  const drop = document.getElementById("drop")
  const input = document.getElementById("file")
  const list = document.getElementById("list")
  const status = document.getElementById("status")
  const splitBtn = document.getElementById("splitBtn")
  const valueInput = document.getElementById("value")
  const valueLabel = document.getElementById("valueLabel")
  const hint = document.getElementById("hint")
  const mode = document.getElementById("mode")

  if (!splitBtn) return

  let files = []

  setupDrop(drop, input, selected => {
    if (selected[0]) files = [selected[0]]
    render()
  })

  function clearAll() {
    files = []
    valueInput.value = ""
    render()
  }

  window.clearAll = clearAll

  function render() {
    list.innerHTML = ""
    if (files.length) {
      const f = files[0]
      list.innerHTML = `
        <li>
          <div>${f.name}<br>
          <span>${(f.size/1024/1024).toFixed(2)} MB</span></div>
          <button onclick="clearAll()">✕</button>
        </li>
      `
    }
    splitBtn.disabled = !(files.length && valueInput.value.trim())
  }

  valueInput.addEventListener("input", render)

  window.updateHint = () => {
    if (mode.value === "every") {
      valueLabel.textContent = "Pages per file"
      valueInput.placeholder = "e.g. 2"
      hint.textContent = "Each output PDF will contain N pages."
    } else {
      valueLabel.textContent = "Page ranges"
      valueInput.placeholder = "e.g. 1-3,4-6"
      hint.textContent = "Each range becomes one PDF."
    }
  }

  updateHint()

  window.split = () => {
    status.textContent = "Splitting…"
    splitBtn.disabled = true

    const form = new FormData()
    form.append("file", files[0])
    form.append("mode", mode.value)
    form.append("value", valueInput.value)

    fetch("/split", { method: "POST", body: form })
      .then(r => r.blob())
      .then(b => {
        downloadBlob(b, "split.zip")
        status.textContent = "Split completed ✔"
      })
      .finally(() => splitBtn.disabled = false)
  }

  render()
})

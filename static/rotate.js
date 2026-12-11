import { setupDrop, downloadBlob } from "./common.js"

document.addEventListener("DOMContentLoaded", () => {
  const drop = document.getElementById("drop")
  const input = document.getElementById("file")
  const list = document.getElementById("list")
  const status = document.getElementById("status")
  const rotateBtn = document.getElementById("rotateBtn")
  const pagesInput = document.getElementById("pages")
  const angleInput = document.getElementById("angle")

  // Safety: only run on rotate page
  if (!rotateBtn) return

  let files = []

  setupDrop(drop, input, selected => {
    if (selected[0]) files = [selected[0]]
    render()
  })

  function clearAll() {
    files = []
    pagesInput.value = ""
    render()
  }

  window.clearAll = clearAll

  function render() {
    list.innerHTML = ""

    if (files.length) {
      const f = files[0]
      list.innerHTML = `
        <li>
          <div>
            ${f.name}<br>
            <span>${(f.size / 1024 / 1024).toFixed(2)} MB</span>
          </div>
          <button onclick="clearAll()">✕</button>
        </li>
      `
    }

    rotateBtn.disabled = !(files.length && pagesInput.value.trim())
  }

  pagesInput.addEventListener("input", render)

  window.rotatePages = () => {
    status.textContent = "Rotating pages…"
    rotateBtn.disabled = true

    const form = new FormData()
    form.append("file", files[0])
    form.append("pages", pagesInput.value)
    form.append("angle", angleInput.value)

    fetch("/rotate", { method: "POST", body: form })
      .then(r => {
        if (!r.ok) return r.text().then(t => { throw t })
        return r.blob()
      })
      .then(b => {
        downloadBlob(b, "rotated.pdf")
        status.textContent = "Rotation completed ✔"
      })
      .catch(err => {
        status.textContent = "Error: " + err
      })
      .finally(() => rotateBtn.disabled = false)
  }

  render()
})

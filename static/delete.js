import { setupDrop, downloadBlob } from "./common.js"

document.addEventListener("DOMContentLoaded", () => {
  const drop = document.getElementById("drop")
  const input = document.getElementById("file")
  const list = document.getElementById("list")
  const status = document.getElementById("status")
  const deleteBtn = document.getElementById("deleteBtn")
  const pagesInput = document.getElementById("pages")

  if (!deleteBtn) return   // safety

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

    deleteBtn.disabled = !(files.length && pagesInput.value.trim())
  }

  pagesInput.addEventListener("input", render)

  window.deletePages = () => {
    status.textContent = "Deleting pages…"
    deleteBtn.disabled = true

    const form = new FormData()
    form.append("file", files[0])
    form.append("pages", pagesInput.value)

    fetch("/delete", { method: "POST", body: form })
      .then(r => r.blob())
      .then(b => {
        downloadBlob(b, "deleted.pdf")
        status.textContent = "Pages deleted ✔"
      })
      .catch(e => status.textContent = "Error: " + e)
      .finally(() => deleteBtn.disabled = false)
  }

  render()
})

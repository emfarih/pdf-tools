import { setupDrop, downloadBlob } from "./common.js"

document.addEventListener("DOMContentLoaded", () => {
  const drop = document.getElementById("drop")
  const input = document.getElementById("file")
  const list = document.getElementById("list")
  const status = document.getElementById("status")
  const mergeBtn = document.getElementById("mergeBtn")
  const summary = document.getElementById("summary")

  // Safety: if this page doesn't have merge UI
  if (!mergeBtn) return

  let files = []
  let dragIndex = null

  setupDrop(drop, input, selected => {
    for (let f of selected) {
      if (f.type === "application/pdf") files.push(f)
    }
    render()
  })

  function clearAll() {
    files = []
    render()
  }

  window.clearAll = clearAll

  function remove(i) {
    files.splice(i, 1)
    render()
  }

  window.remove = remove

  function render() {
    list.innerHTML = ""
    let total = 0

    files.forEach((f, i) => {
      total += f.size

      const li = document.createElement("li")
      li.draggable = true

      li.ondragstart = () => dragIndex = i
      li.ondragover = e => e.preventDefault()
      li.ondrop = () => {
        files.splice(i, 0, files.splice(dragIndex, 1)[0])
        render()
      }

      li.innerHTML = `
        <div>
          ${f.name}<br>
          <span>${(f.size / 1024 / 1024).toFixed(2)} MB</span>
        </div>
        <button onclick="remove(${i})">✕</button>
      `
      list.appendChild(li)
    })

    summary.textContent =
      `${files.length} file(s) · ${(total / 1024 / 1024).toFixed(2)} MB`

    mergeBtn.disabled = files.length < 2
  }

  window.merge = () => {
    status.textContent = "Merging PDFs…"
    mergeBtn.disabled = true

    const form = new FormData()
    files.forEach(f => form.append("files", f))

    fetch("/merge", { method: "POST", body: form })
      .then(r => {
        if (!r.ok) return r.text().then(t => { throw t })
        return r.blob()
      })
      .then(b => {
        downloadBlob(b, "merged.pdf")
        status.textContent = "Merge completed ✔"
      })
      .catch(err => {
        status.textContent = "Error: " + err
      })
      .finally(() => mergeBtn.disabled = false)
  }

  render()
})

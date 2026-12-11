import { setupDrop } from "./common.js"

document.addEventListener("DOMContentLoaded", () => {
  const drop = document.getElementById("drop")
  const input = document.getElementById("file")
  const list = document.getElementById("list")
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

  window.merge = async () => {
    mergeBtn.disabled = true

    const statusText = document.getElementById("statusText")
    const progressBar = document.getElementById("progressBar")
    const statusBox = document.getElementById("status")

    statusBox.classList.remove("hidden")
    statusText.textContent = "Starting merge…"
    progressBar.style.width = "0%"

    const form = new FormData()
    files.forEach(f => form.append("files", f))

    let jobId = null   // ✅ declare once

    // 1️⃣ Start job
    const startRes = await fetch("/merge/start", {
      method: "POST",
      body: form,
    })

    if (!startRes.ok) {
      const err = await startRes.json()
      statusText.textContent = err.error || "Failed to start merge"
      mergeBtn.disabled = false
      return
    }

    const data = await startRes.json()
    jobId = data.job_id   // ✅ assign

    // 2️⃣ Listen for progress
    const es = new EventSource(`/merge/progress/${jobId}`)

    es.onmessage = e => {
      const pct = parseInt(e.data, 10)
      progressBar.style.width = pct + "%"
      statusText.textContent = `Processing… ${pct}%`

      if (pct >= 100) {
        es.close()
        statusText.textContent = "Finalizing…"

        // 3️⃣ Download result
        window.location.href = `/merge/result/${jobId}`
        mergeBtn.disabled = false
      }
    }

    es.onerror = () => {
      statusText.textContent = "Merge failed"
      es.close()
      mergeBtn.disabled = false
    }
  }


  render()
})

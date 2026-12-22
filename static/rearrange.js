import { setupDrop, downloadBlob } from "./common.js"

document.addEventListener("DOMContentLoaded", () => {
  const drop = document.getElementById("drop")
  const input = document.getElementById("file")
  const list = document.getElementById("list")
  const pages = document.getElementById("pages")
  const status = document.getElementById("status")
  const pageCount = document.getElementById("pageCount")
  const rearrangeBtn = document.getElementById("rearrangeBtn")
  const orderInput = document.getElementById("order")

  if (!rearrangeBtn) return

  let file = null

  setupDrop(drop, input, selected => {
    file = selected[0] || null
    resetPages()
    render()
    loadPages()
  })

  function resetPages() {
    pages.innerHTML = ""
    pageCount.textContent = ""
    orderInput.value = ""
    status.textContent = ""
  }

  function clearAll() {
    file = null
    resetPages()
    render()
  }

  window.clearAll = clearAll

  function render() {
    list.innerHTML = ""

    if (file) {
      const f = file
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

    rearrangeBtn.disabled = !file || !orderInput.value.trim()
  }

  // ---------- DRAG & DROP ----------

  pages.addEventListener("dragover", e => {
    e.preventDefault()
    const dragging = pages.querySelector(".page-item.dragging")
    if (!dragging) return
    const after = getDragAfterElement(pages, e.clientX, e.clientY)
    if (after) pages.insertBefore(dragging, after)
    else pages.appendChild(dragging)
  })

  pages.addEventListener("drop", e => e.preventDefault())

  function getDragAfterElement(container, x, y) {
    const els = [...container.querySelectorAll(".page-item:not(.dragging)")]
    return els.find(el => {
      const b = el.getBoundingClientRect()
      const midY = b.top + b.height / 2
      const midX = b.left + b.width / 2
      if (y < b.top) return true
      if (Math.abs(y - midY) <= b.height / 2) return x < midX
      return false
    }) || null
  }

  // ---------- LOAD PAGES ----------

  async function loadPages() {
    if (!file) return
    status.textContent = "Loading pages…"

    try {
      const pdfjsLib = window.pdfjsLib
      if (!pdfjsLib) throw new Error("PDF renderer unavailable")

      pdfjsLib.GlobalWorkerOptions.workerSrc = "/static/vendor/pdf.worker.min.js"

      const buf = await file.arrayBuffer()
      const pdf = await pdfjsLib.getDocument({ data: buf }).promise

      const thumbs = []
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i)
        const base = page.getViewport({ scale: 1 })
        const viewport = page.getViewport({ scale: 320 / base.width })

        const canvas = document.createElement("canvas")
        canvas.width = Math.floor(viewport.width)
        canvas.height = Math.floor(viewport.height)

        await page.render({
          canvasContext: canvas.getContext("2d"),
          viewport,
        }).promise

        thumbs.push(canvas.toDataURL("image/jpeg", 0.7))
        page.cleanup()
      }

      buildPages(pdf.numPages, thumbs)
      status.textContent = ""
    } catch (err) {
      try {
        const form = new FormData()
        form.append("file", file)
        const r = await fetch("/rearrange/count", { method: "POST", body: form })
        if (!r.ok) throw await r.text()
        const { total } = await r.json()
        buildPages(total, [])
        status.textContent = ""
      } catch (err2) {
        status.textContent = "Error reading PDF: " + err2
        rearrangeBtn.disabled = true
      }
    }
  }

  function buildPages(total, thumbs) {
    pages.innerHTML = ""

    for (let i = 1; i <= total; i++) {
      const li = document.createElement("li")
      li.className = "page-item"
      li.draggable = true
      li.dataset.page = i

      const thumb = thumbs[i - 1]
      li.innerHTML = thumb
        ? `<img class="page-thumb" src="${thumb}" alt="Page ${i}" draggable="false">`
        : `<div class="page-thumb page-placeholder">${i}</div>`
      li.insertAdjacentHTML("beforeend", `
        <div class="page-meta">
          <span class="page-handle">⋮⋮</span>
          <span class="page-num">Page ${i}</span>
        </div>
      `)

      pages.appendChild(li)
    }

    pageCount.textContent = `${total} page${total === 1 ? "" : "s"}`

    syncOrder()
    attachItemDrag()
    rearrangeBtn.disabled = false
  }

  function attachItemDrag() {
    pages.querySelectorAll(".page-item").forEach(item => {
      item.addEventListener("dragstart", e => {
        e.dataTransfer.effectAllowed = "move"
        e.dataTransfer.setData("text/plain", item.dataset.page)
        item.classList.add("dragging")
      })

      item.addEventListener("dragend", () => {
        item.classList.remove("dragging")
        syncOrder()
      })
    })
  }

  function syncOrder() {
    orderInput.value = Array.from(pages.children)
      .map(li => li.dataset.page)
      .join(",")
  }

  window.rearrangePages = () => {
    status.textContent = "Rearranging pages…"
    rearrangeBtn.disabled = true

    const form = new FormData()
    form.append("file", file)
    form.append("order", orderInput.value)

    fetch("/rearrange", { method: "POST", body: form })
      .then(r => {
        if (!r.ok) return r.text().then(t => { throw t })
        return r.blob()
      })
      .then(b => {
        downloadBlob(b, "rearranged.pdf")
        status.textContent = "Pages rearranged ✔"
      })
      .catch(err => {
        status.textContent = "Error: " + err
      })
      .finally(() => rearrangeBtn.disabled = false)
  }

  render()
})

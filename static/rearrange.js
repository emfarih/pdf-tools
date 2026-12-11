import { setupDrop, downloadBlob } from "./common.js"

document.addEventListener("DOMContentLoaded", () => {
  const drop = document.getElementById("drop")
  const input = document.getElementById("file")
  const list = document.getElementById("list")
  const pages = document.getElementById("pages")
  const status = document.getElementById("status")
  const rearrangeBtn = document.getElementById("rearrangeBtn")
  const orderInput = document.getElementById("order")

  if (!rearrangeBtn) return

  let file = null

  setupDrop(drop, input, selected => {
    file = selected[0] || null
    orderInput.value = ""
    render()
    loadPageCount()
  })

  function clearAll() {
    file = null
    orderInput.value = ""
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

  async function loadPageCount() {
    if (!file) return

    const form = new FormData()
    form.append("file", file)

    try {
      const r = await fetch("/rearrange/count", { method: "POST", body: form })
      if (!r.ok) throw await r.text()
      const { total } = await r.json()
      buildPages(total)
    } catch (err) {
      status.textContent = "Error reading PDF: " + err
      rearrangeBtn.disabled = true
    }
  }

  function buildPages(total) {
    pages.innerHTML = ""

    for (let i = 1; i <= total; i++) {
      const li = document.createElement("li")
      li.className = "page-item"
      li.draggable = true
      li.dataset.page = i
      li.innerHTML = `
        <span class="page-handle">⋮⋮</span>
        <span class="page-num">${i}</span>
      `
      pages.appendChild(li)
    }

    syncOrder()
    attachDragDrop()
    rearrangeBtn.disabled = false
  }

  function syncOrder() {
    orderInput.value = Array.from(pages.children)
      .map(li => li.dataset.page)
      .join(",")
  }

  function attachDragDrop() {
    const items = Array.from(pages.querySelectorAll(".page-item"))

    items.forEach(item => {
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

    pages.addEventListener("dragover", e => {
      e.preventDefault()
      const dragging = document.querySelector(".page-item.dragging")
      if (!dragging) return
      const after = getDragAfterElement(pages, e.clientY)
      if (after) pages.insertBefore(dragging, after)
      else pages.appendChild(dragging)
    })
  }

  function getDragAfterElement(container, y) {
    const draggableElements = [...container.querySelectorAll(".page-item:not(.dragging)")]

    return draggableElements.reduce((closest, child) => {
      const box = child.getBoundingClientRect()
      const offset = y - box.top - box.height / 2
      if (offset < 0 && offset > closest.offset) {
        return { offset, element: child }
      }
      return closest
    }, { offset: Number.NEGATIVE_INFINITY }).element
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

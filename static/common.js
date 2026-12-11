export function downloadBlob(blob, filename) {
  const a = document.createElement("a")
  a.href = URL.createObjectURL(blob)
  a.download = filename
  a.click()
}

export function setupDrop(drop, input, onFiles) {
  drop.onclick = () => input.click()

  input.onchange = e => onFiles(e.target.files)

  drop.ondragover = e => {
    e.preventDefault()
    drop.classList.add("drag")
  }
  drop.ondragleave = () => drop.classList.remove("drag")
  drop.ondrop = e => {
    e.preventDefault()
    drop.classList.remove("drag")
    onFiles(e.dataTransfer.files)
  }
}

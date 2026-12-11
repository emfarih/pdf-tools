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
  let totalPages = null;  // Store total pages

  setupDrop(drop, input, selected => {
    if (selected[0]) {
      files = [selected[0]];
      render();
      extractTotalPages(files[0]);  // Extract total pages once when the file is selected
    }
  });

  function clearAll() {
    files = [];
    valueInput.value = "";
    render();
    totalPages = null; // Clear total pages when file is removed
  }

  window.clearAll = clearAll

  function render() {
    list.innerHTML = "";
    if (files.length) {
      const f = files[0];
      // Display the file information
      const fileInfo = `
        <li>
          <div>
            ${f.name}<br>
            <span>${(f.size / 1024 / 1024).toFixed(2)} MB</span>
            ${totalPages !== null ? `<span id="totalPages">| Total pages: ${totalPages}</span>` : "<span id='totalPages'>| Loading...</span>"}
          </div>
          <button onclick="clearAll()">✕</button>
        </li>
      `;
      list.innerHTML = fileInfo;
    }
    splitBtn.disabled = !(files.length && valueInput.value.trim());
  }

  // Extract total pages once
  function extractTotalPages(file) {
    if (file.type === "application/pdf") {
      const reader = new FileReader();
      reader.onload = function (e) {
        const typedArray = new Uint8Array(e.target.result);
        pdfjsLib.getDocument(typedArray).promise.then(function (pdfDoc) {
          totalPages = pdfDoc.numPages;  // Store total pages in the global variable
          render();  // Re-render the list with the total pages
        }).catch(function (error) {
          console.error("Error loading PDF:", error);
          totalPages = "Error loading PDF";  // Handle error case
          render();
        });
      };
      reader.readAsArrayBuffer(file);
    } else {
      totalPages = "Not a PDF file";  // Handle non-PDF files
      render();
    }
  }

  valueInput.addEventListener("input", render);

  async function checkJobStatus(job_id) {
    const resp = await fetch(`/split/progress/${job_id}`);
    if (!resp.ok) throw new Error("Failed to check job status");
    const progress = await resp.json();
    return progress.status;  // Assume response contains status ("running", "done", "error")
  }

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

  window.split = async () => {
    const val = valueInput.value.trim();
    if (mode.value === "every") {
        if (!/^\d+$/.test(val)) {
            alert("For 'Every N pages', please enter only a number (e.g., 2).");
            return;
        }
    } else {
        // Regex for range format: digits, dashes, and commas
        if (!/^[\d,-]+$/.test(val)) {
            alert("For 'Page ranges', please use only numbers, commas, and dashes (e.g., 1-3,5).");
            return;
        }
    }

    if (!files.length) return;
    console.log("Split initiated with file:", files[0].name);

    status.classList.remove("hidden"); // Make sure status is visible
    status.textContent = "Starting split…";
    splitBtn.disabled = true;

    const form = new FormData();
    form.append("file", files[0]);
    form.append("mode", mode.value);
    form.append("value", valueInput.value);

    try {
      // 1. Tell the server to start the job
      console.log("Sending POST to /split/start...");
      const resp = await fetch("/split/start", { method: "POST", body: form });
      if (!resp.ok) throw new Error("Failed to start split job");
      
      const { job_id } = await resp.json();
      console.log("Job started. ID:", job_id);

      // 2. Open the SSE connection to watch progress
      const evtSource = new EventSource(`/split/progress/${job_id}`);
      console.log("SSE connection opened.");

      evtSource.onmessage = e => {
        console.log(`SSE Message - Job ${job_id} progress: ${e.data}%`);
        if (e.data === "error") {
          status.textContent = "Error during split";
          console.error("SSE reported a server-side error.");
          evtSource.close();
          splitBtn.disabled = false;
        } else {
          const pct = parseInt(e.data);
          status.textContent = `Progress: ${pct}%`;
          
          // Update a progress bar if you have one
          const progressBar = document.getElementById("progressBar");
          if (progressBar) progressBar.style.width = pct + "%";

          if (pct >= 100) {
            console.log("Progress 100% reached. Closing SSE and fetching result.");
            evtSource.close();
            // 3. Once the server says 100%, download the result
            downloadResult(job_id);
          }
        }
      };

      evtSource.onerror = () => {
        console.error("SSE connection error:", err);
        evtSource.close();
        // Only show error if we haven't finished
        if (status.textContent !== "Split completed ✔") {
            status.textContent = "Connection lost. Checking status...";
            // Optional: fallback to polling or just wait
        }
      };

    } catch (err) {
      console.error("Frontend Split Error:", err);
      status.textContent = "Error: " + err.message;
      splitBtn.disabled = false;
    }
  };
  
  async function downloadResult(jobId) {
      console.log(`Attempting to download result for ${jobId}...`);
      status.textContent = "Downloading result…";
      
      try {
          const resp = await fetch(`/split/result/${jobId}`);
          if (!resp.ok) throw new Error("Failed to fetch result");

          // 1. Check what the server actually sent us
          const contentType = resp.headers.get("Content-Type");
          const blob = await resp.blob();

          // 2. Determine the correct filename based on the content type
          let filename = "split.zip";
          if (contentType === "application/pdf") {
              filename = "split.pdf";
          }

          console.log(`Detected content type: ${contentType}. Saving as: ${filename}`);

          // 3. Use the dynamic filename
          downloadBlob(blob, filename);
          
          status.textContent = "Split completed ✔";
      } catch (err) {
          console.error("Download error:", err);
          status.textContent = "Error downloading result: " + err.message;
      } finally {
          splitBtn.disabled = false;
      }
  }

  render()
});
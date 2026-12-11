import uuid
import time
from threading import Thread
from io import BytesIO

from flask import Blueprint, request, jsonify, Response, send_file, abort
from pypdf import PdfReader, PdfWriter

merge_bp = Blueprint("merge", __name__)

# In-memory job store (replace with Redis later if needed)
merge_jobs = {}

def merge_worker(job_id, files):
    try:
        writer = PdfWriter()

        readers = []
        total_pages = 0

        for f in files:
            reader = PdfReader(f)
            readers.append(reader)
            total_pages += len(reader.pages)

        processed = 0

        for reader in readers:
            for page in reader.pages:
                writer.add_page(page)
                processed += 1

                merge_jobs[job_id]["progress"] = int(
                    processed / total_pages * 100
                )

                time.sleep(0.01)  # simulate CPU cost

        output = BytesIO()
        writer.write(output)
        output.seek(0)

        merge_jobs[job_id]["output"] = output
        merge_jobs[job_id]["status"] = "done"
        merge_jobs[job_id]["progress"] = 100
    except Exception as e:
        merge_jobs[job_id]["status"] = "error"
        merge_jobs[job_id]["error"] = str(e)



@merge_bp.route("/merge/start", methods=["POST"])
def merge_start():
    files = []
    for f in request.files.getlist("files"):
        buf = BytesIO(f.read())
        buf.seek(0)
        files.append(buf)
    if len(files) < 2:
        return jsonify({"error": "At least 2 PDFs required"}), 400

    job_id = str(uuid.uuid4())

    merge_jobs[job_id] = {
        "progress": 0,
        "status": "running",
        "output": None,
    }

    Thread(target=merge_worker, args=(job_id, files), daemon=True).start()

    return jsonify({"job_id": job_id})

@merge_bp.route("/merge/progress/<job_id>")
def merge_progress(job_id):
    def stream():
        last = -1
        while True:
            job = merge_jobs.get(job_id)
            if not job:
                break

            progress = job["progress"]
            if progress != last:
                yield f"data: {progress}\n\n"
                last = progress

            if job["status"] == "done":
                break

            if job["status"] == "error":
                yield f"data: error\n\n"
                break

            time.sleep(0.2)

    return Response(
        stream(),
        mimetype="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
            "Connection": "keep-alive",
        },
    )

@merge_bp.route("/merge/result/<job_id>")
def merge_result(job_id):
    job = merge_jobs.get(job_id)
    if not job or job["status"] != "done":
        abort(404)

    return send_file(
        job["output"],
        mimetype="application/pdf",
        as_attachment=True,
        download_name="merged.pdf",
    )

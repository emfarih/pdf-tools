import uuid
import time
from threading import Thread
from io import BytesIO
from zipfile import ZipFile

from flask import Blueprint, request, jsonify, Response, send_file, abort
from pypdf import PdfReader, PdfWriter
import logging

# Configure logging at the top of your file
logging.basicConfig(
    level=logging.DEBUG,
    format='%(asctime)s [%(levelname)s] Thread-%(thread)d: %(message)s'
)
logger = logging.getLogger(__name__)

split_bp = Blueprint("split", __name__)

# In-memory job store (replace with Redis if needed)
split_jobs = {}

def split_worker(job_id, file_buf, mode, value):
    try:
        logger.debug(f"Worker started for Job: {job_id} | Mode: {mode}")
        reader = PdfReader(file_buf)
        total = len(reader.pages)
        logger.debug(f"PDF loaded. Total pages: {total}")

        # Check if the split will result in only one PDF
        is_single_pdf = False

        if mode == "every":
            try:
                step = int(value)
                if total <= step:
                    is_single_pdf = True  # No split needed, only one file
            except ValueError:
                # Log the error and set the status to error
                logger.error(f"User entered invalid value for 'every': {value}")
                split_jobs[job_id]["status"] = "error"
                split_jobs[job_id]["error"] = "Invalid number format for pages per file."
                return # Exit the function
        elif mode == "ranges":
            ranges = [r.strip() for r in value.split(",") if r.strip()]
            
            if len(ranges) == 1:
                is_single_pdf = True
            else:
                is_single_pdf = False
                # Keep your existing logic to calculate total_pages_in_ranges for progress
                total_pages_in_ranges = 0
                for r in ranges:
                    if "-" in r:
                        a, b = map(int, r.split("-"))
                        total_pages_in_ranges += b - a + 1
                    else:
                        total_pages_in_ranges += 1

        # If only one PDF is to be returned, extract ONLY the requested pages
        if is_single_pdf:
            logger.info(f"Job {job_id}: Single PDF detected. Extracting specific pages.")
            w = PdfWriter()
            
            if mode == "every":
                # For "every", if is_single_pdf is True, it means we just want the first 'step' pages
                step = int(value)
                for i in range(0, min(step, total)):
                    w.add_page(reader.pages[i])
                    
            elif mode == "ranges":
                # For "ranges", we take the first (and only) range provided
                r = value.split(",")[0].strip()
                if "-" in r:
                    a, b = map(int, r.split("-"))
                    # Clamp values to actual page range
                    for p in range(max(1, a) - 1, min(b, total)):
                        w.add_page(reader.pages[p])
                else:
                    # Single page range like "10"
                    page_idx = int(r) - 1
                    if 0 <= page_idx < total:
                        w.add_page(reader.pages[page_idx])

            out = BytesIO()
            w.write(out)
            split_jobs[job_id]["output"] = out
            split_jobs[job_id]["result_type"] = "pdf"
            split_jobs[job_id]["status"] = "done"
            split_jobs[job_id]["progress"] = 100
        else:
            logger.info(f"Job {job_id}: Multiple files detected. Creating ZIP.")
            zip_buf = BytesIO()
            with ZipFile(zip_buf, "w") as zipf:
                # Existing logic for splitting and zipping PDFs
                if mode == "every":
                    step = int(value)
                    processed = 0
                    for i in range(0, total, step):
                        w = PdfWriter()
                        for j in range(i, min(i + step, total)):
                            w.add_page(reader.pages[j])
                            processed += 1
                            split_jobs[job_id]["progress"] = int(processed / total * 100)

                        out = BytesIO()
                        w.write(out)
                        zipf.writestr(f"split_{i + 1}-{min(i + step, total)}.pdf", out.getvalue())
                elif mode == "ranges":
                    ranges = value.split(",")
                    processed = 0
                    total_pages_in_ranges = 0

                    for r in ranges:
                        if "-" in r:
                            a, b = map(int, r.split("-"))
                            total_pages_in_ranges += b - a + 1
                        else:
                            total_pages_in_ranges += 1

                    for idx, r in enumerate(ranges, 1):
                        w = PdfWriter()
                        if "-" in r:
                            a, b = map(int, r.split("-"))
                            for p in range(a - 1, b):
                                w.add_page(reader.pages[p])
                                processed += 1
                                split_jobs[job_id]["progress"] = int(processed / total_pages_in_ranges * 100)
                        else:
                            w.add_page(reader.pages[int(r) - 1])
                            processed += 1
                            split_jobs[job_id]["progress"] = int(processed / total_pages_in_ranges * 100)

                        out = BytesIO()
                        w.write(out)
                        zipf.writestr(f"split_{idx}.pdf", out.getvalue())

            zip_buf.seek(0)
            split_jobs[job_id]["output"] = zip_buf
            split_jobs[job_id]["result_type"] = "zip" # Add this

        split_jobs[job_id]["status"] = "done"
        split_jobs[job_id]["progress"] = 100
        logger.info(f"Job {job_id} completed successfully.")

    except Exception as e:
        logger.error(f"Job {job_id} failed: {str(e)}", exc_info=True)
        split_jobs[job_id]["status"] = "error"
        split_jobs[job_id]["error"] = str(e)

@split_bp.route("/split/start", methods=["POST"])
def split_start():
    file = request.files.get("file")
    mode = request.form.get("mode")
    value = request.form.get("value")
    logger.debug(f"Received split request: {mode} with value {value}")

    if not file or not mode or not value:
        return jsonify({"error": "Missing file, mode, or value"}), 400

    buf = BytesIO(file.read())
    buf.seek(0)

    job_id = str(uuid.uuid4())
    split_jobs[job_id] = {"progress": 0, "status": "running", "output": None}

    Thread(target=split_worker, args=(job_id, buf, mode, value), daemon=True).start()

    return jsonify({"job_id": job_id})


@split_bp.route("/split/progress/<job_id>")
def split_progress(job_id):
    def stream():
        last = -1
        while True:
            job = split_jobs.get(job_id)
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


@split_bp.route("/split/result/<job_id>")
def split_result(job_id):
    job = split_jobs.get(job_id)
    logger.debug(f"Result requested for Job: {job_id}")
    if not job or job["status"] != "done":
        logger.warning(f"Result fetch failed. Job {job_id} status: {job.get('status') if job else 'Not Found'}")
        abort(404)

    output = job["output"]
    output.seek(0) # Ensure we are at the start of the stream

    if job.get("result_type") == "pdf":
        return send_file(
            output,
            mimetype="application/pdf",
            as_attachment=True,
            download_name="split.pdf"
        )
    else:
        return send_file(
            output,
            mimetype="application/zip",
            as_attachment=True,
            download_name="split.zip"
        )

from flask import Flask, render_template, request, send_file, abort
from pypdf import PdfReader, PdfWriter
from zipfile import ZipFile
from io import BytesIO
import logging
from pypdf.errors import DependencyError

app = Flask(__name__)
logging.basicConfig(level=logging.INFO)
log = logging.getLogger("pdf-tools")

APP_VERSION = "0.6.0"

# ---------- UI ROUTES ----------

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/merge-ui")
def merge_ui():
    return render_template("merge.html", app_version=APP_VERSION)

@app.route("/split-ui")
def split_ui():
    return render_template("split.html", app_version=APP_VERSION)

@app.route("/delete-ui")
def delete_ui():
    return render_template("delete.html", app_version=APP_VERSION)

@app.route("/rotate-ui")
def rotate_ui():
    return render_template("rotate.html", app_version=APP_VERSION)

# ---------- MERGE ----------
@app.route("/merge", methods=["POST"])
def merge():
    files = request.files.getlist("files")
    if len(files) < 2:
        abort(400, "Upload at least 2 PDFs")

    writer = PdfWriter()

    try:
        for f in files:
            reader = PdfReader(f)

            # 🔐 Handle encrypted PDFs
            if reader.is_encrypted:
                try:
                    reader.decrypt("")  # try empty password
                except Exception:
                    abort(400, "One of the PDFs is password protected")

            for p in reader.pages:
                writer.add_page(p)

    except DependencyError:
        abort(500, "Encrypted PDF support missing (cryptography)")

    buf = BytesIO()
    writer.write(buf)
    buf.seek(0)

    return send_file(
        buf,
        as_attachment=True,
        download_name="merged.pdf",
        mimetype="application/pdf",
    )


# ---------- SPLIT ----------

@app.route("/split", methods=["POST"])
def split():
    file = request.files.get("file")
    mode = request.form.get("mode")
    value = request.form.get("value")

    reader = PdfReader(file)
    total = len(reader.pages)

    zip_buf = BytesIO()
    with ZipFile(zip_buf, "w") as zipf:

        if mode == "every":
            step = int(value)
            for i in range(0, total, step):
                w = PdfWriter()
                for j in range(i, min(i+step, total)):
                    w.add_page(reader.pages[j])
                out = BytesIO()
                w.write(out)
                zipf.writestr(f"split_{i+1}-{min(i+step,total)}.pdf", out.getvalue())

        elif mode == "ranges":
            ranges = value.split(",")
            for idx, r in enumerate(ranges, 1):
                w = PdfWriter()
                if "-" in r:
                    a,b = map(int, r.split("-"))
                    for p in range(a-1, b):
                        w.add_page(reader.pages[p])
                else:
                    w.add_page(reader.pages[int(r)-1])
                out = BytesIO()
                w.write(out)
                zipf.writestr(f"split_{idx}.pdf", out.getvalue())
        else:
            abort(400)

    zip_buf.seek(0)
    return send_file(zip_buf, as_attachment=True,
        download_name="split.zip", mimetype="application/zip")


# ---------- DELETE ----------

@app.route("/delete", methods=["POST"])
def delete():
    file = request.files.get("file")
    pages = request.form.get("pages")

    reader = PdfReader(file)
    remove = set(parse_pages(pages, len(reader.pages)))

    writer = PdfWriter()
    for i,p in enumerate(reader.pages):
        if i not in remove:
            writer.add_page(p)

    buf = BytesIO()
    writer.write(buf)
    buf.seek(0)

    return send_file(buf, as_attachment=True,
        download_name="deleted.pdf", mimetype="application/pdf")


# ---------- ROTATE ----------

@app.route("/rotate", methods=["POST"])
def rotate():
    file = request.files.get("file")
    pages = request.form.get("pages")
    angle = int(request.form.get("angle"))

    reader = PdfReader(file)
    rotate_pages = set(parse_pages(pages, len(reader.pages)))

    writer = PdfWriter()
    for i,p in enumerate(reader.pages):
        if i in rotate_pages:
            p.rotate(angle)
        writer.add_page(p)

    buf = BytesIO()
    writer.write(buf)
    buf.seek(0)

    return send_file(buf, as_attachment=True,
        download_name="rotated.pdf", mimetype="application/pdf")


# ---------- HELPERS ----------

def parse_pages(txt, total):
    pages = set()
    for part in txt.split(","):
        if "-" in part:
            a,b = map(int, part.split("-"))
            pages.update(range(a-1, b))
        else:
            pages.add(int(part)-1)

    for p in pages:
        if p < 0 or p >= total:
            abort(400, "Invalid page index")

    return pages


@app.route("/health")
def health():
    return {"status": "ok"}

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=8080)

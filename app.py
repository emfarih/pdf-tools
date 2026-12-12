from flask import Flask, render_template, request, send_file, abort
from pypdf import PdfReader, PdfWriter
from zipfile import ZipFile
from io import BytesIO
import base64
import os
import logging
from pypdf.errors import DependencyError
from component.merge import merge_bp
from component.split import split_bp


app = Flask(__name__)
logging.basicConfig(level=logging.INFO)
log = logging.getLogger("pdf-tools")

APP_VERSION = os.environ.get("APP_VERSION", "1.0.6")

# ---------- UI ROUTES ----------

@app.route("/")
def index():
    return render_template("index.html", app_version=APP_VERSION)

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

@app.route("/rearrange-ui")
def rearrange_ui():
    return render_template("rearrange.html", app_version=APP_VERSION)

app.register_blueprint(merge_bp)
app.register_blueprint(split_bp)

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


@app.route("/rearrange/count", methods=["POST"])
def rearrange_count():
    file = request.files.get("file")

    if not file:
        abort(400, "Missing file")

    reader = PdfReader(file)
    return {"total": len(reader.pages)}


@app.route("/rearrange/thumbs", methods=["POST"])
def rearrange_thumbs():
    file = request.files.get("file")

    if not file:
        abort(400, "Missing file")

    try:
        import fitz
    except ImportError:
        abort(500, "PyMuPDF not installed")

    doc = fitz.open(stream=file.read(), filetype="pdf")

    thumbs = []
    for page in doc:
        width = page.rect.width or 612
        zoom = 320 / width
        pix = page.get_pixmap(matrix=fitz.Matrix(zoom, zoom))
        b64 = base64.b64encode(pix.tobytes("jpeg")).decode("ascii")
        thumbs.append(f"data:image/jpeg;base64,{b64}")

    return {"total": doc.page_count, "thumbs": thumbs}


# ---------- REARRANGE ----------

@app.route("/rearrange", methods=["POST"])
def rearrange():
    file = request.files.get("file")
    order = request.form.get("order")

    if not file or not order:
        abort(400, "Missing file or page order")

    reader = PdfReader(file)
    total = len(reader.pages)

    try:
        new_order = [int(x.strip()) for x in order.split(",") if x.strip()]
    except ValueError:
        abort(400, "Invalid page order")

    if len(new_order) != total or set(new_order) != set(range(1, total + 1)):
        abort(400, f"Order must be a permutation of 1-{total}")

    writer = PdfWriter()
    for old_page in new_order:
        writer.add_page(reader.pages[old_page - 1])

    buf = BytesIO()
    writer.write(buf)
    buf.seek(0)

    return send_file(buf, as_attachment=True,
        download_name="rearranged.pdf", mimetype="application/pdf")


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

# PDF Tools 🧰

A lightweight, self-hosted web application for common PDF operations such as **merge, split, rotate, and delete pages**.  
Built with Python (Flask) and designed to be simple, stateless, and container-friendly.

This project is suitable for personal use, internal tools, or as a reference implementation for PDF processing services.

---

## ✨ Features

- 📄 **Merge PDFs** – Combine multiple PDF files into one  
- ✂️ **Split PDFs** – Extract selected pages  
- 🔄 **Rotate Pages** – Rotate pages by 90° increments  
- 🗑️ **Delete Pages** – Remove unwanted pages  
- 🔀 **Rearrange Pages** – Reorder the pages of a PDF  
- 🖥️ **Web UI** – Simple HTML interface (no frontend framework)  
- 🚀 **Docker-ready** – Prebuilt image available on Docker Hub  

---

## 🏗️ Tech Stack

- **Backend**: Python + Flask  
- **PDF Processing**: Poppler utilities  
- **Frontend**: HTML, CSS, Vanilla JavaScript  
- **Deployment**: Docker / container platforms  
- **Storage**: Temporary filesystem only (`/tmp`)  

> Uploaded files are processed temporarily and removed after each operation.

---

## 📁 Project Structure

```
.
├── Dockerfile
├── app.py
├── requirements.txt
├── static/
│   ├── common.js
│   ├── delete.js
│   ├── merge.js
│   ├── rotate.js
│   ├── rearrange.js
│   ├── split.js
│   └── style.css
└── templates/
    ├── base.html
    ├── index.html
    ├── merge.html
    ├── split.html
    ├── rotate.html
    └── delete.html
```

---

## 🔌 Application Pages

| Page | Description |
|------|------------|
| `/` | Home / tool selection |
| `/merge` | Merge multiple PDF files |
| `/split` | Split PDF into pages |
| `/rotate` | Rotate selected pages |
| `/rearrange` | Reorder pages of a PDF |
| `/delete` | Delete selected pages |

---

## 🚀 Quick Start (Docker Hub)

Docker image:
```
emfarih/pdf-tools:1.0.4
```

### Pull
```bash
docker pull emfarih/pdf-tools:1.0.4
```

### Run
```bash
docker run -d --name pdf-tools -p 8080:8080 emfarih/pdf-tools:1.0.4
```

Open:
```
http://localhost:8080
```

---

## 🧪 Local Run (Without Docker)

```bash
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
python app.py
```

---

## 🔒 Security Notes

- Files are processed temporarily only  
- No file contents are stored  
- HTTPS recommended for public access  

---

## ⚠️ Limitations

- Encrypted PDFs not supported  
- No OCR or text editing  

---

## 📄 License

MIT License

---

## 👤 Author

EM Farih

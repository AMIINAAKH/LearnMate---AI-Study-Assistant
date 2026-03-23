# 📚 LearnMate — AI Study Assistant

> RAG-powered multilingual study assistant · Arabic · French · English

![Next.js](https://img.shields.io/badge/Next.js-14-black?style=flat-square&logo=next.js)
![FastAPI](https://img.shields.io/badge/FastAPI-0.110-009688?style=flat-square&logo=fastapi)
![LangChain](https://img.shields.io/badge/LangChain-0.1-1C3C3C?style=flat-square)
![FAISS](https://img.shields.io/badge/FAISS-Vector_DB-blue?style=flat-square)
![Groq](https://img.shields.io/badge/Groq-LLaMA_3.3_70B-orange?style=flat-square)

---

## 🎯 What is LearnMate ?

LearnMate is an AI-powered study assistant that lets students **chat with their own course PDFs** in Arabic, French, or English. Upload your lecture notes, ask questions, generate quizzes, and get instant summaries — all powered by RAG (Retrieval-Augmented Generation).

Built as a portfolio project targeting **Tunisian university students**, with full multilingual support for the local academic context.

---

## ✨ Features

- 💬 **Chat with your PDFs** — Ask questions about your course content, get answers with cited sources
- 🧪 **Interactive QCM** — Auto-generated quizzes with instant feedback and final score
- 📋 **Smart summaries** — Get 5 key points from any topic in your courses
- 🌐 **Trilingual** — Arabic (العربية), French, English in the same interface
- ⚡ **Fast** — Groq API delivers LLaMA 3.3 70B responses in under 2 seconds
- 🔒 **Private** — All documents processed locally with FAISS, nothing stored in the cloud

---

## 🏗️ Architecture

```
┌─────────────────┐         ┌──────────────────────────┐
│   Next.js 14    │ ──API── │      FastAPI Backend      │
│  Tailwind CSS   │         │                          │
│  React + TS     │         │  ┌────────────────────┐  │
└─────────────────┘         │  │   RAG Pipeline     │  │
     Port 3000              │  │                    │  │
                            │  │  PDF → Chunks      │  │
                            │  │  → Embeddings      │  │
                            │  │  → FAISS Index     │  │
                            │  │  → LLaMA 3.3 70B   │  │
                            │  └────────────────────┘  │
                            └──────────────────────────┘
                                      Port 8000
```

### Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 14, TypeScript, Tailwind CSS |
| Backend | FastAPI, Python 3.11 |
| RAG Framework | LangChain |
| Vector Database | FAISS (local, offline) |
| Embeddings | `sentence-transformers/all-MiniLM-L6-v2` |
| LLM | LLaMA 3.3 70B via Groq API |
| PDF Processing | pdfplumber, PyPDF |

---

## 🚀 Getting Started

### Prerequisites

- Python 3.11+
- Node.js 20+
- Groq API key (free at [console.groq.com](https://console.groq.com))

### 1. Clone the repository

```bash
git clone https://github.com/YOUR_USERNAME/learnmate.git
cd learnmate
```

### 2. Backend setup

```bash
cd backend
python -m venv venv

# Windows
venv\Scripts\activate

# macOS / Linux
source venv/bin/activate

pip install -r requirements.txt
```

Create `.env` file:
```bash
cp .env.example .env
# Add your Groq API key in .env
```

Start the backend:
```bash
python -m uvicorn main:app --reload
# Running on http://localhost:8000
```

### 3. Frontend setup

```bash
cd frontend
npm install
npm run dev
# Running on http://localhost:3000
```

### 4. Open the app

Go to **http://localhost:3000**, enter your Groq API key, upload your PDF courses and start learning!

---

## 📖 How it works

```
1. Upload PDF  →  pdfplumber extracts text
2. Text        →  Split into 500-token chunks
3. Chunks      →  Embedded with MiniLM-L6-v2 (multilingual)
4. Embeddings  →  Stored in FAISS vector index

On each question:
5. Question    →  Embedded with same model
6. FAISS       →  Finds top-4 most similar chunks (MMR)
7. Chunks      →  Injected into prompt as context
8. LLaMA 3.3  →  Generates answer with source citation
```

---

## 📁 Project Structure

```
learnmate/
├── backend/
│   ├── main.py          # FastAPI endpoints
│   ├── rag_engine.py    # RAG pipeline (ingest, retrieve, answer)
│   ├── requirements.txt
│   └── .env.example
└── frontend/
    ├── app/
    │   ├── page.tsx     # Main UI (Chat + Quiz + Summary)
    │   └── layout.tsx
    ├── lib/
    │   └── api.ts       # API client
    └── package.json
```

---

## 🔮 Roadmap

- [ ] Streaming responses (word by word like ChatGPT)
- [ ] OCR support for scanned PDFs
- [ ] Flashcard mode
- [ ] User authentication + multi-user support
- [ ] Deploy on Vercel (frontend) + Railway (backend)
- [ ] Mobile-responsive design improvements

---

## 👤 Author

Built by **[Your Name]** — AI Developer Portfolio Project

[![GitHub](https://img.shields.io/badge/GitHub-Profile-black?style=flat-square&logo=github)](https://github.com/YOUR_USERNAME)
[![LinkedIn](https://img.shields.io/badge/LinkedIn-Connect-blue?style=flat-square&logo=linkedin)](https://linkedin.com/in/YOUR_USERNAME)

---

## 📄 License

MIT License — free to use for educational projects.

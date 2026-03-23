import os
import tempfile
from pathlib import Path

from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv

from rag_engine import (
    ingest_pdfs,
    load_vectorstore,
    add_to_vectorstore,
    get_rag_answer,
    generate_quiz,
    summarize_topic,
)

load_dotenv()

app = FastAPI(title="LearnMate API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

vectorstore = None


@app.on_event("startup")
async def startup():
    global vectorstore
    vs = load_vectorstore()
    if vs:
        vectorstore = vs
        print("✅ Vectorstore chargé")


class ChatRequest(BaseModel):
    question: str
    language: str = "fr"
    api_key: str

class QuizRequest(BaseModel):
    topic: str
    n_questions: int = 5
    api_key: str

class SummaryRequest(BaseModel):
    topic: str
    api_key: str


@app.get("/health")
def health():
    return {"status": "ok", "vectorstore_loaded": vectorstore is not None}


@app.post("/upload")
async def upload_pdfs(files: list[UploadFile] = File(...)):
    global vectorstore
    print(f"[DEBUG] Received {len(files)} files")
    
    tmp_paths = []
    names = []

    try:
        for f in files:
            print(f"[DEBUG] Processing file: {f.filename}")
            content = await f.read()
            print(f"[DEBUG] File size: {len(content)} bytes")
            
            tmp = tempfile.NamedTemporaryFile(delete=False, suffix=".pdf")
            tmp.write(content)
            tmp.close()
            tmp_paths.append(tmp.name)
            names.append(f.filename)

        print(f"[DEBUG] tmp_paths: {tmp_paths}")
        print(f"[DEBUG] names: {names}")

        if vectorstore is None:
            vs, n_chunks = ingest_pdfs(tmp_paths, names)
        else:
            vs, n_chunks = add_to_vectorstore(vectorstore, tmp_paths, names)

        vectorstore = vs

        return {
            "success": True,
            "files": names,
            "chunks": n_chunks,
        }

    except Exception as e:
        import traceback
        print(f"[ERROR] {traceback.format_exc()}")
        raise HTTPException(status_code=500, detail=str(e))
    
    finally:
        for path in tmp_paths:
            try:
                os.unlink(path)
            except:
                pass


@app.post("/chat")
async def chat(req: ChatRequest):
    if vectorstore is None:
        raise HTTPException(status_code=400, detail="Aucun cours indexé.")
    try:
        answer, sources = get_rag_answer(vectorstore, req.question, req.api_key, req.language)
        return {"answer": answer, "sources": sources}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/quiz")
async def quiz(req: QuizRequest):
    if vectorstore is None:
        raise HTTPException(status_code=400, detail="Aucun cours indexé.")
    try:
        result = generate_quiz(vectorstore, req.api_key, req.topic, req.n_questions)
        return {"quiz": result}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/summary")
async def summary(req: SummaryRequest):
    if vectorstore is None:
        raise HTTPException(status_code=400, detail="Aucun cours indexé.")
    try:
        result = summarize_topic(vectorstore, req.api_key, req.topic)
        return {"summary": result}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.delete("/reset")
def reset():
    global vectorstore
    vectorstore = None
    import shutil
    shutil.rmtree("vectorstore", ignore_errors=True)
    return {"success": True}
import os
from pathlib import Path
from functools import lru_cache

from langchain_community.document_loaders import PyPDFLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_huggingface import HuggingFaceEmbeddings
from langchain_community.vectorstores import FAISS
from langchain_groq import ChatGroq
from langchain_core.prompts import PromptTemplate
from langchain_core.output_parsers import StrOutputParser

VECTORSTORE_PATH = Path("vectorstore/faiss_index")
EMBEDDING_MODEL = "sentence-transformers/all-MiniLM-L6-v2"

@lru_cache(maxsize=1)
def get_embeddings():
    return HuggingFaceEmbeddings(
        model_name=EMBEDDING_MODEL,
        model_kwargs={"device": "cpu"},
        encode_kwargs={"normalize_embeddings": True},
    )

def ingest_pdfs(pdf_paths: list, original_names: list = None) -> tuple:
    import pdfplumber
    
    all_docs = []
    for i, path in enumerate(pdf_paths):
        name = original_names[i] if (original_names and i < len(original_names)) else Path(path).name
        print(f"[DEBUG] Loading {name}")
        
        try:
            # Essai avec pdfplumber (meilleur pour PDFs complexes)
            with pdfplumber.open(path) as pdf:
                for page_num, page in enumerate(pdf.pages):
                    text = page.extract_text()
                    if text and text.strip():
                        from langchain_core.documents import Document
                        doc = Document(
                            page_content=text,
                            metadata={"source": name, "page": page_num}
                        )
                        all_docs.append(doc)
        except Exception as e:
            print(f"[DEBUG] pdfplumber failed: {e}, trying PyPDFLoader")
            loader = PyPDFLoader(str(path))
            pages = loader.load()
            for page in pages:
                page.metadata["source"] = name
            all_docs.extend(pages)

    print(f"[DEBUG] Total docs loaded: {len(all_docs)}")
    
    if not all_docs:
        raise ValueError("Aucun texte extrait du PDF. Le fichier est peut-être scanné ou protégé.")

    splitter = RecursiveCharacterTextSplitter(
        chunk_size=500,
        chunk_overlap=60,
    )
    chunks = splitter.split_documents(all_docs)
    print(f"[DEBUG] Total chunks: {len(chunks)}")

    if not chunks:
        raise ValueError("Aucun chunk créé — PDF vide ou illisible.")

    embeddings = get_embeddings()
    vectorstore = FAISS.from_documents(chunks, embeddings)
    VECTORSTORE_PATH.mkdir(parents=True, exist_ok=True)
    vectorstore.save_local(str(VECTORSTORE_PATH))
    return vectorstore, len(chunks)

def load_vectorstore():
    if not (VECTORSTORE_PATH / "index.faiss").exists():
        return None
    return FAISS.load_local(
        str(VECTORSTORE_PATH),
        get_embeddings(),
        allow_dangerous_deserialization=True,
    )

def add_to_vectorstore(existing, pdf_paths: list, original_names: list = None) -> tuple:
    new_vs, n = ingest_pdfs(pdf_paths, original_names)
    existing.merge_from(new_vs)
    existing.save_local(str(VECTORSTORE_PATH))
    return existing, n

def get_rag_answer(vectorstore, question: str, api_key: str, language: str = "fr") -> tuple:
    lang_instructions = {
        "fr": "Réponds toujours en français. Cite le nom du cours source entre crochets.",
        "ar": "أجب دائماً باللغة العربية.",
        "en": "Always answer in English. Cite the source document name in brackets.",
    }
    prompt = PromptTemplate(
        input_variables=["context", "question"],
        template=f"""Tu es un tuteur IA pour étudiants tunisiens.
Utilise UNIQUEMENT le contexte fourni.
{lang_instructions.get(language, lang_instructions['fr'])}

Contexte :
{{context}}

Question : {{question}}
Réponse :""",
    )
    llm = ChatGroq(
        model="llama-3.3-70b-versatile",
        groq_api_key=api_key,
        max_tokens=1024,
        temperature=0.2,
    )
    retriever = vectorstore.as_retriever(search_kwargs={"k": 4})
    docs = retriever.invoke(question)
    sources = list({doc.metadata.get("source", "?") for doc in docs})
    context = "\n\n".join(doc.page_content for doc in docs)
    chain = prompt | llm | StrOutputParser()
    answer = chain.invoke({"context": context, "question": question})
    return answer, sources

def generate_quiz(vectorstore, api_key: str, topic: str, n_questions: int = 5) -> str:
    retriever = vectorstore.as_retriever(
        search_type="mmr",  # Maximum Marginal Relevance — chunks plus variés
        search_kwargs={"k": 8, "fetch_k": 20}
    )
    docs = retriever.invoke(topic)
    context = "\n\n".join(d.page_content for d in docs)

    llm = ChatGroq(
        model="llama-3.3-70b-versatile",
        groq_api_key=api_key,
        max_tokens=2048,
        temperature=0.7,  # Plus de créativité
    )

    response = llm.invoke(
                f"""Tu es un professeur qui crée des QCM variés et pédagogiques.
        Génère exactement {n_questions} questions QCM DIFFÉRENTES sur des aspects VARIÉS du sujet.
        Chaque question doit tester un concept DIFFÉRENT.
        Ne répète JAMAIS le même concept dans deux questions.

        Sujet : {topic}
        Contenu du cours :
        {context}

        Format strict pour chaque question :
        Q1. [question sur concept 1]
        A) [option] B) [option] C) [option] D) [option]
        Réponse : X
        ---
        Q2. [question sur concept 2 DIFFÉRENT]
        A) [option] B) [option] C) [option] D) [option]
        Réponse : X
        ---"""
            )
    return response.content

def summarize_topic(vectorstore, api_key: str, topic: str) -> str:
    retriever = vectorstore.as_retriever(search_kwargs={"k": 5})
    docs = retriever.invoke(topic)
    context = "\n\n".join(d.page_content for d in docs)
    llm = ChatGroq(model="llama-3.3-70b-versatile", groq_api_key=api_key, max_tokens=1024, temperature=0.2)
    response = llm.invoke(f"Résume en 5 points clés: {topic}\nContenu: {context}")
    return response.content
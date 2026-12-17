from config.settings import settings
import os

def ingest_documents(texts: list[str]):
    if not texts:
        return
    
    from langchain_text_splitters import RecursiveCharacterTextSplitter
    from langchain_community.vectorstores import FAISS
    from langchain_huggingface import HuggingFaceEmbeddings

    text_splitter = RecursiveCharacterTextSplitter(chunk_size=500, chunk_overlap=50)
    chunks = text_splitter.split_text("\n\n".join(texts))
    if not chunks:
        return
    
    # We will use HuggingFace embeddings
    embeddings = HuggingFaceEmbeddings(model_name="all-MiniLM-L6-v2")
    
    if os.path.exists(settings.FAISS_INDEX_PATH):
        vectorstore = FAISS.load_local(settings.FAISS_INDEX_PATH, embeddings, allow_dangerous_deserialization=True)
        vectorstore.add_texts(chunks)
    else:
        vectorstore = FAISS.from_texts(chunks, embeddings)
        
    vectorstore.save_local(settings.FAISS_INDEX_PATH)

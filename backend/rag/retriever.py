from config.settings import settings
import os

def retrieve_context(query: str, top_k: int = 20, intent: str = "fetch") -> str:
    if not os.path.exists(settings.FAISS_INDEX_PATH):
        return ""
    
    # Lazy import to avoid slow startup
    from langchain_community.vectorstores import FAISS
    from langchain_huggingface import HuggingFaceEmbeddings
        
    embeddings = HuggingFaceEmbeddings(model_name="all-MiniLM-L6-v2")
    vectorstore = FAISS.load_local(settings.FAISS_INDEX_PATH, embeddings, allow_dangerous_deserialization=True)
    
    if intent == "summarize":
        # Semantic search for phrases like 'analyse the pdf' performs poorly.
        # Fetch the most recent chunks representing the last uploaded document.
        all_docs = list(vectorstore.docstore._dict.values())
        docs = all_docs[-20:] # Last 20 chunks (approx 10,000 characters)
    else:
        docs = vectorstore.similarity_search(query, k=top_k)
    
    context = "\n\n".join([doc.page_content for doc in docs])
    return context

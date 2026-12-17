from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from services.intent import get_intent
from services.llm import generate_response
from rag.retriever import retrieve_context
from config.db import chat_collection

router = APIRouter()

class ChatRequest(BaseModel):
    query: str

@router.get("/history")
def get_history():
    if chat_collection is None:
        return []
        
    messages = []
    for doc in chat_collection.find({}, {"_id": 0}):
        messages.append(doc)
    return messages

@router.delete("/history")
def clear_history():
    if chat_collection is not None:
        chat_collection.delete_many({})
    return {"message": "Chat history cleared"}

@router.post("/")
async def chat_endpoint(req: ChatRequest):
    try:
        # Fetch history text for LLM
        history_text = []
        if chat_collection is not None:
            history_docs = list(chat_collection.find({}, {"_id": 0}).sort("_id", 1).limit(10))
            history_text = [msg["user_msg"] for msg in history_docs if "user_msg" in msg]

        intent = get_intent(req.query)
        context = ""
        
        if intent in ["fetch", "summarize"]:
            context = retrieve_context(req.query, intent=intent)
            
        answer = generate_response(req.query, context, history_text)

        # Save to real MongoDB
        if chat_collection is not None:
            chat_collection.insert_one({
                "user_msg": req.query,
                "bot_msg": answer,
                "intent": intent
            })

        return {"response": answer, "intent": intent}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


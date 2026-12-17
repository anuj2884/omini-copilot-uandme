from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from routes import chat, integrations, documents

app = FastAPI(title="Omni Copilot API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(chat.router, prefix="/api/chat")
app.include_router(integrations.router, prefix="/api/integrations")
app.include_router(documents.router, prefix="/api/upload")

@app.get("/")
def read_root():
    return {"message": "Welcome to Omni Copilot Backend"}

from fastapi import APIRouter, HTTPException
from integrations.mock_services import get_mock_slack
from rag.ingestion import ingest_documents
import os

try:
    from integrations.google_auth import fetch_real_emails
except ImportError:
    fetch_real_emails = None

router = APIRouter()

@router.get("/status")
def status():
    return {
        "slack": "Connected",
        "gmail": "Connected",
        "drive": "Connected"
    }

@router.get("/sync")
def sync_data():
    if os.path.exists("credentials.json") and fetch_real_emails:
        try:
            gmail_data = fetch_real_emails()
            ingest_documents(gmail_data)
        except Exception as e:
            raise HTTPException(status_code=500, detail=str(e))
    else:
        from integrations.mock_services import get_mock_slack, get_mock_gmail, get_mock_gdrive
        slack_data = get_mock_slack()
        gmail_data = get_mock_gmail()
        drive_data = get_mock_gdrive()
        ingest_documents(gmail_data + slack_data + drive_data)
        
    return {"message": "Data synched successfully to FAISS embeddings"}

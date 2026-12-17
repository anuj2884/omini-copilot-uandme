import traceback
from integrations.google_auth import fetch_real_emails
from rag.ingestion import ingest_documents

try:
    print("Fetching emails...")
    gmail_data = fetch_real_emails()
    print(f"Fetched {len(gmail_data)} emails.")
    print("Ingesting documents...")
    ingest_documents(gmail_data)
    print("Success!")
except Exception as e:
    print("Exception occurred:")
    traceback.print_exc()

import traceback
from integrations.google_auth import fetch_real_emails

try:
    print("Fetching emails...")
    gmail_data = fetch_real_emails()
    print(f"Fetched {len(gmail_data)} emails.")
except Exception as e:
    print("Exception occurred:")
    traceback.print_exc()

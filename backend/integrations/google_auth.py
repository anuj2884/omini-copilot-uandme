import os
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
import google_auth_oauthlib.flow
from googleapiclient.discovery import build
import webbrowser
import subprocess

class ForceWindowsBrowser:
    def open(self, url, new=1, autoraise=True):
        import os
        os.startfile(url)
        return True

webbrowser.get = lambda *args, **kwargs: ForceWindowsBrowser()

original_call = google_auth_oauthlib.flow._RedirectWSGIApp.__call__
def _custom_wsgi_call(self, environ, start_response):
    def custom_start_response(status, headers, exc_info=None):
        headers = [("Content-type", "text/html; charset=utf-8") if h[0].lower() == "content-type" else h for h in headers]
        return start_response(status, headers, exc_info)
    return original_call(self, environ, custom_start_response)

google_auth_oauthlib.flow._RedirectWSGIApp.__call__ = _custom_wsgi_call

SCOPES = ['https://www.googleapis.com/auth/gmail.readonly', 'https://www.googleapis.com/auth/drive.readonly']

def get_google_services():
    creds = None
    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    token_path = os.path.join(base_dir, 'token.json')
    creds_path = os.path.join(base_dir, 'credentials.json')

    if os.path.exists(token_path):
        creds = Credentials.from_authorized_user_file(token_path, SCOPES)
    
    if not creds or not creds.valid:
        if creds and creds.expired and creds.refresh_token:
            creds.refresh(Request())
        else:
            if not os.path.exists(creds_path):
                raise Exception("Missing credentials.json from Google Cloud Console. Follow setup guide to fetch real data.")
            flow = google_auth_oauthlib.flow.InstalledAppFlow.from_client_secrets_file(creds_path, SCOPES)
            success_msg = '<html><body><script>window.location.href="http://localhost:5173/";</script>Authentication successful! Redirecting to Omni Copilot...</body></html>'
            creds = flow.run_local_server(port=0, success_message=success_msg)            
        with open(token_path, 'w') as token:
            token.write(creds.to_json())
    gmail_service = build('gmail', 'v1', credentials=creds)
    drive_service = build('drive', 'v3', credentials=creds)
    
    return gmail_service, drive_service

def fetch_real_emails():
    gmail_service, _ = get_google_services()
    # Increase to 100 so it grabs a much larger chunk of recent emails
    results = gmail_service.users().messages().list(userId='me', maxResults=100).execute()
    messages = results.get('messages', [])
    emails_text = []

    def callback(request_id, response, exception):
        if exception is None:
            headers = response.get('payload', {}).get('headers', [])
            subject = "No Subject"
            sender = "Unknown"
            for header in headers:
                if header['name'].lower() == 'subject':
                    subject = header['value']
                elif header['name'].lower() == 'from':
                    sender = header['value']
            snippet = response.get('snippet', '')
            emails_text.append(f"From: {sender}\nSubject: {subject}\nBody Preview: {snippet}")
        else:
            print(f"Error fetching email in batch: {exception}")

    if not messages:
        return emails_text

    import time
    chunk_size = 20
    
    for i in range(0, len(messages), chunk_size):
        chunk = messages[i:i + chunk_size]
        batch = gmail_service.new_batch_http_request()
        for message in chunk:
            req = gmail_service.users().messages().get(userId='me', id=message['id'], format='metadata', metadataHeaders=['Subject', 'From'])
            batch.add(req, callback=callback)
        batch.execute()
        time.sleep(0.5)
    
    return emails_text

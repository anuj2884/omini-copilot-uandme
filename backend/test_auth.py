import traceback
import sys

try:
    from integrations.google_auth import get_google_services
    print("Testing auth flow...")
    get_google_services()
    print("Auth flow successful!")
except Exception as e:
    print("Exception occurred:")
    traceback.print_exc()

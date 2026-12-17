import re

def get_intent(query: str) -> str:
    """
    Very simple intent detection using regex. 
    In a full production scale, we could use an LLM or classification model.
    """
    query_lower = query.lower()
    
    if re.search(r'\b(summarize|summary|tldr|analyse|analyze|explain|review)\b', query_lower):
        return "summarize"
    elif re.search(r'\b(fetch|find|get|show|what)\b', query_lower):
        return "fetch"
    elif re.search(r'\b(create|schedule|add|send)\b', query_lower):
        return "action"
    
    return "fetch" # Default to fetching info

/**
 * Very simple intent detection using regex.
 * Matches Python's intent.py behavior.
 */
export function get_intent(query) {
    const queryLower = query.toLowerCase();

    if (/\b(summarize|summary|tldr|analyse|analyze|explain|review)\b/i.test(queryLower)) {
        return "summarize";
    } else if (/\b(fetch|find|get|show|what)\b/i.test(queryLower)) {
        return "fetch";
    } else if (/\b(create|schedule|add|send)\b/i.test(queryLower)) {
        return "action";
    }

    return "fetch"; // Default to fetching info
}

export default get_intent;

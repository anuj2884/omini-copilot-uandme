import settings from '../config/settings.js';

const MAX_CONTEXT_CHARS = 14000;

function cleanContext(text, maxChars = MAX_CONTEXT_CHARS) {
    if (!text) return "";
    // Strip zero-width / invisible email padding characters that inflate token counts
    const cleaned = text
        .replace(/[\u034f\u200b-\u200f\ufeff]+/g, '')
        .replace(/[ \t]{2,}/g, ' ')
        .trim();

    if (cleaned.length <= maxChars) {
        return cleaned;
    }
    return cleaned.slice(0, maxChars) + "\n...[truncated to fit model token limit]";
}

async function callGroq(messages) {
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${settings.GROQ_API_KEY}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            model: 'openai/gpt-oss-20b',
            temperature: 0.7,
            messages
        })
    });

    if (!response.ok) {
        const errData = await response.text();
        const err = new Error(`Groq API responded with status ${response.status}: ${errData}`);
        err.status = response.status;
        throw err;
    }

    const data = await response.json();
    return data.choices[0].message.content;
}

function buildMessages(query, safeContext, history, integrationStatus) {
    const notes = [];
    if (integrationStatus.gmail === false) {
        notes.push("Gmail/Mail is currently DISCONNECTED. If the user asks about emails or Gmail, inform them that Mail is disconnected and can be connected from the sidebar.");
    }
    if (integrationStatus.drive === false) {
        notes.push("Google Drive is currently DISCONNECTED. If the user asks about Google Drive files, inform them that Google Drive is disconnected and can be connected from the sidebar.");
    }
    if (integrationStatus.fromDate || integrationStatus.toDate) {
        const rangeText = `${integrationStatus.fromDate || 'any'} to ${integrationStatus.toDate || 'any'}`;
        notes.push(`A date filter is active (${rangeText}). Prioritize emails and files matching this date range, and if [Uploaded File] context is provided, use it to answer the user's question about uploaded files (noting its upload date if it differs from ${rangeText}). If the provided context is empty, clearly tell the user no emails or files were found for ${rangeText}.`);
    }
    const statusNote = notes.length > 0 ? `\nNote: ${notes.join(' ')}` : "";
    const systemPrompt = `You are Omni Copilot, a helpful AI assistant.
You have been provided with the following context from the user's data sources (Slack, Gmail, Docs):

${safeContext}
${statusNote}
Answer the user's question using this context. If the answer is not in the context, say you don't know based on the provided data.`;

    const messages = [{ role: 'system', content: systemPrompt }];

    const historySlice = history.slice(-5);
    for (const msg of historySlice) {
        if (typeof msg === 'string') {
            messages.push({ role: 'user', content: msg });
        }
    }

    messages.push({ role: 'user', content: query });
    return messages;
}

export async function generate_response(query, context, history = [], integrationStatus = {}) {
    const safeContext = cleanContext(context, MAX_CONTEXT_CHARS);
    console.log(`Context length sent to LLM: ${safeContext.length} chars`);

    try {
        console.log("Calling Groq API with model openai/gpt-oss-20b...");
        return await callGroq(buildMessages(query, safeContext, history, integrationStatus));
    } catch (e) {
        if (e.status === 413) {
            console.warn("Groq returned 413 (request too large). Retrying with compact 6000-char context...");
            const compactContext = cleanContext(context, 6000);
            return await callGroq(buildMessages(query, compactContext, history.slice(-2), integrationStatus));
        }
        console.error("Error generating LLM response:", e);
        throw e;
    }
}

export default generate_response;

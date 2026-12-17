import express from 'express';
import get_intent from '../services/intent.js';
import generate_response from '../services/llm.js';
import retrieve_context from '../rag/retriever.js';
import { toLocalIsoDate } from '../rag/ingestion.js';
import { chatCollection } from '../config/db.js';
import { hasCredentials, isGmailConnected, isDriveConnected } from '../integrations/integrationState.js';
import { fetch_real_emails } from '../integrations/googleAuth.js';

const router = express.Router();

function parseDateFromQuery(query) {
    const isoMatches = query.match(/\b\d{4}-\d{2}-\d{2}\b/g);
    if (isoMatches && isoMatches.length >= 2) {
        const sorted = [...isoMatches].sort();
        return { fromDate: sorted[0], toDate: sorted[1] };
    }
    if (isoMatches && isoMatches.length === 1) {
        return { fromDate: isoMatches[0], toDate: isoMatches[0] };
    }

    const lower = query.toLowerCase();
    const hasSearchContext = /\b(email|emails|mail|mails|gmail|inbox|message|messages|file|files|drive|upload|uploaded|received|sent)\b/i.test(lower);
    if (!hasSearchContext) {
        return { fromDate: null, toDate: null };
    }

    if (/\btoday\b/i.test(lower)) {
        const d = toLocalIsoDate();
        return { fromDate: d, toDate: d };
    }
    if (/\byesterday\b/i.test(lower)) {
        const d = toLocalIsoDate(new Date(Date.now() - 86400000));
        return { fromDate: d, toDate: d };
    }
    return { fromDate: null, toDate: null };
}

router.get('/history', async (req, res) => {
    try {
        if (!chatCollection) {
            return res.json([]);
        }
        const historyDocs = await chatCollection.find({}, { projection: { _id: 0 } }).toArray();
        res.json(historyDocs);
    } catch (e) {
        console.error("Error fetching chat history:", e);
        res.status(500).json({ detail: e.message });
    }
});

router.delete('/history', async (req, res) => {
    try {
        if (chatCollection) {
            await chatCollection.deleteMany({});
        }
        res.json({ message: "Chat history cleared" });
    } catch (e) {
        console.error("Error clearing chat history:", e);
        res.status(500).json({ detail: e.message });
    }
});

router.post('/', async (req, res) => {
    try {
        const { query, fromDate: reqFromDate, toDate: reqToDate } = req.body;
        if (!query) {
            return res.status(400).json({ detail: "Query is required" });
        }

        const parsedDates = (!reqFromDate && !reqToDate) ? parseDateFromQuery(query) : { fromDate: null, toDate: null };
        let fromDate = reqFromDate || parsedDates.fromDate || null;
        let toDate = reqToDate || parsedDates.toDate || null;
        if (fromDate && toDate && fromDate > toDate) {
            [fromDate, toDate] = [toDate, fromDate];
        }

        let history_text = [];
        if (chatCollection) {
            const historyDocs = await chatCollection.find({}, { projection: { _id: 0 } })
                .sort('_id', 1)
                .limit(10)
                .toArray();
            history_text = historyDocs
                .filter(msg => msg.user_msg !== undefined)
                .map(msg => msg.user_msg);
        }

        const intent = get_intent(query);
        const contextParts = [];
        const gmailConnected = isGmailConnected();
        const driveConnected = isDriveConnected();

        // Retrieve local RAG context first (uploaded files, Drive files, synced emails) so live email batches never bury uploaded docs
        if (intent === "fetch" || intent === "summarize" || fromDate || toDate) {
            const ragContext = await retrieve_context(query, 20, intent, { fromDate, toDate });
            if (ragContext) {
                contextParts.push(ragContext);
            }
        }

        // When a date filter is active and Gmail is connected, also search Gmail live by date range (capped to preserve token budget)
        if ((fromDate || toDate) && gmailConnected && hasCredentials()) {
            try {
                const datedEmails = await fetch_real_emails({
                    fromDate,
                    toDate,
                    maxResults: 100
                });
                if (datedEmails.length > 0) {
                    const emailCap = contextParts.length > 0 ? 15 : 25;
                    contextParts.push(datedEmails.slice(0, emailCap).map(e => e.text).join("\n\n"));
                }
            } catch (emailErr) {
                console.warn("Live Gmail date search failed, falling back to local vector store:", emailErr.message);
            }
        }

        const context = Array.from(new Set(contextParts.filter(Boolean))).join("\n\n");

        const answer = await generate_response(query, context, history_text, {
            gmail: gmailConnected,
            drive: driveConnected,
            fromDate,
            toDate
        });

        if (chatCollection) {
            await chatCollection.insertOne({
                user_msg: query,
                bot_msg: answer,
                intent: intent
            });
        }

        res.json({ response: answer, intent: intent, fromDate, toDate });
    } catch (e) {
        console.error("Error in chat endpoint:", e);
        res.status(500).json({ detail: e.message });
    }
});

export default router;

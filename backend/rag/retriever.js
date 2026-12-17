import fs from 'fs';
import path from 'path';
import settings from '../config/settings.js';
import {
    getEmbedding,
    isGmailVector,
    isDriveVector,
    isUploadVector,
    toLocalIsoDate
} from './ingestion.js';
import { isGmailConnected, isDriveConnected } from '../integrations/integrationState.js';

function dotProduct(a, b) {
    let sum = 0;
    const len = Math.min(a.length, b.length);
    for (let i = 0; i < len; i++) {
        sum += a[i] * b[i];
    }
    return sum;
}

function extractVectorDate(v) {
    if (v?.date && /^\d{4}-\d{2}-\d{2}$/.test(v.date)) {
        return v.date;
    }
    if (typeof v?.text === 'string') {
        const match = v.text.match(/(?:^|\n)Date:\s*([^\n]+)/i);
        if (match) {
            const parsed = new Date(match[1].trim());
            if (!Number.isNaN(parsed.getTime())) {
                return toLocalIsoDate(parsed);
            }
        }
    }
    if (v?.timestamp) {
        const parsed = new Date(v.timestamp);
        if (!Number.isNaN(parsed.getTime())) {
            return toLocalIsoDate(parsed);
        }
    }
    return null;
}

function formatChunkText(v) {
    if (isUploadVector(v)) {
        const vDate = extractVectorDate(v);
        const label = v.filename ? `Uploaded File: ${v.filename}` : 'Uploaded File';
        const dateTag = vDate ? ` | Date: ${vDate}` : '';
        return `[${label}${dateTag}]\n${v.text}`;
    }
    return v.text;
}

export async function retrieve_context(query, top_k = 40, intent = "fetch", dateRange = {}) {
    const indexPath = path.join(settings.VECTOR_INDEX_PATH, 'vectorstore.json');
    if (!fs.existsSync(indexPath)) {
        console.warn("Vector store file not found. Returning empty context.");
        return "";
    }

    let dbData = { vectors: [] };
    try {
        dbData = JSON.parse(fs.readFileSync(indexPath, 'utf-8'));
    } catch (e) {
        console.error("Failed to parse vector store file:", e);
        return "";
    }

    const gmailActive = isGmailConnected();
    const driveActive = isDriveConnected();
    const fromDate = dateRange?.fromDate || null;
    const toDate = dateRange?.toDate || null;
    const hasDateFilter = Boolean(fromDate || toDate);

    const activeVectors = (dbData.vectors || []).filter((v) => {
        if (!gmailActive && isGmailVector(v)) return false;
        if (!driveActive && isDriveVector(v)) return false;
        return true;
    });

    const vectors = hasDateFilter
        ? activeVectors.filter((v) => {
            const vDate = extractVectorDate(v);
            if (!vDate) return false;
            if (fromDate && vDate < fromDate) return false;
            if (toDate && vDate > toDate) return false;
            return true;
        })
        : activeVectors;

    const asksAboutUpload = /\b(upload|uploaded|file|files|pdf|txt|doc|document|resume|viva|report)\b/i.test(query);
    const hasMatchingUploadsInRange = vectors.some(v => isUploadVector(v));

    let extraUploadChunks = [];
    if (hasDateFilter && !hasMatchingUploadsInRange && asksAboutUpload) {
        const allUploads = activeVectors.filter(v => isUploadVector(v));
        if (allUploads.length > 0) {
            const queryEmbedding = await getEmbedding(query);
            const scoredUploads = allUploads.map(v => ({
                v,
                score: dotProduct(queryEmbedding, v.embedding)
            }));
            scoredUploads.sort((a, b) => b.score - a.score);
            extraUploadChunks = scoredUploads.slice(0, 15).map(item => formatChunkText(item.v));
        }
    }

    if (vectors.length === 0 && extraUploadChunks.length === 0) {
        return "";
    }

    let retrievedChunks = [];

    if (intent === "summarize") {
        // Keep recent uploaded chunks separated so synced Gmail batches don't push uploaded docs out
        const uploadVecs = vectors.filter(v => isUploadVector(v));
        const otherVecs = vectors.filter(v => !isUploadVector(v));

        const recentUploads = uploadVecs.slice(-20);
        const remainingSlots = Math.max(0, top_k - recentUploads.length);
        const recentOthers = otherVecs.slice(-remainingSlots);

        retrievedChunks = [...recentUploads, ...recentOthers];
    } else if (query.toLowerCase().includes("drive") || query.toLowerCase().includes("files")) {
        console.log(`Prioritizing Drive/File content for query: "${query}"`);
        const queryEmbedding = await getEmbedding(query);
        const scoredChunks = vectors.map(v => {
            let score = dotProduct(queryEmbedding, v.embedding);
            const isDriveOrUpload = isDriveVector(v) || isUploadVector(v) ||
                v.text.includes("File Name:") ||
                v.text.includes(".txt") ||
                v.text.includes(".csv") ||
                v.text.includes("Budget") ||
                v.text.includes("Architecture");
            if (isDriveOrUpload) {
                score += 10.0;
            }
            return { v, score };
        });
        scoredChunks.sort((a, b) => b.score - a.score);
        retrievedChunks = scoredChunks.slice(0, top_k).map(s => s.v);
    } else {
        console.log(`Performing vector search for query: "${query}" across ${vectors.length} chunks`);
        const queryEmbedding = await getEmbedding(query);

        const scoredChunks = vectors.map(v => {
            let score = dotProduct(queryEmbedding, v.embedding);
            if (asksAboutUpload && isUploadVector(v)) {
                score += 0.25;
            }
            return { v, score };
        });

        scoredChunks.sort((a, b) => b.score - a.score);
        retrievedChunks = scoredChunks.slice(0, top_k).map(s => s.v);
    }

    const formatted = retrievedChunks.map(formatChunkText);
    return Array.from(new Set([...formatted, ...extraUploadChunks])).join("\n\n");
}

export default retrieve_context;

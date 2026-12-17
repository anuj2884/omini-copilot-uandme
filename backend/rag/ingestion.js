import fs from 'fs';
import path from 'path';
import { pipeline } from '@xenova/transformers';
import settings from '../config/settings.js';

let extractor = null;

async function getExtractor() {
    if (!extractor) {
        // Load the feature extraction pipeline. Disable browser environment warning logs.
        extractor = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2');
    }
    return extractor;
}

export async function getEmbedding(text) {
    try {
        const embedder = await getExtractor();
        const output = await embedder(text, { pooling: 'mean', normalize: true });
        return Array.from(output.data);
    } catch (e) {
        console.error("Error generating embedding:", e);
        // Fallback to a mock embedding vector of size 384 (all-MiniLM-L6-v2 dimension) if there is an issue
        return new Array(384).fill(0).map(() => Math.random());
    }
}

export function splitText(text, chunkSize = 500, chunkOverlap = 50) {
    const separators = ["\n\n", "\n", " ", ""];
    let finalChunks = [];

    function recurse(currentText, sepIndex) {
        if (currentText.length <= chunkSize) {
            finalChunks.push(currentText);
            return;
        }

        if (sepIndex >= separators.length) {
            let start = 0;
            while (start < currentText.length) {
                finalChunks.push(currentText.substring(start, start + chunkSize));
                start += chunkSize - chunkOverlap;
                if (start + chunkSize > currentText.length) {
                    finalChunks.push(currentText.substring(start));
                    break;
                }
            }
            return;
        }

        const separator = separators[sepIndex];
        const parts = currentText.split(separator);
        let currentChunk = "";

        for (const part of parts) {
            if ((currentChunk + (currentChunk ? separator : "") + part).length <= chunkSize) {
                currentChunk += (currentChunk ? separator : "") + part;
            } else {
                if (currentChunk) {
                    finalChunks.push(currentChunk);
                }
                if (chunkOverlap > 0 && currentChunk) {
                    const lastOverlap = currentChunk.slice(-chunkOverlap);
                    currentChunk = lastOverlap + (lastOverlap.includes(separator) ? "" : separator) + part;
                } else {
                    currentChunk = part;
                }

                if (currentChunk.length > chunkSize) {
                    recurse(currentChunk, sepIndex + 1);
                    currentChunk = "";
                }
            }
        }
        if (currentChunk) {
            finalChunks.push(currentChunk);
        }
    }

    recurse(text, 0);
    return finalChunks.filter(c => c.trim().length > 0);
}

export function toLocalIsoDate(input = new Date()) {
    const d = input instanceof Date ? input : new Date(input);
    if (Number.isNaN(d.getTime())) {
        const now = new Date();
        return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    }
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function isGmailVector(v) {
    if (v?.source === 'gmail') return true;
    if (!v?.source && typeof v?.text === 'string') {
        return (v.text.startsWith('From: ') && v.text.includes('Subject: ')) ||
               (v.text.startsWith('Subject: ') && v.text.includes('\nBody:'));
    }
    return false;
}

export function isDriveVector(v) {
    if (v?.source === 'drive') return true;
    if (!v?.source && typeof v?.text === 'string') {
        return v.text.startsWith('File Name: ') ||
               v.text.includes('Omni_Copilot_Architecture.txt') ||
               v.text.includes('Budget_2026.csv');
    }
    return false;
}

export function isUploadVector(v) {
    if (v?.source === 'upload') return true;
    return !isGmailVector(v) && !isDriveVector(v);
}

export function remove_vectors_by_source(source) {
    const indexPath = path.join(settings.VECTOR_INDEX_PATH, 'vectorstore.json');
    if (!fs.existsSync(indexPath)) {
        return 0;
    }

    try {
        const dbData = JSON.parse(fs.readFileSync(indexPath, 'utf-8'));
        const originalCount = (dbData.vectors || []).length;
        dbData.vectors = (dbData.vectors || []).filter((v) => {
            if (source === 'gmail') return !isGmailVector(v);
            if (source === 'drive') return !isDriveVector(v);
            return v.source !== source;
        });
        const removed = originalCount - dbData.vectors.length;
        fs.writeFileSync(indexPath, JSON.stringify(dbData, null, 2), 'utf-8');
        console.log(`Removed ${removed} vectors for source '${source}'.`);
        return removed;
    } catch (e) {
        console.error(`Failed to remove vectors for source '${source}':`, e);
        return 0;
    }
}

export async function ingest_documents(texts, source = 'upload') {
    if (!texts || texts.length === 0) {
        return;
    }

    const defaultDate = toLocalIsoDate();

    // Split texts into chunks while preserving optional per-item date and filename
    let allChunks = [];
    for (const item of texts) {
        const rawText = typeof item === 'string' ? item : item?.text;
        const itemDate = (typeof item === 'object' && item?.date) ? item.date : defaultDate;
        const filename = (typeof item === 'object' && item?.filename) ? item.filename : null;
        if (!rawText) continue;
        const chunks = splitText(rawText, 500, 50);
        for (const c of chunks) {
            allChunks.push({ text: c, date: itemDate, filename });
        }
    }

    if (allChunks.length === 0) {
        return;
    }

    console.log(`Ingesting ${allChunks.length} text chunks (${source}) into local vector store...`);

    // Generate embeddings for all chunks
    const chunkVectors = [];
    for (const chunkObj of allChunks) {
        const embedding = await getEmbedding(chunkObj.text);
        const entry = {
            text: chunkObj.text,
            embedding,
            source,
            date: chunkObj.date,
            timestamp: Date.now()
        };
        if (chunkObj.filename) {
            entry.filename = chunkObj.filename;
        }
        chunkVectors.push(entry);
    }

    // Load existing index or create a new one
    const indexPath = path.join(settings.VECTOR_INDEX_PATH, 'vectorstore.json');
    let dbData = { vectors: [] };

    fs.mkdirSync(settings.VECTOR_INDEX_PATH, { recursive: true });

    if (fs.existsSync(indexPath)) {
        try {
            dbData = JSON.parse(fs.readFileSync(indexPath, 'utf-8'));
        } catch (e) {
            console.error("Failed to parse vector store file, creating new store:", e);
        }
    }

    // Add new vectors
    dbData.vectors.push(...chunkVectors);

    // Save back to JSON
    fs.writeFileSync(indexPath, JSON.stringify(dbData, null, 2), 'utf-8');
    console.log("Vector store successfully updated and saved locally.");
}

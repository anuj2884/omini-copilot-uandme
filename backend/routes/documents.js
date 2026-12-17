import express from 'express';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import pdf from 'pdf-parse';
import { ingest_documents, toLocalIsoDate } from '../rag/ingestion.js';

const router = express.Router();

// Ensure temp directory exists
fs.mkdirSync('temp', { recursive: true });

// Setup multer to preserve original filename or store under unique name in temp
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, 'temp/');
    },
    filename: function (req, file, cb) {
        cb(null, Date.now() + '-' + file.originalname);
    }
});

const upload = multer({ storage: storage });

router.post('/', upload.single('file'), async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ detail: "No file found" });
    }

    const filePath = req.file.path;
    const originalName = req.file.originalname;
    let textContent = "";

    try {
        if (originalName.toLowerCase().endsWith('.txt')) {
            textContent = fs.readFileSync(filePath, 'utf-8');
        } else if (originalName.toLowerCase().endsWith('.pdf')) {
            const dataBuffer = fs.readFileSync(filePath);
            const pdfData = await pdf(dataBuffer);
            textContent = pdfData.text;
        } else {
            if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
            return res.status(400).json({ detail: "Unsupported file format. Use TXT or PDF." });
        }

        if (!textContent || !textContent.trim()) {
            if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
            return res.status(400).json({ detail: "No readable text found in the document. Image-only PDFs are not supported." });
        }

        console.log(`Document parsed successfully: ${originalName} (${textContent.length} characters)`);
        const uploadDate = toLocalIsoDate();
        await ingest_documents([{ text: textContent, date: uploadDate, filename: originalName }], 'upload');

        // Cleanup
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);

        res.json({ message: `Successfully uploaded and indexed ${originalName}` });
    } catch (e) {
        console.error("Error processing document:", e);
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
        res.status(500).json({ detail: `Error processing file: ${e.message}` });
    }
});

export default router;

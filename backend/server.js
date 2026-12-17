import express from 'express';
import cors from 'cors';
import chatRouter from './routes/chat.js';
import integrationsRouter from './routes/integrations.js';
import documentsRouter from './routes/documents.js';
import { chatCollection } from './config/db.js';

const app = express();
const PORT = process.env.PORT || 8001;

// Clear old chats on server session startup
if (chatCollection) {
    try {
        await chatCollection.deleteMany({});
        console.log("Cleared old chat history for new server session.");
    } catch (e) {
        console.warn("Could not clear old chats on startup:", e.message);
    }
}

// Enable CORS matching Vite client origin config
app.use(cors({
    origin: true,
    credentials: true
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Simple request logger
app.use((req, res, next) => {
    console.log(`${new Date().toISOString()} - ${req.method} ${req.url}`);
    next();
});

// Wire routes
app.use('/api/chat', chatRouter);
app.use('/api/integrations', integrationsRouter);
app.use('/api/upload', documentsRouter);

app.get('/', (req, res) => {
    res.json({ message: "Welcome to Omni Copilot Backend" });
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`Omni Copilot Node.js Backend listening on port ${PORT}`);
});

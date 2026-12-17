import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env from the backend directory (where .env is stored)
dotenv.config({ path: path.join(__dirname, '../.env') });

export const settings = {
    OPENAI_API_KEY: process.env.OPENAI_API_KEY || "mock-key-for-now",
    GROQ_API_KEY: process.env.GROQ_API_KEY || "mock-groq-key",
    MONGO_URI: process.env.MONGO_URI || "mongodb://localhost:27017",
    VECTOR_INDEX_PATH: path.join(__dirname, '../local_index')
};

export default settings;

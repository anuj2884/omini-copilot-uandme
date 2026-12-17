# Omni Copilot: Project Architecture & Viva Documentation

## 1. Project Overview
**Omni Copilot** is a high-performance, Apple-inspired full-stack AI Assistant application designed to streamline personal workflows and analytics. It seamlessly integrates natural language processing, vector search, and third-party APIs (Google Workspace) to deliver context-aware responses and execute tasks intelligently.

The system is built on a responsive, glassmorphism-styled React frontend and a scalable FastAPI backend, leveraging the immense speed of Groq's API and the Llama model family.

## 2. Core Architecture

The architecture follows a decoupled client-server model:

- **Frontend (Client):** React.js + Vite. Designed with a custom CSS glassmorphism aesthetic for a premium feel. It handles user interactions, file uploads, chat interface, and toggleable integration settings.
- **Backend (Server):** FastAPI (Python). Serves as the orchestration layer, handling API routing, authentication, interaction with the LLM, and management of the RAG (Retrieval-Augmented Generation) pipeline.

## 3. Key Components & Technologies

### 3.1. Language Models & Routing
- **LLM Provider:** Groq API running Llama 3 models (e.g., Llama 3 70B / 8B). Used for generating natural language responses.
- **Intent Router:** A custom classifier (`intent.py`) that analyzes user queries to determine the required action (e.g., "fetch", "summarize", or "general chat"). This ensures the LLM is only fed context when necessary, optimizing speed and token usage.

### 3.2. RAG & Vector Storage
- **Embeddings:** HuggingFace `all-MiniLM-L6-v2` generates dense vector representations of text.
- **Vector Database:** Local **FAISS** (Facebook AI Similarity Search) index. When users upload documents (PDFs, TXT), the text is chunked and stored in FAISS.
- **Retrieval:** When intent is "fetch" or "summarize", the system queries FAISS to retrieve the top $K$ relevant chunks, injecting them into the LLM prompt as context to reduce hallucinations.

### 3.3. Database & Memory
- **MongoDB:** Used to store persistent chat history, ensuring conversations are maintained seamlessly across sessions.

### 3.4. Integrations (Agents)
- **Google OAuth 2.0:** Securely authenticates users to access their Google Workspace data without storing raw credentials on the server.
- **Gmail & Google Drive Agents:** Fetch recent emails and document metadata dynamically when required by the user context, functioning as specialized LangChain tools.

## 4. Workflow Breakdown (Query Processing)

1. **User Input:** User submits a prompt via the React chat UI.
2. **Intent Classification:** The backend analyzes the prompt (`routes/chat.py` -> `intent.py`).
3. **Context Retrieval (if applicable):**
   - If the intent requires context (e.g., querying an uploaded PDF), FAISS is queried for the most semantically similar text chunks.
   - If the intent requires external data (e.g., "read my emails"), the corresponding integration agent fetches data via Google APIs.
4. **LLM Generation:** The context, recent chat history (from MongoDB), and the current prompt are concatenated and sent to the Groq API.
5. **Response Delivery:** The generated response is saved to MongoDB and returned to the frontend.

## 5. Development & Execution Procedure

### Backend Execution
1. Navigate to the `backend` directory.
2. Ensure the virtual environment (`venv`) is activated.
3. Install dependencies: `pip install -r requirements.txt`.
4. Define environment variables in `.env` (Groq API Key, MongoDB URI, Google Credentials).
5. Run the server: `uvicorn main:app --reload`.

### Frontend Execution
1. Navigate to the `frontend` directory.
2. Install Node dependencies: `npm install`.
3. Run the Vite development server: `npm run dev`.

## Conclusion
Omni Copilot represents a robust synthesis of modern web aesthetics and cutting-edge NLP architecture, prioritizing low-latency responses (via Groq), data security (local FAISS + OAuth), and extensible agentic capabilities.

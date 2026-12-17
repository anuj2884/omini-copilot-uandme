import os
from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    OPENAI_API_KEY: str = os.getenv("OPENAI_API_KEY", "mock-key-for-now")
    GROQ_API_KEY: str = os.getenv("GROQ_API_KEY", "mock-groq-key")
    MONGO_URI: str = os.getenv("MONGO_URI", "mongodb://localhost:27017")
    FAISS_INDEX_PATH: str = "local_index"

    class Config:
        env_file = ".env"

settings = Settings()

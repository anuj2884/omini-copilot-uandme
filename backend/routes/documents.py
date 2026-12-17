from fastapi import APIRouter, File, UploadFile, HTTPException
import shutil
import os
from rag.ingestion import ingest_documents
import PyPDF2

router = APIRouter()

@router.post("")
async def upload_document(file: UploadFile = File(...)):
    if not file.filename:
        raise HTTPException(status_code=400, detail="No file found")
        
    os.makedirs("temp", exist_ok=True)
    file_path = f"temp/{file.filename}"
    
    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
        
    text_content = ""
    try:
        if file.filename.lower().endswith(".txt"):
            with open(file_path, "r", encoding="utf-8") as f:
                text_content = f.read()
        elif file.filename.lower().endswith(".pdf"):
            with open(file_path, "rb") as f:
                reader = PyPDF2.PdfReader(f)
                for page in reader.pages:
                    extracted = page.extract_text()
                    if extracted:
                        text_content += extracted + "\n"
        else:
            raise HTTPException(status_code=400, detail="Unsupported file format. Use TXT or PDF.")
            
        if not text_content.strip():
            raise HTTPException(status_code=400, detail="No readable text found in the document. Image-only PDFs are not supported.")
            
        ingest_documents([text_content])
        return {"message": f"Successfully uploaded and indexed {file.filename}"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error processing file: {str(e)}")

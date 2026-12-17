from config.settings import settings

def generate_response(query: str, context: str, history: list) -> str:
    # Lazy import to avoid slow startup
    from langchain_groq import ChatGroq
    from langchain_core.messages import SystemMessage, HumanMessage
    
    # Initialize the LLM using Groq for massive speed 
    llm = ChatGroq(
        temperature=0.7, 
        groq_api_key=settings.GROQ_API_KEY, 
        model_name="llama-3.1-8b-instant"
    )
    
    system_prompt = f"""You are Omni Copilot, a helpful AI assistant.
You have been provided with the following context from the user's data sources (Slack, Gmail, Docs):

{context}

Answer the user's question using this context. If the answer is not in the context, say you don't know based on the provided data.
"""
    
    messages = [SystemMessage(content=system_prompt)]
    
    for msg in history[-5:]: # Keep last 5 messages for history context
        if isinstance(msg, str):
            messages.append(HumanMessage(content=msg))
        
    messages.append(HumanMessage(content=query))
    
    response = llm.invoke(messages)
    return response.content

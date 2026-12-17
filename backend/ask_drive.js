import fetch from 'node-fetch';

async function askQuestion() {
    const query = "What documents are in my Google Drive?";
    console.log(`Asking: ${query}`);
    try {
        const response = await fetch("http://127.0.0.1:8001/api/chat", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({ query })
        });
        const data = await response.json();
        console.log("Response from Omni Copilot:");
        console.log(JSON.stringify(data, null, 2));
    } catch (e) {
        console.error("Error connecting to backend:", e.message);
    }
}

askQuestion();

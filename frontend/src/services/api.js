const API_BASE = "http://127.0.0.1:8001/api";

export const chatWithBot = async (query, dateRange = {}) => {
    try {
        const payload = { query };
        if (dateRange?.fromDate) payload.fromDate = dateRange.fromDate;
        if (dateRange?.toDate) payload.toDate = dateRange.toDate;

        const response = await fetch(`${API_BASE}/chat`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify(payload)
        });
        const data = await response.json();
        return data;
    } catch (e) {
        console.error(e);
        return { response: "Error: Could not connect to the Omni Copilot backend.", intent: "error" };
    }
};

export const getChatHistory = async () => {
    try {
        const response = await fetch(`${API_BASE}/chat/history`);
        return await response.json();
    } catch (e) {
        console.error(e);
        return [];
    }
};

export const clearChatHistory = async () => {
    try {
        const response = await fetch(`${API_BASE}/chat/history`, { method: "DELETE" });
        return await response.json();
    } catch (e) {
        console.error(e);
        return { error: true };
    }
};

export const uploadFile = async (file) => {
    try {
        const formData = new FormData();
        formData.append("file", file);
        const response = await fetch(`${API_BASE}/upload`, {
            method: "POST",
            body: formData
        });
        return await response.json();
    } catch (e) {
        console.error(e);
        return { message: "Error uploading file. Make sure backend is running." };
    }
};

export const getIntegrationStatus = async () => {
    try {
        const response = await fetch(`${API_BASE}/integrations/status`);
        if (!response.ok) throw new Error("Failed to fetch integration status");
        return await response.json();
    } catch (e) {
        console.error(e);
        return {
            gmail: { connected: false, email: null },
            drive: { connected: false, email: null },
            uplink: { active: false, lastSyncedAt: null, lastSyncMessage: null }
        };
    }
};

async function postAction(endpoint, fallbackError) {
    try {
        const response = await fetch(`${API_BASE}${endpoint}`, { method: "POST" });
        const data = await response.json();
        if (!response.ok) {
            return { error: true, message: data.detail || fallbackError };
        }
        return { error: false, ...data };
    } catch (e) {
        console.error(e);
        return { error: true, message: fallbackError };
    }
}

export const connectGmail = () => postAction("/integrations/gmail/connect", "Failed to connect Mail.");
export const disconnectGmail = () => postAction("/integrations/gmail/disconnect", "Failed to disconnect Mail.");
export const connectDrive = () => postAction("/integrations/drive/connect", "Failed to connect Google Drive.");
export const disconnectDrive = () => postAction("/integrations/drive/disconnect", "Failed to disconnect Google Drive.");
export const connectUplink = () => postAction("/integrations/uplink/connect", "Failed to connect Sync Uplink.");
export const disconnectUplink = () => postAction("/integrations/uplink/disconnect", "Failed to disconnect Sync Uplink.");

export const syncIntegrations = async () => {
    try {
        const response = await fetch(`${API_BASE}/integrations/sync`);
        const data = await response.json();
        if (!response.ok) {
            return { error: true, message: data.detail || "Error syncing." };
        }
        return { error: false, ...data };
    } catch (e) {
        console.error(e);
        return { error: true, message: "Error syncing integrations." };
    }
};

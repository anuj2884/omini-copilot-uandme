import express from 'express';
import {
    fetch_real_emails,
    fetch_real_drive_files,
    connectGmail,
    connectDrive,
    connectAllGoogleServices,
    disconnectGoogleService
} from '../integrations/googleAuth.js';
import { get_mock_gmail, get_mock_gdrive } from '../integrations/mockServices.js';
import { ingest_documents, remove_vectors_by_source } from '../rag/ingestion.js';
import {
    hasCredentials,
    getIntegrationState,
    setIntegrationState,
    isGmailConnected,
    isDriveConnected
} from '../integrations/integrationState.js';

const router = express.Router();

async function syncGmailOnly() {
    if (hasCredentials()) {
        const gmailData = await fetch_real_emails();
        remove_vectors_by_source('gmail');
        if (gmailData.length > 0) {
            await ingest_documents(gmailData, 'gmail');
        }
        return gmailData.length;
    }
    const gmailData = get_mock_gmail();
    remove_vectors_by_source('gmail');
    await ingest_documents(gmailData, 'gmail');
    return gmailData.length;
}

async function syncDriveOnly() {
    let driveData = [];
    if (hasCredentials()) {
        try {
            driveData = await fetch_real_drive_files();
        } catch (driveErr) {
            console.warn("Real Google Drive sync failed (possibly API not enabled). Falling back to mock Drive data.", driveErr.message);
            driveData = get_mock_gdrive();
        }
    } else {
        driveData = get_mock_gdrive();
    }
    remove_vectors_by_source('drive');
    if (driveData.length > 0) {
        await ingest_documents(driveData, 'drive');
    }
    return driveData.length;
}

function buildStatusPayload() {
    const state = getIntegrationState();
    const gmailConnected = isGmailConnected();
    const driveConnected = isDriveConnected();
    return {
        gmail: {
            connected: gmailConnected,
            email: gmailConnected ? state.gmailEmail : null
        },
        drive: {
            connected: driveConnected,
            email: driveConnected ? state.driveEmail : null
        },
        uplink: {
            active: gmailConnected || driveConnected,
            lastSyncedAt: state.lastSyncedAt || null,
            lastSyncMessage: state.lastSyncMessage || null
        }
    };
}

router.get('/status', (req, res) => {
    res.json(buildStatusPayload());
});

router.get('/gmail/search', async (req, res) => {
    if (!isGmailConnected()) {
        return res.status(400).json({ detail: "Mail is disconnected. Connect Mail first." });
    }
    try {
        const fromDate = req.query.fromDate || null;
        const toDate = req.query.toDate || null;
        const q = req.query.q || '';

        if (hasCredentials()) {
            const emails = await fetch_real_emails({ fromDate, toDate, query: q, maxResults: 100 });
            return res.json({ count: emails.length, emails });
        }

        const mockEmails = get_mock_gmail();
        return res.json({
            count: mockEmails.length,
            emails: mockEmails.map(text => ({ text, date: new Date().toISOString().slice(0, 10) }))
        });
    } catch (e) {
        console.error("Error searching Gmail by date:", e);
        res.status(500).json({ detail: e.message || "Failed to search emails." });
    }
});

router.post('/gmail/connect', async (req, res) => {
    try {
        if (hasCredentials()) {
            const { email } = await connectGmail();
            setIntegrationState({ gmail: true, gmailEmail: email });

            let emailCount = 0;
            try {
                emailCount = await syncGmailOnly();
            } catch (syncErr) {
                console.warn("Mail connected, but initial email sync failed:", syncErr.message);
            }

            return res.json({
                connected: true,
                email,
                emailCount,
                status: buildStatusPayload(),
                message: email
                    ? `Mail connected (${email}) and synced ${emailCount} emails.`
                    : `Mail connected and synced ${emailCount} emails.`
            });
        } else {
            setIntegrationState({ gmail: true, gmailEmail: 'demo@gmail.com' });
            const emailCount = await syncGmailOnly();
            return res.json({
                connected: true,
                email: 'demo@gmail.com',
                emailCount,
                status: buildStatusPayload(),
                message: `Mail connected in Demo Mode and synced ${emailCount} emails.`
            });
        }
    } catch (e) {
        console.error("Error connecting Gmail:", e);
        res.status(500).json({ detail: e.message || "Failed to connect Mail." });
    }
});

router.post('/gmail/disconnect', async (req, res) => {
    try {
        await disconnectGoogleService('gmail');
        setIntegrationState({ gmail: false, gmailEmail: null });
        const removed = remove_vectors_by_source('gmail');
        res.json({
            connected: false,
            email: null,
            removedChunks: removed,
            status: buildStatusPayload(),
            message: "Mail disconnected and cached email data cleared."
        });
    } catch (e) {
        console.error("Error disconnecting Gmail:", e);
        res.status(500).json({ detail: e.message || "Failed to disconnect Mail." });
    }
});

router.post('/drive/connect', async (req, res) => {
    try {
        if (hasCredentials()) {
            const { email } = await connectDrive();
            setIntegrationState({ drive: true, driveEmail: email });

            let fileCount = 0;
            try {
                fileCount = await syncDriveOnly();
            } catch (syncErr) {
                console.warn("Drive connected, but initial Drive sync failed:", syncErr.message);
            }

            return res.json({
                connected: true,
                email,
                fileCount,
                status: buildStatusPayload(),
                message: email
                    ? `Google Drive connected (${email}) and synced ${fileCount} files.`
                    : `Google Drive connected and synced ${fileCount} files.`
            });
        } else {
            setIntegrationState({ drive: true, driveEmail: 'demo@gmail.com' });
            const fileCount = await syncDriveOnly();
            return res.json({
                connected: true,
                email: 'demo@gmail.com',
                fileCount,
                status: buildStatusPayload(),
                message: `Google Drive connected in Demo Mode and synced ${fileCount} files.`
            });
        }
    } catch (e) {
        console.error("Error connecting Google Drive:", e);
        res.status(500).json({ detail: e.message || "Failed to connect Google Drive." });
    }
});

router.post('/drive/disconnect', async (req, res) => {
    try {
        await disconnectGoogleService('drive');
        setIntegrationState({ drive: false, driveEmail: null });
        const removed = remove_vectors_by_source('drive');
        res.json({
            connected: false,
            email: null,
            removedChunks: removed,
            status: buildStatusPayload(),
            message: "Google Drive disconnected and cached Drive data cleared."
        });
    } catch (e) {
        console.error("Error disconnecting Google Drive:", e);
        res.status(500).json({ detail: e.message || "Failed to disconnect Google Drive." });
    }
});

router.post('/drive/toggle', async (req, res) => {
    try {
        const current = isDriveConnected();
        const next = typeof req.body?.enabled === 'boolean' ? req.body.enabled : !current;
        if (next) {
            if (hasCredentials()) {
                const { email } = await connectDrive();
                setIntegrationState({ drive: true, driveEmail: email });
            } else {
                setIntegrationState({ drive: true, driveEmail: 'demo@gmail.com' });
            }
            const fileCount = await syncDriveOnly();
            return res.json({
                connected: true,
                fileCount,
                status: buildStatusPayload(),
                message: `Google Drive connected and synced ${fileCount} files.`
            });
        } else {
            await disconnectGoogleService('drive');
            setIntegrationState({ drive: false, driveEmail: null });
            remove_vectors_by_source('drive');
            return res.json({
                connected: false,
                status: buildStatusPayload(),
                message: "Google Drive disconnected and cached Drive data cleared."
            });
        }
    } catch (e) {
        console.error("Error toggling Drive:", e);
        res.status(500).json({ detail: e.message });
    }
});

router.post('/uplink/connect', async (req, res) => {
    try {
        let emailCount = 0;
        let fileCount = 0;

        if (hasCredentials()) {
            const { email } = await connectAllGoogleServices();
            setIntegrationState({
                gmail: true,
                gmailEmail: email,
                drive: true,
                driveEmail: email
            });
        } else {
            setIntegrationState({
                gmail: true,
                gmailEmail: 'demo@gmail.com',
                drive: true,
                driveEmail: 'demo@gmail.com'
            });
        }

        emailCount = await syncGmailOnly();
        fileCount = await syncDriveOnly();

        const msg = `Uplink connected: synced ${emailCount} emails and ${fileCount} Drive files.`;
        setIntegrationState({
            lastSyncedAt: new Date().toISOString(),
            lastSyncMessage: msg
        });

        res.json({
            connected: true,
            emailCount,
            fileCount,
            status: buildStatusPayload(),
            message: msg
        });
    } catch (e) {
        console.error("Error connecting Uplink:", e);
        res.status(500).json({ detail: e.message || "Failed to connect Uplink." });
    }
});

router.post('/uplink/disconnect', async (req, res) => {
    try {
        await disconnectGoogleService('gmail');
        await disconnectGoogleService('drive');
        setIntegrationState({
            gmail: false,
            gmailEmail: null,
            drive: false,
            driveEmail: null,
            lastSyncedAt: null,
            lastSyncMessage: null
        });
        const removedGmail = remove_vectors_by_source('gmail');
        const removedDrive = remove_vectors_by_source('drive');

        res.json({
            connected: false,
            removedChunks: removedGmail + removedDrive,
            status: buildStatusPayload(),
            message: "Sync Uplink disconnected (Mail & Google Drive offline, cached data cleared)."
        });
    } catch (e) {
        console.error("Error disconnecting Uplink:", e);
        res.status(500).json({ detail: e.message || "Failed to disconnect Uplink." });
    }
});

router.get('/sync', async (req, res) => {
    const gmailConnected = isGmailConnected();
    const driveConnected = isDriveConnected();

    if (!gmailConnected && !driveConnected) {
        return res.status(400).json({
            detail: "No modules connected. Connect Mail or Google Drive first."
        });
    }

    try {
        const parts = [];
        let emailCount = 0;
        let fileCount = 0;

        if (gmailConnected) {
            emailCount = await syncGmailOnly();
            parts.push(`${emailCount} emails`);
        }

        if (driveConnected) {
            fileCount = await syncDriveOnly();
            parts.push(`${fileCount} Drive files`);
        }

        const msg = `Successfully synced ${parts.join(' and ')}.`;
        setIntegrationState({
            lastSyncedAt: new Date().toISOString(),
            lastSyncMessage: msg
        });

        res.json({
            emailCount,
            fileCount,
            status: buildStatusPayload(),
            message: msg
        });
    } catch (e) {
        console.error("Error during sync:", e);
        res.status(500).json({ detail: e.message || "Error syncing integrations." });
    }
});

export default router;

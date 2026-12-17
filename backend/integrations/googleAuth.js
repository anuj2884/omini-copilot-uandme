import fs from 'fs';
import path from 'path';
import http from 'http';
import { fileURLToPath } from 'url';
import { google } from 'googleapis';
import open from 'open';
import { getTokenPath, migrateLegacyTokenIfNeeded } from './integrationState.js';
import { toLocalIsoDate } from '../rag/ingestion.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SCOPES = [
    'https://www.googleapis.com/auth/gmail.readonly',
    'https://www.googleapis.com/auth/drive.readonly'
];

const CREDENTIALS_PATH = path.join(__dirname, '../credentials.json');

function getGoogleOAuth2Client() {
    if (!fs.existsSync(CREDENTIALS_PATH)) {
        throw new Error("Missing credentials.json from Google Cloud Console. Follow setup guide to fetch real data.");
    }
    const creds = JSON.parse(fs.readFileSync(CREDENTIALS_PATH, 'utf-8'));
    const { client_id, client_secret, redirect_uris } = creds.installed;
    const redirectUri = redirect_uris[0] || 'http://localhost';
    return new google.auth.OAuth2(client_id, client_secret, redirectUri);
}

const activeAuth = {
    gmail: { server: null, promise: null },
    drive: { server: null, promise: null },
    all: { server: null, promise: null }
};

async function authenticate(oauth2Client, tokenPaths, service = 'gmail') {
    const slot = activeAuth[service] || activeAuth.gmail;
    if (slot.promise) {
        return slot.promise;
    }

    const paths = Array.isArray(tokenPaths) ? tokenPaths : [tokenPaths];
    const label = service === 'all'
        ? 'Gmail & Google Drive'
        : (service === 'drive' ? 'Google Drive' : 'Mail');
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5174';

    slot.promise = new Promise((resolve, reject) => {
        let settled = false;
        const finish = (err, result) => {
            if (settled) return;
            settled = true;
            clearTimeout(timeoutId);
            if (slot.server) {
                try { slot.server.close(); } catch {}
                slot.server = null;
            }
            slot.promise = null;
            if (err) reject(err);
            else resolve(result);
        };

        const server = http.createServer(async (req, res) => {
            try {
                if (req.url && req.url.indexOf('code=') > -1) {
                    const urlObj = new URL(req.url, `http://${req.headers.host}`);
                    const code = urlObj.searchParams.get('code');

                    const { tokens } = await oauth2Client.getToken(code);
                    oauth2Client.setCredentials(tokens);

                    const serialized = JSON.stringify(tokens, null, 2);
                    for (const p of paths) {
                        fs.writeFileSync(p, serialized, 'utf-8');
                    }

                    res.writeHead(302, { Location: `${frontendUrl}/?auth=connected` });
                    res.end();

                    finish(null, oauth2Client);
                } else if (req.url && req.url.indexOf('error=') > -1) {
                    const urlObj = new URL(req.url, `http://${req.headers.host}`);
                    const authErr = urlObj.searchParams.get('error') || 'access_denied';
                    res.writeHead(302, { Location: `${frontendUrl}/?auth=cancelled` });
                    res.end();
                    finish(new Error(`Google authentication cancelled: ${authErr}`));
                } else {
                    res.writeHead(404);
                    res.end('Not found');
                }
            } catch (err) {
                res.writeHead(500);
                res.end('Authentication failed');
                finish(err);
            }
        });

        slot.server = server;

        const timeoutId = setTimeout(() => {
            finish(new Error('Google authentication timed out. Please try connecting again.'));
        }, 180000);

        server.listen(0, '127.0.0.1', () => {
            const port = server.address().port;
            oauth2Client.redirectUri = `http://localhost:${port}`;

            const authUrl = oauth2Client.generateAuthUrl({
                access_type: 'offline',
                scope: SCOPES,
                prompt: 'select_account consent'
            });

            console.log(`Opening browser for ${label} Google Authentication: ${authUrl}`);
            open(authUrl);
        });
    });

    return slot.promise;
}

export async function disconnectGoogleService(service = 'gmail') {
    migrateLegacyTokenIfNeeded();
    for (const key of [service, 'all']) {
        const slot = activeAuth[key];
        if (slot?.server) {
            try { slot.server.close(); } catch {}
            slot.server = null;
            slot.promise = null;
        }
    }

    const tokenPath = getTokenPath(service);
    if (fs.existsSync(tokenPath)) {
        try {
            const tokens = JSON.parse(fs.readFileSync(tokenPath, 'utf-8'));
            if (tokens?.access_token && fs.existsSync(CREDENTIALS_PATH)) {
                const oauth2Client = getGoogleOAuth2Client();
                oauth2Client.setCredentials(tokens);
                oauth2Client.revokeToken(tokens.access_token).catch(() => {});
            }
        } catch (err) {
            console.warn(`Could not revoke ${service} Google token cleanly:`, err.message);
        }
        fs.unlinkSync(tokenPath);
        console.log(`Removed ${path.basename(tokenPath)} (${service} disconnected).`);
    }
}

export async function disconnectGoogleAuth() {
    await disconnectGoogleService('gmail');
}

export async function getGoogleServices(service = 'gmail') {
    migrateLegacyTokenIfNeeded();
    const tokenPath = getTokenPath(service);
    const oauth2Client = getGoogleOAuth2Client();

    if (fs.existsSync(tokenPath)) {
        const tokens = JSON.parse(fs.readFileSync(tokenPath, 'utf-8'));
        oauth2Client.setCredentials(tokens);
    }

    const expiryDate = oauth2Client.credentials?.expiry_date;
    const isTokenExpired = expiryDate ? expiryDate <= Date.now() : true;

    if (!oauth2Client.credentials || isTokenExpired) {
        if (oauth2Client.credentials?.refresh_token) {
            try {
                console.log(`Refreshing expired ${service} Google OAuth2 tokens...`);
                const { credentials } = await oauth2Client.refreshAccessToken();
                oauth2Client.setCredentials(credentials);
                fs.writeFileSync(tokenPath, JSON.stringify(credentials, null, 2), 'utf-8');
            } catch (err) {
                console.warn(`Failed to refresh ${service} token automatically, starting auth flow:`, err.message);
                await authenticate(oauth2Client, tokenPath, service);
            }
        } else {
            await authenticate(oauth2Client, tokenPath, service);
        }
    }

    const gmail = google.gmail({ version: 'v1', auth: oauth2Client });
    const drive = google.drive({ version: 'v3', auth: oauth2Client });

    return { gmail, drive };
}

export async function connectGmail() {
    const { gmail } = await getGoogleServices('gmail');
    let email = null;
    try {
        const profile = await gmail.users.getProfile({ userId: 'me' });
        email = profile?.data?.emailAddress || null;
    } catch (err) {
        console.warn("Could not fetch Gmail profile email:", err.message);
    }
    return { email };
}

export async function connectDrive() {
    const { drive, gmail } = await getGoogleServices('drive');
    let email = null;
    try {
        const about = await drive.about.get({ fields: 'user(emailAddress,displayName)' });
        email = about?.data?.user?.emailAddress || null;
    } catch (err) {
        console.warn("Could not fetch Drive user profile, trying Gmail profile:", err.message);
        try {
            const profile = await gmail.users.getProfile({ userId: 'me' });
            email = profile?.data?.emailAddress || null;
        } catch {}
    }
    return { email };
}

export async function connectAllGoogleServices() {
    migrateLegacyTokenIfNeeded();
    const gmailTokenPath = getTokenPath('gmail');
    const driveTokenPath = getTokenPath('drive');
    const oauth2Client = getGoogleOAuth2Client();

    // Reuse an existing token if one service is already connected; otherwise run ONE OAuth flow for both
    const existingTokenPath = fs.existsSync(gmailTokenPath)
        ? gmailTokenPath
        : (fs.existsSync(driveTokenPath) ? driveTokenPath : null);

    if (existingTokenPath) {
        const tokens = JSON.parse(fs.readFileSync(existingTokenPath, 'utf-8'));
        oauth2Client.setCredentials(tokens);
        const serialized = JSON.stringify(tokens, null, 2);
        if (!fs.existsSync(gmailTokenPath)) fs.writeFileSync(gmailTokenPath, serialized, 'utf-8');
        if (!fs.existsSync(driveTokenPath)) fs.writeFileSync(driveTokenPath, serialized, 'utf-8');
    }

    const expiryDate = oauth2Client.credentials?.expiry_date;
    const isTokenExpired = expiryDate ? expiryDate <= Date.now() : true;

    if (!oauth2Client.credentials || isTokenExpired) {
        if (oauth2Client.credentials?.refresh_token) {
            try {
                const { credentials } = await oauth2Client.refreshAccessToken();
                oauth2Client.setCredentials(credentials);
                const serialized = JSON.stringify(credentials, null, 2);
                fs.writeFileSync(gmailTokenPath, serialized, 'utf-8');
                fs.writeFileSync(driveTokenPath, serialized, 'utf-8');
            } catch {
                await authenticate(oauth2Client, [gmailTokenPath, driveTokenPath], 'all');
            }
        } else {
            await authenticate(oauth2Client, [gmailTokenPath, driveTokenPath], 'all');
        }
    }

    const gmail = google.gmail({ version: 'v1', auth: oauth2Client });
    let email = null;
    try {
        const profile = await gmail.users.getProfile({ userId: 'me' });
        email = profile?.data?.emailAddress || null;
    } catch {}

    return { email };
}

function shiftIsoDate(isoDate, days) {
    const d = new Date(`${isoDate}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
}

function toGmailQueryDate(isoDate) {
    return isoDate.replace(/-/g, '/');
}

export async function fetch_real_emails(options = {}) {
    const {
        maxResults = 100,
        fromDate = null,
        toDate = null,
        query = ''
    } = options;

    const { gmail } = await getGoogleServices('gmail');

    const queryParts = [];
    if (query && query.trim()) {
        queryParts.push(query.trim());
    }
    if (fromDate) {
        queryParts.push(`after:${toGmailQueryDate(shiftIsoDate(fromDate, -1))}`);
    }
    if (toDate) {
        queryParts.push(`before:${toGmailQueryDate(shiftIsoDate(toDate, 2))}`);
    }
    const q = queryParts.join(' ');

    console.log(`Listing up to ${maxResults} messages from Gmail${q ? ` (q="${q}")` : ''}...`);
    const listParams = {
        userId: 'me',
        maxResults
    };
    if (q) {
        listParams.q = q;
    }

    const res = await gmail.users.messages.list(listParams);

    const messages = res.data.messages || [];
    const emailsText = [];

    if (messages.length === 0) {
        return emailsText;
    }

    console.log(`Fetching details for ${messages.length} emails...`);
    const chunkSize = 20;

    for (let i = 0; i < messages.length; i += chunkSize) {
        const chunk = messages.slice(i, i + chunkSize);
        const promises = chunk.map(async (message) => {
            try {
                const msgRes = await gmail.users.messages.get({
                    userId: 'me',
                    id: message.id,
                    format: 'metadata',
                    metadataHeaders: ['Subject', 'From', 'Date']
                });

                const headers = msgRes.data.payload?.headers || [];
                let subject = "No Subject";
                let sender = "Unknown";
                let dateRaw = "";

                for (const header of headers) {
                    const name = header.name.toLowerCase();
                    if (name === 'subject') {
                        subject = header.value;
                    } else if (name === 'from') {
                        sender = header.value;
                    } else if (name === 'date') {
                        dateRaw = header.value;
                    }
                }

                let isoDate = toLocalIsoDate();
                if (dateRaw) {
                    const parsed = new Date(dateRaw);
                    if (!Number.isNaN(parsed.getTime())) {
                        isoDate = toLocalIsoDate(parsed);
                    }
                } else if (msgRes.data.internalDate) {
                    const parsed = new Date(Number(msgRes.data.internalDate));
                    if (!Number.isNaN(parsed.getTime())) {
                        isoDate = toLocalIsoDate(parsed);
                    }
                }

                if (fromDate && isoDate < fromDate) return null;
                if (toDate && isoDate > toDate) return null;

                const snippet = msgRes.data.snippet || "";
                return {
                    text: `From: ${sender}\nSubject: ${subject}\nDate: ${isoDate}${dateRaw ? ` (${dateRaw})` : ''}\nBody Preview: ${snippet}`,
                    date: isoDate
                };
            } catch (e) {
                console.error(`Error fetching email details for id ${message.id}:`, e.message);
                return null;
            }
        });

        const results = await Promise.all(promises);
        emailsText.push(...results.filter(r => r !== null));

        await new Promise(resolve => setTimeout(resolve, 100));
    }

    return emailsText;
}

export async function fetch_real_drive_files(options = {}) {
    const { pageSize = 50 } = options;
    const { drive } = await getGoogleServices('drive');

    console.log(`Listing up to ${pageSize} files from Google Drive...`);
    const res = await drive.files.list({
        pageSize,
        fields: 'files(id, name, mimeType, description, modifiedTime)',
        q: "mimeType = 'application/vnd.google-apps.document' or mimeType = 'text/plain'"
    });

    const files = res.data.files || [];
    const filesText = [];

    for (const file of files) {
        const isoDate = file.modifiedTime
            ? toLocalIsoDate(new Date(file.modifiedTime))
            : toLocalIsoDate();
        filesText.push({
            text: `File Name: ${file.name}\nType: ${file.mimeType}\nDate: ${isoDate}\nDescription: ${file.description || "N/A"}`,
            date: isoDate
        });
    }

    return filesText;
}

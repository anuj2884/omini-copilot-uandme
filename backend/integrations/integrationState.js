import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import settings from '../config/settings.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const STATE_PATH = path.join(settings.VECTOR_INDEX_PATH, 'integrations_state.json');
const LEGACY_TOKEN_PATH = path.join(__dirname, '../token.json');
const GMAIL_TOKEN_PATH = path.join(__dirname, '../token_gmail.json');
const DRIVE_TOKEN_PATH = path.join(__dirname, '../token_drive.json');
const CREDENTIALS_PATH = path.join(__dirname, '../credentials.json');

export function hasCredentials() {
    return fs.existsSync(CREDENTIALS_PATH);
}

export function getTokenPath(service = 'gmail') {
    return service === 'drive' ? DRIVE_TOKEN_PATH : GMAIL_TOKEN_PATH;
}

export function migrateLegacyTokenIfNeeded() {
    if (!fs.existsSync(LEGACY_TOKEN_PATH)) {
        return;
    }
    try {
        const tokenContent = fs.readFileSync(LEGACY_TOKEN_PATH, 'utf-8');
        let parsedState = {};
        if (fs.existsSync(STATE_PATH)) {
            try {
                parsedState = JSON.parse(fs.readFileSync(STATE_PATH, 'utf-8'));
            } catch {}
        }

        if (!fs.existsSync(GMAIL_TOKEN_PATH) && parsedState.gmail !== false) {
            fs.writeFileSync(GMAIL_TOKEN_PATH, tokenContent, 'utf-8');
        }
        if (!fs.existsSync(DRIVE_TOKEN_PATH) && parsedState.drive !== false) {
            fs.writeFileSync(DRIVE_TOKEN_PATH, tokenContent, 'utf-8');
        }
        fs.unlinkSync(LEGACY_TOKEN_PATH);
    } catch (e) {
        console.warn('Could not migrate legacy token.json:', e.message);
    }
}

export function hasToken(service = 'gmail') {
    migrateLegacyTokenIfNeeded();
    return fs.existsSync(getTokenPath(service));
}

export function getIntegrationState() {
    migrateLegacyTokenIfNeeded();

    const defaultState = {
        gmail: hasCredentials() ? hasToken('gmail') : true,
        gmailEmail: null,
        drive: hasCredentials() ? hasToken('drive') : true,
        driveEmail: null,
        lastSyncedAt: null,
        lastSyncMessage: null
    };

    if (!fs.existsSync(STATE_PATH)) {
        return defaultState;
    }

    try {
        const parsed = JSON.parse(fs.readFileSync(STATE_PATH, 'utf-8'));
        return {
            gmail: typeof parsed.gmail === 'boolean' ? parsed.gmail : defaultState.gmail,
            gmailEmail: parsed.gmailEmail || null,
            drive: typeof parsed.drive === 'boolean' ? parsed.drive : defaultState.drive,
            driveEmail: parsed.driveEmail || null,
            lastSyncedAt: parsed.lastSyncedAt || null,
            lastSyncMessage: parsed.lastSyncMessage || null
        };
    } catch (e) {
        console.warn('Failed to read integrations_state.json, using defaults:', e.message);
        return defaultState;
    }
}

export function setIntegrationState(partial) {
    fs.mkdirSync(settings.VECTOR_INDEX_PATH, { recursive: true });
    const current = getIntegrationState();
    const updated = { ...current, ...partial };
    fs.writeFileSync(STATE_PATH, JSON.stringify(updated, null, 2), 'utf-8');
    return updated;
}

export function isGmailConnected() {
    const state = getIntegrationState();
    if (hasCredentials()) {
        return Boolean(state.gmail && hasToken('gmail'));
    }
    return Boolean(state.gmail);
}

export function isDriveConnected() {
    const state = getIntegrationState();
    if (hasCredentials()) {
        return Boolean(state.drive && hasToken('drive'));
    }
    return Boolean(state.drive);
}

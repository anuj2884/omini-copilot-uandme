import React, { useState, useEffect } from 'react';
import {
    syncIntegrations,
    getIntegrationStatus,
    connectGmail,
    disconnectGmail,
    connectDrive,
    disconnectDrive,
    connectUplink,
    disconnectUplink
} from '../services/api';

const Sidebar = ({ onNewSession, onSystemNotice }) => {
    const [syncStatus, setSyncStatus] = useState("Idle");
    const [mailBusy, setMailBusy] = useState(false);
    const [driveBusy, setDriveBusy] = useState(false);
    const [uplinkBusy, setUplinkBusy] = useState(false);

    const [gmailConnected, setGmailConnected] = useState(false);
    const [gmailEmail, setGmailEmail] = useState(null);
    const [driveConnected, setDriveConnected] = useState(false);
    const [driveEmail, setDriveEmail] = useState(null);
    const [lastSyncedAt, setLastSyncedAt] = useState(null);

    const applyStatusPayload = (res) => {
        if (!res) return;
        setGmailConnected(Boolean(res?.gmail?.connected));
        setGmailEmail(res?.gmail?.email || null);
        setDriveConnected(Boolean(res?.drive?.connected));
        setDriveEmail(res?.drive?.email || null);
        setLastSyncedAt(res?.uplink?.lastSyncedAt || null);
    };

    const refreshStatus = async () => {
        const res = await getIntegrationStatus();
        applyStatusPayload(res);
    };

    useEffect(() => {
        refreshStatus();
        const onFocus = () => refreshStatus();
        window.addEventListener('focus', onFocus);
        return () => window.removeEventListener('focus', onFocus);
    }, []);

    const uplinkActive = gmailConnected || driveConnected;
    const bothConnected = gmailConnected && driveConnected;

    const handleMailAction = async () => {
        if (mailBusy || uplinkBusy) return;
        setMailBusy(true);
        try {
            const res = gmailConnected ? await disconnectGmail() : await connectGmail();
            if (!res.error) {
                if (res.status) applyStatusPayload(res.status);
                else {
                    setGmailConnected(!gmailConnected);
                    setGmailEmail(res.email || null);
                }
                onSystemNotice?.(res.message || (gmailConnected ? "Mail disconnected." : "Mail connected."));
            } else {
                onSystemNotice?.(res.message || "Mail action failed.");
            }
        } finally {
            setMailBusy(false);
        }
    };

    const handleDriveAction = async () => {
        if (driveBusy || uplinkBusy) return;
        setDriveBusy(true);
        try {
            const res = driveConnected ? await disconnectDrive() : await connectDrive();
            if (!res.error) {
                if (res.status) applyStatusPayload(res.status);
                else {
                    setDriveConnected(!driveConnected);
                    setDriveEmail(res.email || null);
                }
                onSystemNotice?.(res.message || (driveConnected ? "Google Drive disconnected." : "Google Drive connected."));
            } else {
                onSystemNotice?.(res.message || "Google Drive action failed.");
            }
        } finally {
            setDriveBusy(false);
        }
    };

    const handleSync = async () => {
        if (syncStatus === "Syncing..." || uplinkBusy) return;
        setSyncStatus("Syncing...");
        const res = await syncIntegrations();
        if (res.error) {
            setSyncStatus("Error!");
            onSystemNotice?.(res.message || "Error syncing integrations.");
        } else {
            setSyncStatus("Synced");
            if (res.status) applyStatusPayload(res.status);
            if (res.message) onSystemNotice?.(res.message);
        }
        setTimeout(() => setSyncStatus("Idle"), 3000);
    };

    const handleConnectAll = async () => {
        if (uplinkBusy || mailBusy || driveBusy) return;
        setUplinkBusy(true);
        try {
            const res = await connectUplink();
            if (!res.error) {
                if (res.status) applyStatusPayload(res.status);
                onSystemNotice?.(res.message || "Gmail & Google Drive connected.");
            } else {
                onSystemNotice?.(res.message || "Failed to connect Gmail & Drive.");
            }
        } finally {
            setUplinkBusy(false);
        }
    };

    const handleDisconnectAll = async () => {
        if (uplinkBusy || mailBusy || driveBusy) return;
        setUplinkBusy(true);
        try {
            const res = await disconnectUplink();
            if (!res.error) {
                if (res.status) applyStatusPayload(res.status);
                onSystemNotice?.(res.message || "Sync Uplink disconnected.");
            } else {
                onSystemNotice?.(res.message || "Sync Uplink action failed.");
            }
        } finally {
            setUplinkBusy(false);
        }
    };

    const formattedSyncTime = lastSyncedAt
        ? new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : null;

    return (
        <div className="glass w-64 h-screen p-6 flex flex-col hidden md:flex border-r border-cyan-500/30 shadow-[4px_0_24px_rgba(0,255,255,0.05)] relative z-20">
            <h1 className="text-2xl font-black bg-gradient-to-r from-cyan-400 to-pink-500 bg-clip-text text-transparent mb-6 font-orbitron uppercase tracking-widest drop-shadow-[0_0_10px_rgba(0,255,255,0.6)]">
                OMNI-CORE
            </h1>

            <div className="flex-1 overflow-y-auto scrollbar-hide">
                <h3 className="text-[10px] font-bold text-cyan-500/70 font-orbitron uppercase tracking-[0.2em] mb-3">MODULES UPLINK</h3>

                <div className="space-y-3 mb-4">
                    {/* Mail (Gmail) Card */}
                    <div className={`p-3 rounded-md border transition-all duration-300 ${gmailConnected ? 'bg-cyan-500/10 border-cyan-500/50 text-cyan-50 shadow-[inset_0_0_15px_rgba(0,255,255,0.1)]' : 'bg-[#0a0a0f]/60 border-slate-800 text-slate-400'}`}>
                        <div className="flex items-center justify-between text-sm font-medium mb-2">
                            <div className="flex items-center space-x-2.5">
                                <span className={`w-2 h-2 rounded-sm ${gmailConnected ? 'bg-cyan-400 shadow-[0_0_10px_rgba(0,255,255,1)]' : 'bg-pink-500/70'}`}></span>
                                <span className={gmailConnected ? "font-bold tracking-wide" : "tracking-wide"}>Mail (Gmail)</span>
                            </div>
                            <span className={`text-[9px] font-orbitron uppercase tracking-wider px-1.5 py-0.5 rounded-sm ${gmailConnected ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'bg-slate-800 text-slate-400 border border-slate-700'}`}>
                                {gmailConnected ? 'ONLINE' : 'OFFLINE'}
                            </span>
                        </div>
                        {gmailConnected && gmailEmail && (
                            <p className="text-[11px] text-cyan-300/80 truncate mb-2" title={gmailEmail}>
                                {gmailEmail}
                            </p>
                        )}
                        <button
                            type="button"
                            onClick={handleMailAction}
                            disabled={mailBusy || uplinkBusy}
                            className={`w-full py-1.5 px-2.5 rounded text-[10px] font-orbitron font-bold uppercase tracking-widest transition-all duration-300 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                                gmailConnected
                                    ? 'bg-pink-500/15 hover:bg-pink-500/25 text-pink-300 border border-pink-500/40'
                                    : 'bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-400/50 shadow-[0_0_10px_rgba(0,255,255,0.2)]'
                            }`}
                        >
                            {mailBusy
                                ? (gmailConnected ? 'DISCONNECTING...' : 'CONNECTING...')
                                : (gmailConnected ? 'DISCONNECT MAIL' : 'CONNECT MAIL')}
                        </button>
                    </div>

                    {/* Google Drive Card */}
                    <div className={`p-3 rounded-md border transition-all duration-300 ${driveConnected ? 'bg-cyan-500/10 border-cyan-500/50 text-cyan-50 shadow-[inset_0_0_15px_rgba(0,255,255,0.1)]' : 'bg-[#0a0a0f]/60 border-slate-800 text-slate-400'}`}>
                        <div className="flex items-center justify-between text-sm font-medium mb-2">
                            <div className="flex items-center space-x-2.5">
                                <span className={`w-2 h-2 rounded-sm ${driveConnected ? 'bg-cyan-400 shadow-[0_0_10px_rgba(0,255,255,1)]' : 'bg-pink-500/70'}`}></span>
                                <span className={driveConnected ? "font-bold tracking-wide" : "tracking-wide"}>Google Drive</span>
                            </div>
                            <span className={`text-[9px] font-orbitron uppercase tracking-wider px-1.5 py-0.5 rounded-sm ${driveConnected ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'bg-slate-800 text-slate-400 border border-slate-700'}`}>
                                {driveConnected ? 'ONLINE' : 'OFFLINE'}
                            </span>
                        </div>
                        {driveConnected && driveEmail && (
                            <p className="text-[11px] text-cyan-300/80 truncate mb-2" title={driveEmail}>
                                {driveEmail}
                            </p>
                        )}
                        <button
                            type="button"
                            onClick={handleDriveAction}
                            disabled={driveBusy || uplinkBusy}
                            className={`w-full py-1.5 px-2.5 rounded text-[10px] font-orbitron font-bold uppercase tracking-widest transition-all duration-300 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                                driveConnected
                                    ? 'bg-pink-500/15 hover:bg-pink-500/25 text-pink-300 border border-pink-500/40'
                                    : 'bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-400/50 shadow-[0_0_10px_rgba(0,255,255,0.2)]'
                            }`}
                        >
                            {driveBusy
                                ? (driveConnected ? 'DISCONNECTING...' : 'CONNECTING...')
                                : (driveConnected ? 'DISCONNECT DRIVE' : 'CONNECT DRIVE')}
                        </button>
                    </div>

                    {/* Sync Uplink Card */}
                    <div className={`p-3 rounded-md border transition-all duration-300 ${uplinkActive ? 'bg-cyan-500/10 border-cyan-500/50 text-cyan-50 shadow-[inset_0_0_15px_rgba(0,255,255,0.1)]' : 'bg-[#0a0a0f]/60 border-slate-800 text-slate-400'}`}>
                        <div className="flex items-center justify-between text-sm font-medium mb-2">
                            <div className="flex items-center space-x-2.5">
                                <span className={`w-2 h-2 rounded-sm ${uplinkActive ? 'bg-cyan-400 shadow-[0_0_10px_rgba(0,255,255,1)]' : 'bg-pink-500/70'}`}></span>
                                <span className={uplinkActive ? "font-bold tracking-wide" : "tracking-wide"}>Sync Uplink</span>
                            </div>
                            <span className={`text-[9px] font-orbitron uppercase tracking-wider px-1.5 py-0.5 rounded-sm ${uplinkActive ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'bg-slate-800 text-slate-400 border border-slate-700'}`}>
                                {uplinkActive ? 'ONLINE' : 'OFFLINE'}
                            </span>
                        </div>
                        {formattedSyncTime && uplinkActive && (
                            <p className="text-[11px] text-cyan-300/80 mb-2">
                                Last sync: {formattedSyncTime}
                            </p>
                        )}
                        <div className="space-y-2">
                            {!bothConnected && (
                                <button
                                    type="button"
                                    onClick={handleConnectAll}
                                    disabled={uplinkBusy || mailBusy || driveBusy}
                                    className="w-full py-2 px-2.5 rounded text-[10px] font-orbitron font-bold uppercase tracking-widest transition-all duration-300 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-400/50 shadow-[0_0_10px_rgba(0,255,255,0.2)]"
                                >
                                    {uplinkBusy ? 'CONNECTING...' : 'CONNECT GMAIL & DRIVE'}
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={handleSync}
                                disabled={syncStatus === "Syncing..." || uplinkBusy}
                                className="w-full font-orbitron tracking-widest py-2 px-3 rounded bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 text-[10px] font-bold transition-all duration-300 border border-cyan-500/40 hover:shadow-[0_0_12px_rgba(0,255,255,0.35)] cursor-pointer uppercase disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {syncStatus === "Syncing..." ? "ESTABLISHING..." :
                                 syncStatus === "Synced" ? "UPLINK ESTABLISHED" :
                                 syncStatus === "Error!" ? "UPLINK FAILED" :
                                 "SYNC UPLINK"}
                            </button>
                            {uplinkActive && (
                                <button
                                    type="button"
                                    onClick={handleDisconnectAll}
                                    disabled={uplinkBusy || mailBusy || driveBusy}
                                    className="w-full py-1.5 px-2.5 rounded text-[10px] font-orbitron font-bold uppercase tracking-widest transition-all duration-300 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed bg-pink-500/15 hover:bg-pink-500/25 text-pink-300 border border-pink-500/40"
                                >
                                    {uplinkBusy ? 'DISCONNECTING...' : 'DISCONNECT UPLINK'}
                                </button>
                            )}
                        </div>
                    </div>
                </div>

                <button
                    type="button"
                    onClick={onNewSession}
                    className="w-full py-3 px-4 font-orbitron tracking-widest rounded-md bg-pink-500/10 hover:bg-pink-500/20 text-pink-400 text-xs font-bold transition-all duration-300 border border-pink-500/30 hover:shadow-[0_0_15px_rgba(236,72,153,0.4)] cursor-pointer uppercase">
                    NEW SESSION
                </button>
            </div>

            <div className="mt-auto pt-4 border-t border-cyan-500/20">
                <div className="flex items-center space-x-3">
                    <div className="w-10 h-10 rounded-sm bg-gradient-to-br from-cyan-500 to-pink-500 flex items-center justify-center text-sm font-black font-orbitron text-white shadow-[0_0_15px_rgba(0,255,255,0.5)] border border-white/20">
                        OP
                    </div>
                    <div>
                        <p className="text-sm font-bold text-cyan-50 uppercase tracking-widest">OPERATOR 1</p>
                        <p className="text-[10px] text-pink-400 font-orbitron uppercase tracking-widest hover:text-pink-300 transition-colors cursor-pointer drop-shadow-[0_0_5px_rgba(236,72,153,0.8)]">SYSTEM ADMIN</p>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Sidebar;

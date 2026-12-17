import React, { useState, useRef, useEffect } from 'react';
import MessageBubble from './MessageBubble';
import { chatWithBot, clearChatHistory, getChatHistory, uploadFile } from '../services/api';
import bgImage from '../assets/background.png';

const WELCOME_MESSAGE = {
    text: "Hello! I am Omni Copilot. New session initialized (previous chats cleared). I can search through your Gmail, Google Docs, and local files. What do you need?",
    isUser: false
};

const ChatInterface = ({ sessionKey = 0, onNewSession, systemNotice }) => {
    const [messages, setMessages] = useState([WELCOME_MESSAGE]);
    const [input, setInput] = useState("");
    const [loading, setLoading] = useState(false);
    const [dragActive, setDragActive] = useState(false);
    const [showDateSearch, setShowDateSearch] = useState(false);
    const [fromDate, setFromDate] = useState("");
    const [toDate, setToDate] = useState("");
    const messagesEndRef = useRef(null);
    const fileInputRef = useRef(null);

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    };

    // Whenever a new session starts (initial page load or New Session button), delete old chats and reset
    // Except when returning directly from OAuth redirect (?auth=connected / ?auth=cancelled)
    useEffect(() => {
        let active = true;
        const initSession = async () => {
            const params = new URLSearchParams(window.location.search);
            const authStatus = params.get('auth');

            if (sessionKey === 0 && (authStatus === 'connected' || authStatus === 'cancelled')) {
                window.history.replaceState({}, '', '/');
                setLoading(true);
                const hist = await getChatHistory();
                if (!active) return;

                const formatted = [WELCOME_MESSAGE];
                if (Array.isArray(hist) && hist.length > 0) {
                    hist.forEach(h => {
                        if (h.user_msg) formatted.push({ text: h.user_msg, isUser: true });
                        if (h.bot_msg) formatted.push({ text: h.bot_msg, isUser: false });
                    });
                }
                formatted.push({
                    text: authStatus === 'connected'
                        ? '[System]: Connected to Gmail & Google Drive!'
                        : '[System]: Google authentication was cancelled.',
                    isUser: false
                });
                setMessages(formatted);
                setLoading(false);
                return;
            }

            setLoading(true);
            await clearChatHistory();
            if (active) {
                setMessages([WELCOME_MESSAGE]);
                setLoading(false);
            }
        };
        initSession();
        return () => { active = false; };
    }, [sessionKey]);

    useEffect(() => {
        if (systemNotice?.text) {
            setMessages(prev => [...prev, { text: `[System]: ${systemNotice.text}`, isUser: false }]);
        }
    }, [systemNotice]);

    useEffect(() => {
        scrollToBottom();
    }, [messages]);

    const handleSend = async (e) => {
        e.preventDefault();
        if (!input.trim()) return;

        const userMsg = input.trim();
        setInput("");

        const dateLabel = (fromDate || toDate)
            ? ` [Date: ${fromDate || '...'} to ${toDate || '...'}]`
            : "";
        const newMessages = [...messages, { text: `${userMsg}${dateLabel}`, isUser: true }];
        setMessages(newMessages);
        setLoading(true);

        const data = await chatWithBot(userMsg, { fromDate, toDate });

        setMessages([...newMessages, { text: data.response || data.detail || "Something went wrong", isUser: false }]);
        setLoading(false);
    };

    const handleSearchByDate = async () => {
        if ((!fromDate && !toDate) || loading) return;
        const rangeLabel = fromDate && toDate && fromDate !== toDate
            ? `from ${fromDate} to ${toDate}`
            : `on ${fromDate || toDate}`;
        const query = `Show and summarize my emails and files ${rangeLabel}`;

        const newMessages = [...messages, { text: `Search by Date (${fromDate || '...'} to ${toDate || '...'})`, isUser: true }];
        setMessages(newMessages);
        setLoading(true);

        const data = await chatWithBot(query, { fromDate, toDate });
        setMessages([...newMessages, { text: data.response || data.detail || "Something went wrong", isUser: false }]);
        setLoading(false);
    };

    const handleFileUpload = async (file) => {
        setLoading(true);
        const response = await uploadFile(file);
        setMessages(prev => [...prev, { text: `[System]: ${response.message || 'File uploaded successfully'}`, isUser: false }]);
        setLoading(false);
    };

    const handleDrag = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.type === "dragenter" || e.type === "dragover") {
            setDragActive(true);
        } else if (e.type === "dragleave") {
            setDragActive(false);
        }
    };

    const handleDrop = async (e) => {
        e.preventDefault();
        e.stopPropagation();
        setDragActive(false);
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
            await handleFileUpload(e.dataTransfer.files[0]);
        }
    };

    return (
        <div
            className="flex flex-col h-screen flex-1 bg-[#050505] relative shadow-[inset_0_0_100px_rgba(0,255,255,0.03)]"
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
        >
            <div className="absolute inset-0 z-0 flex items-center justify-center pointer-events-none overflow-hidden opacity-30 mix-blend-screen">
                <img src={bgImage} alt="Background" className="w-full h-full object-cover" />
            </div>
            {dragActive && (
                <div className="absolute inset-0 z-50 bg-indigo-500/20 backdrop-blur-sm border-2 border-dashed border-indigo-400 m-4 rounded-3xl flex items-center justify-center">
                    <p className="text-2xl font-bold text-indigo-300 pointer-events-none animate-pulse">Drop PDF or TXT file here to upload</p>
                </div>
            )}

            <div className="relative z-10 border-b border-cyan-500/20 bg-[#05050a]/70 backdrop-blur-md">
                <div className="flex items-center justify-between px-6 py-3">
                    <div className="flex items-center space-x-2">
                        <span className="w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(0,255,255,0.9)]"></span>
                        <span className="text-[11px] font-orbitron uppercase tracking-[0.2em] text-cyan-300/80">
                            ACTIVE SESSION
                        </span>
                    </div>
                    <div className="flex items-center space-x-2">
                        <button
                            type="button"
                            onClick={() => setShowDateSearch(prev => !prev)}
                            className={`px-3 py-1.5 rounded text-[10px] font-orbitron font-bold uppercase tracking-widest border transition-all cursor-pointer ${
                                (fromDate || toDate || showDateSearch)
                                    ? 'bg-cyan-500/25 text-cyan-200 border-cyan-400/60 shadow-[0_0_10px_rgba(0,255,255,0.25)]'
                                    : 'bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border-cyan-500/30'
                            }`}
                        >
                            SEARCH BY DATE{(fromDate || toDate) ? ' ●' : ''}
                        </button>
                        <button
                            type="button"
                            onClick={onNewSession}
                            className="px-3 py-1.5 rounded text-[10px] font-orbitron font-bold uppercase tracking-widest bg-pink-500/15 hover:bg-pink-500/25 text-pink-300 border border-pink-500/40 transition-all cursor-pointer"
                        >
                            + NEW SESSION
                        </button>
                    </div>
                </div>

                {showDateSearch && (
                    <div className="flex flex-wrap items-center gap-3 px-6 py-2.5 border-t border-cyan-500/15 bg-[#0a0a12]/80 text-xs">
                        <label className="flex items-center space-x-2 text-cyan-300/80 font-orbitron text-[10px] uppercase tracking-wider">
                            <span>From</span>
                            <input
                                type="date"
                                value={fromDate}
                                onChange={(e) => setFromDate(e.target.value)}
                                className="bg-[#05050a] border border-cyan-500/40 rounded px-2 py-1 text-cyan-100 text-xs outline-none focus:border-cyan-400 [color-scheme:dark]"
                            />
                        </label>
                        <label className="flex items-center space-x-2 text-cyan-300/80 font-orbitron text-[10px] uppercase tracking-wider">
                            <span>To</span>
                            <input
                                type="date"
                                value={toDate}
                                onChange={(e) => setToDate(e.target.value)}
                                className="bg-[#05050a] border border-cyan-500/40 rounded px-2 py-1 text-cyan-100 text-xs outline-none focus:border-cyan-400 [color-scheme:dark]"
                            />
                        </label>
                        <button
                            type="button"
                            onClick={handleSearchByDate}
                            disabled={(!fromDate && !toDate) || loading}
                            className="px-3 py-1.5 rounded text-[10px] font-orbitron font-bold uppercase tracking-widest bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-400/50 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                            SEARCH DATE
                        </button>
                        {(fromDate || toDate) && (
                            <button
                                type="button"
                                onClick={() => { setFromDate(""); setToDate(""); }}
                                className="px-2.5 py-1.5 rounded text-[10px] font-orbitron font-bold uppercase tracking-widest bg-pink-500/15 hover:bg-pink-500/25 text-pink-300 border border-pink-500/40 transition-all cursor-pointer"
                            >
                                CLEAR
                            </button>
                        )}
                    </div>
                )}
            </div>

            <div className="flex-1 overflow-y-auto p-4 md:p-8 space-y-6 scrollbar-hide relative z-10">
                {messages.map((msg, idx) => (
                    <MessageBubble key={idx} message={msg.text} isUser={msg.isUser} />
                ))}
                {loading && (
                    <div className="flex justify-start my-4">
                        <div className="glass px-5 py-3 rounded-tr-xl rounded-br-xl rounded-bl-sm flex space-x-2 items-center h-[44px] border-l-2 border-l-cyan-500 shadow-[0_0_10px_rgba(0,255,255,0.2)]">
                            <div className="w-2 h-2 bg-cyan-400 rounded-sm animate-bounce [animation-delay:-0.3s]"></div>
                            <div className="w-2 h-2 bg-cyan-400 rounded-sm animate-bounce [animation-delay:-0.15s]"></div>
                            <div className="w-2 h-2 bg-pink-500 rounded-sm animate-bounce"></div>
                        </div>
                    </div>
                )}
                <div ref={messagesEndRef} />
            </div>

            <div className="p-6 md:p-8 bg-gradient-to-t from-[#020205] to-transparent relative z-10">
                <form onSubmit={handleSend} className="max-w-4xl mx-auto relative group">
                    <div className="absolute -inset-0.5 bg-gradient-to-r from-cyan-500 to-pink-600 rounded-xl blur opacity-30 group-hover:opacity-50 transition duration-500"></div>
                    <div className="relative glass rounded-xl flex items-center bg-[#0a0a0f]/90 p-2 border border-slate-700/50 hover:border-cyan-500/50 transition-colors">

                        <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="p-2 text-slate-400 hover:text-cyan-400 hover:drop-shadow-[0_0_8px_rgba(0,255,255,0.8)] transition-all cursor-pointer"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                               <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
                            </svg>
                        </button>
                        <input
                            type="file"
                            ref={fileInputRef}
                            style={{display: 'none'}}
                            onChange={(e) => {
                                if (e.target.files[0]) handleFileUpload(e.target.files[0]);
                            }}
                            accept=".txt,.pdf"
                        />

                        <input
                            type="text"
                            className="flex-1 bg-transparent border-none outline-none text-cyan-50 px-4 py-2 placeholder-slate-500 text-[16px] font-medium tracking-wide"
                            placeholder="INITIALIZE UPLINK OR DEPLOY FILE..."
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                        />
                        <button
                            type="submit"
                            disabled={loading || !input.trim()}
                            className="bg-cyan-600 hover:bg-cyan-500 text-white p-2 rounded-lg transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed shadow-[0_0_15px_rgba(0,255,255,0.4)] hover:shadow-[0_0_25px_rgba(0,255,255,0.8)] cursor-pointer border border-cyan-400/50">
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 rotate-90" viewBox="0 0 24 24" fill="currentColor">
                                <path d="M10.894 2.553a1 1 0 00-1.788 0l-7 14a1 1 0 001.169 1.409l5-1.429A1 1 0 009 15.571V11a1 1 0 112 0v4.571a1 1 0 00.725.962l5 1.428a1 1 0 001.17-1.408l-7-14z" />
                            </svg>
                        </button>
                    </div>
                </form>
                <div className="text-center mt-4 text-[11px] uppercase tracking-[0.2em] font-bold text-cyan-400/50 max-w-4xl mx-auto">
                    SYSTEM: ACCEPTING RAW TXT/PDF UPLOADS & LIVE INTEGRATION FEEDS
                </div>
            </div>
        </div>
    );
};

export default ChatInterface;

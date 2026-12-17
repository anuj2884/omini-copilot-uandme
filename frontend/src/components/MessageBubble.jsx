import React from 'react';

const MessageBubble = ({ message, isUser }) => {
    return (
        <div className={`flex w-full ${isUser ? 'justify-end' : 'justify-start'} my-4`}>
            {!isUser && (
                <div className="w-8 h-8 rounded-sm bg-gradient-to-br from-cyan-400 to-blue-600 flex-shrink-0 flex items-center justify-center mr-3 mt-1 shadow-[0_0_12px_rgba(0,255,255,0.6)] border border-cyan-300/50">
                    <span className="text-[10px] font-black text-white font-orbitron tracking-wider">AI</span>
                </div>
            )}
            
            <div className={`max-w-[75%] px-5 py-3 ${
                isUser 
                ? 'bg-pink-500/10 border border-pink-500/50 text-pink-50 rounded-tl-xl rounded-bl-xl rounded-br-sm shadow-[0_0_15px_rgba(236,72,153,0.15)] transition-all duration-300' 
                : 'glass text-cyan-50 border-l-2 border-l-cyan-500 rounded-tr-xl rounded-br-xl rounded-bl-sm shadow-[0_4px_20px_rgba(0,0,0,0.5)]'
            }`}>
                <p className="text-sm leading-relaxed whitespace-pre-wrap">{message}</p>
            </div>
            
            {isUser && (
                <div className="w-8 h-8 rounded-sm bg-gradient-to-br from-pink-500 to-purple-600 flex-shrink-0 flex items-center justify-center ml-3 mt-1 border border-pink-400/50 shadow-[0_0_12px_rgba(236,72,153,0.5)]">
                    <span className="text-[10px] font-black text-white font-orbitron tracking-wider">P1</span>
                </div>
            )}
        </div>
    );
};

export default MessageBubble;

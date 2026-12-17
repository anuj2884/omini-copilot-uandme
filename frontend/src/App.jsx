import React, { useState, useCallback } from 'react';
import Sidebar from './components/Sidebar';
import ChatInterface from './components/ChatInterface';
import { clearChatHistory } from './services/api';

function App() {
  const [sessionKey, setSessionKey] = useState(0);
  const [systemNotice, setSystemNotice] = useState(null);

  const handleNewSession = useCallback(async () => {
    await clearChatHistory();
    setSessionKey((prev) => prev + 1);
  }, []);

  const handleSystemNotice = useCallback((text) => {
    setSystemNotice({ id: Date.now(), text });
  }, []);

  return (
    <div className="flex h-screen bg-[#020205] text-white overflow-hidden font-sans">
      <Sidebar onNewSession={handleNewSession} onSystemNotice={handleSystemNotice} />
      <ChatInterface
        sessionKey={sessionKey}
        onNewSession={handleNewSession}
        systemNotice={systemNotice}
      />
    </div>
  );
}

export default App;

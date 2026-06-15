import React, { useState, useRef, useEffect } from 'react';
import type { ChatMessage } from '../types';
import { Send, MessageSquare } from 'lucide-react';

interface ChatProps {
  messages: ChatMessage[];
  onSendMessage: (message: string) => void;
  currentUsername: string;
}

export const Chat: React.FC<ChatProps> = ({ messages, onSendMessage, currentUsername }) => {
  const [text, setText] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    onSendMessage(text.trim());
    setText('');
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  return (
    <div className="flex flex-col h-full bg-slate-900/95 backdrop-blur-md border border-slate-750 rounded-2xl overflow-hidden shadow-2xl">
      {/* Header */}
      <div className="flex items-center gap-2 px-4 py-3 bg-slate-800/80 border-b border-slate-750">
        <MessageSquare className="w-5 h-5 text-indigo-400" />
        <span className="font-semibold text-slate-100">Live Board Chat</span>
      </div>

      {/* Messages list */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 scrollbar-thin scrollbar-thumb-slate-700">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-slate-450 text-sm">
            <MessageSquare className="w-10 h-10 mb-2 stroke-[1.5] text-slate-500" />
            <p className="font-medium text-slate-400">No messages yet</p>
            <p className="text-xs text-slate-500 mt-1">Start drawing and talking together!</p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMe = msg.username === currentUsername;
            return (
              <div
                key={msg.id || Math.random().toString()}
                className={`flex flex-col max-w-[85%] ${isMe ? 'ml-auto items-end' : 'mr-auto items-start'}`}
              >
                <span className="text-[10px] text-slate-400 mb-0.5 px-1">{msg.username}</span>
                <div
                  className={`px-3 py-2 rounded-2xl text-sm break-words leading-relaxed ${
                    isMe
                      ? 'bg-gradient-to-r from-indigo-650 to-violet-650 text-white rounded-tr-none shadow-md shadow-indigo-650/10'
                      : 'bg-slate-800 text-slate-200 border border-slate-700 rounded-tl-none'
                  }`}
                >
                  {msg.message}
                </div>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Form */}
      <form onSubmit={handleSend} className="p-3 bg-slate-900 border-t border-slate-750 flex gap-2">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Type a message..."
          className="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-4 py-2 text-sm text-slate-250 placeholder-slate-450 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500"
        />
        <button
          type="submit"
          className="bg-indigo-650 hover:bg-indigo-550 text-white p-2.5 rounded-xl transition duration-200 flex items-center justify-center cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};

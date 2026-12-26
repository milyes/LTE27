import React, { useState, useEffect, useRef } from 'react';
import { 
  MessageCircle, 
  Send, 
  X, 
  Minimize2, 
  Maximize2, 
  User, 
  Bot, 
  Terminal, 
  Skull,
  Loader2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { GoogleGenAI } from "@google/genai";
import { toast } from 'sonner';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

interface SupportChatProps {
  isGhostMode: boolean;
  stats: any;
}

export const SupportChat: React.FC<SupportChatProps> = ({ isGhostMode, stats }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      role: 'assistant',
      content: 'Hello! I am your LTE Network Expert assistant. How can I help you optimize your network today?',
      timestamp: new Date()
    }
  ]);
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    if (isGhostMode && messages.length === 1) {
      setMessages([
        {
          id: 'ghost-1',
          role: 'assistant',
          content: 'Z-GHOST_OPS: Connection established. Deep core support active. What is your objective?',
          timestamp: new Date()
        }
      ]);
    } else if (!isGhostMode && messages.length === 1 && messages[0].id === 'ghost-1') {
      setMessages([
        {
          id: '1',
          role: 'assistant',
          content: 'Hello! I am your LTE Network Expert assistant. How can I help you optimize your network today?',
          timestamp: new Date()
        }
      ]);
    }
  }, [isGhostMode]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: input,
      timestamp: new Date()
    };

    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });
      const model = ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: [
          {
            role: 'user',
            parts: [{ text: `You are a professional LTE Network Expert support agent. 
              The current network stats are: ${JSON.stringify(stats)}.
              ${isGhostMode ? 'GHOST MODE IS ACTIVE. You are now "Ghost Ops", a deep-web network intercept expert. Be more technical, mysterious, and use hacker-style terminology.' : 'Be professional, helpful, and clear.'}
              User message: ${input}` }]
          }
        ],
        config: {
          systemInstruction: isGhostMode 
            ? "You are Ghost Ops, a deep-web network intercept expert. You provide technical support for the LTE Network Expert dashboard in Ghost Mode. Use hacker terminology, be concise, and focus on deep core network operations."
            : "You are a professional LTE Network Expert support agent. You provide technical support for the LTE Network Expert dashboard. Be professional, helpful, and clear. Focus on network optimization and KPI management."
        }
      });

      const response = await model;
      const assistantMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: response.text || "I'm sorry, I couldn't process that request.",
        timestamp: new Date()
      };

      setMessages(prev => [...prev, assistantMessage]);
    } catch (error) {
      console.error("AI Error:", error);
      toast.error("Support connection failed. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed bottom-6 right-6 z-[9999] font-sans">
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ 
              opacity: 1, 
              scale: 1, 
              y: 0,
              height: isMinimized ? '60px' : '500px'
            }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            className={`w-[380px] rounded-2xl border shadow-2xl overflow-hidden flex flex-col transition-all duration-300 ${
              isGhostMode 
                ? 'bg-black/90 border-lte-accent/50 shadow-lte-accent/20' 
                : 'bg-slate-900/95 border-white/10 shadow-black/50'
            }`}
          >
            {/* Header */}
            <div className={`p-4 flex items-center justify-between border-b transition-colors ${
              isGhostMode ? 'border-lte-accent/30 bg-lte-accent/10' : 'border-white/10 bg-white/5'
            }`}>
              <div className="flex items-center gap-3">
                <div className={`p-2 rounded-lg ${isGhostMode ? 'bg-lte-accent/20' : 'bg-lte-blue/20'}`}>
                  {isGhostMode ? <Skull className="w-5 h-5 text-lte-accent" /> : <Bot className="w-5 h-5 text-lte-blue" />}
                </div>
                <div>
                  <h3 className={`text-sm font-bold uppercase tracking-wider ${isGhostMode ? 'text-lte-accent' : 'text-white'}`}>
                    {isGhostMode ? 'GHOST_OPS_SUPPORT' : 'Network Ops Support'}
                  </h3>
                  <div className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span className="text-[10px] text-lte-muted uppercase font-bold">Online</span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button 
                  onClick={() => setIsMinimized(!isMinimized)}
                  className="p-1.5 text-lte-muted hover:text-white transition-colors"
                >
                  {isMinimized ? <Maximize2 className="w-4 h-4" /> : <Minimize2 className="w-4 h-4" />}
                </button>
                <button 
                  onClick={() => setIsOpen(false)}
                  className="p-1.5 text-lte-muted hover:text-white transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {!isMinimized && (
              <>
                {/* Messages */}
                <div className="flex-1 overflow-y-auto p-4 space-y-4 scrollbar-hide">
                  {messages.map((msg) => (
                    <div 
                      key={msg.id}
                      className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div className={`max-w-[85%] rounded-2xl p-3 text-xs leading-relaxed ${
                        msg.role === 'user'
                          ? (isGhostMode ? 'bg-lte-accent text-black font-bold' : 'bg-lte-blue text-white')
                          : (isGhostMode ? 'bg-black/60 border border-lte-accent/30 text-lte-accent font-mono' : 'bg-white/5 border border-white/10 text-white')
                      }`}>
                        {msg.content}
                        <div className={`text-[8px] mt-1.5 opacity-50 ${msg.role === 'user' ? 'text-right' : 'text-left'}`}>
                          {msg.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </div>
                    </div>
                  ))}
                  {isLoading && (
                    <div className="flex justify-start">
                      <div className={`rounded-2xl p-3 flex items-center gap-2 ${
                        isGhostMode ? 'bg-black/60 border border-lte-accent/30 text-lte-accent' : 'bg-white/5 border border-white/10 text-white'
                      }`}>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span className="text-[10px] font-bold uppercase tracking-widest">Processing...</span>
                      </div>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Input */}
                <form 
                  onSubmit={handleSend}
                  className={`p-4 border-t transition-colors ${
                    isGhostMode ? 'border-lte-accent/30 bg-black/40' : 'border-white/10 bg-white/5'
                  }`}
                >
                  <div className="relative">
                    <input 
                      type="text"
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      placeholder={isGhostMode ? "Enter command..." : "Ask a question..."}
                      className={`w-full bg-black/40 border rounded-xl py-2.5 pl-4 pr-12 text-xs focus:outline-none transition-all ${
                        isGhostMode 
                          ? 'border-lte-accent/30 text-lte-accent focus:border-lte-accent shadow-[0_0_10px_rgba(0,123,255,0.1)]' 
                          : 'border-white/10 text-white focus:border-lte-blue'
                      }`}
                    />
                    <button 
                      type="submit"
                      disabled={!input.trim() || isLoading}
                      className={`absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-lg transition-all ${
                        isGhostMode 
                          ? 'text-lte-accent hover:bg-lte-accent/20 disabled:opacity-30' 
                          : 'text-lte-blue hover:bg-lte-blue/20 disabled:opacity-30'
                      }`}
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </div>
                </form>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Toggle Button */}
      <motion.button
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={() => {
          setIsOpen(true);
          setIsMinimized(false);
        }}
        className={`p-4 rounded-2xl shadow-2xl flex items-center gap-3 transition-all duration-500 ${
          isGhostMode 
            ? 'bg-lte-accent text-black shadow-lte-accent/40' 
            : 'bg-lte-blue text-white shadow-lte-blue/40'
        }`}
      >
        <div className="relative">
          {isGhostMode ? <Terminal className="w-6 h-6" /> : <MessageCircle className="w-6 h-6" />}
          <span className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 border-2 border-current rounded-full" />
        </div>
        <span className="text-sm font-bold uppercase tracking-widest hidden md:block">
          {isGhostMode ? 'GHOST_OPS' : 'Support'}
        </span>
      </motion.button>
    </div>
  );
};

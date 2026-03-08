import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowUp, Loader2, Paperclip, X, FileText, Plus, ChevronDown, Check, Sparkles, Globe, Brain, PenTool, Compass, UserCircle, Menu, MessageSquare, Settings, History } from 'lucide-react';
import Markdown from 'react-markdown';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { chatWithAndreadStream, getSearchSuggestions, type ChatSettings } from './services/geminiService';
import { Part } from "@google/genai";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  thought?: string;
  files?: { name: string; type: string }[];
}

interface SelectedFile {
  file: File;
  base64: string;
}

const MODELS = ["Hika Vibe", "Heavenly !", "Obo Pro", "Geek !"];
const BEHAVIOURS = ["Normal", "Friend", "Professional", "Ruddy", "Teacher"] as const;

export default function App() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<SelectedFile[]>([]);
  const [selectedModel, setSelectedModel] = useState(MODELS[0]);
  const [isModelSheetOpen, setIsModelSheetOpen] = useState(false);
  const [isToolsSheetOpen, setIsToolsSheetOpen] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [settings, setSettings] = useState<ChatSettings>({
    deepThinking: false,
    webSearch: false,
    creative: false,
    guide: false,
    behaviour: 'Normal'
  });
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    const timer = setTimeout(async () => {
      if (input.trim().length >= 3) {
        const results = await getSearchSuggestions(input);
        setSuggestions(results);
      } else {
        setSuggestions([]);
      }
    }, 500); // 500ms debounce

    return () => clearTimeout(timer);
  }, [input]);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    const newFiles: SelectedFile[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const base64 = await fileToBase64(file);
      newFiles.push({ file, base64 });
    }
    setSelectedFiles((prev) => [...prev, ...newFiles]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => {
        const base64String = (reader.result as string).split(',')[1];
        resolve(base64String);
      };
      reader.onerror = (error) => reject(error);
    });
  };

  const removeFile = (index: number) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleNewChat = () => {
    setMessages([]);
    setInput('');
    setSelectedFiles([]);
    setIsLoading(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!input.trim() && selectedFiles.length === 0) || isLoading) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: input,
      files: selectedFiles.map(f => ({ name: f.file.name, type: f.file.type })),
    };

    setMessages((prev) => [...prev, userMessage]);
    const currentInput = input;
    const currentFiles = [...selectedFiles];
    
    setInput('');
    setSelectedFiles([]);
    setSuggestions([]);
    setIsLoading(true);

    const assistantMessageId = (Date.now() + 1).toString();
    const assistantMessage: Message = {
      id: assistantMessageId,
      role: 'assistant',
      content: '',
      thought: '',
    };
    
    setMessages((prev) => [...prev, assistantMessage]);

    try {
      const history = messages.map(m => ({
        role: m.role === 'user' ? 'user' as const : 'model' as const,
        parts: [{ text: m.content }] as Part[]
      }));
      
      const parts: Part[] = [];
      if (currentInput.trim()) {
        parts.push({ text: currentInput });
      }
      
      currentFiles.forEach(f => {
        parts.push({
          inlineData: {
            mimeType: f.file.type || 'application/octet-stream',
            data: f.base64
          }
        });
      });

      const stream = chatWithAndreadStream(parts, history, settings);
      
      let fullContent = '';
      let fullThought = '';

      for await (const chunk of stream) {
        if (chunk.type === 'thought') {
          fullThought += chunk.content;
        } else {
          fullContent += chunk.content;
        }

        setMessages((prev) => prev.map(m => 
          m.id === assistantMessageId 
            ? { ...m, content: fullContent, thought: fullThought }
            : m
        ));
      }
    } catch (error) {
      console.error('Chat error:', error);
      setMessages((prev) => prev.map(m => 
        m.id === assistantMessageId 
          ? { ...m, content: 'I encountered an error while processing your request. Please try again.' }
          : m
      ));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex h-screen bg-[#131314] text-[#e5e5e5] font-sans selection:bg-white/10 relative overflow-hidden">
      {/* Sidebar */}
      <AnimatePresence>
        {isSidebarOpen && (
          <>
            {/* Backdrop for mobile */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsSidebarOpen(false)}
              className="absolute inset-0 bg-black/60 z-40 md:hidden backdrop-blur-sm"
            />
            {/* Sidebar Content */}
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="absolute md:relative left-0 top-0 bottom-0 w-72 bg-[#1e1e1e] border-r border-white/10 z-50 flex flex-col p-6"
            >
              <div className="flex items-center justify-between mb-8">
                <div className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center">
                    <Sparkles size={18} />
                  </div>
                  Andread
                </div>
                <button 
                  onClick={() => setIsSidebarOpen(false)}
                  className="p-2 hover:bg-white/5 rounded-xl transition-all md:hidden"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="flex-1 space-y-6 overflow-y-auto">
                <nav className="space-y-1">
                  {[
                    { icon: MessageSquare, label: 'New Chat', active: true },
                    { icon: History, label: 'History' },
                    { icon: Globe, label: 'Explore' },
                  ].map((item) => (
                    <button
                      key={item.label}
                      className={cn(
                        "w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all text-sm font-medium",
                        item.active 
                          ? "bg-white/10 text-white" 
                          : "text-white/40 hover:bg-white/5 hover:text-white/60"
                      )}
                    >
                      <item.icon size={18} />
                      {item.label}
                    </button>
                  ))}
                </nav>

                <div className="pt-6 border-t border-white/5">
                  <h3 className="text-[10px] uppercase tracking-widest text-white/20 font-bold mb-4 px-4">Recent</h3>
                  <div className="space-y-1">
                    <div className="px-4 py-2 text-xs text-white/30 italic">No recent chats</div>
                  </div>
                </div>
              </div>

              <div className="pt-6 border-t border-white/5">
                <button className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-white/40 hover:bg-white/5 hover:text-white/60 transition-all text-sm font-medium">
                  <Settings size={18} />
                  Settings
                </button>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col relative overflow-hidden">
        {/* Menu Button - Upper Left */}
        <div className="absolute top-6 left-6 z-10">
          <button
            onClick={() => setIsSidebarOpen(true)}
            className="p-2 rounded-xl bg-white/5 text-white border border-white/10 hover:bg-white/10 transition-all flex items-center gap-2 text-xs font-medium"
            title="Menu"
          >
            <Menu size={18} />
          </button>
        </div>

        {/* Model Selection - Upper Center */}
      <div className="absolute top-6 left-1/2 -translate-x-1/2 z-10">
        <button
          onClick={() => setIsModelSheetOpen(true)}
          className="px-4 py-2 rounded-xl bg-white/5 text-white border border-white/10 hover:bg-white/10 transition-all flex items-center gap-2 text-xs font-medium"
        >
          {selectedModel}
          <ChevronDown size={14} className="opacity-40" />
        </button>
      </div>

      {/* New Chat Button - Upper Right */}
      <div className="absolute top-6 right-6 z-10">
        <button
          onClick={handleNewChat}
          className="p-2 rounded-xl bg-white/5 text-white border border-white/10 hover:bg-white/10 transition-all flex items-center gap-2 text-xs font-medium"
          title="New Chat"
        >
          <Plus size={18} />
        </button>
      </div>

      {/* Chat Area */}
      <main className="flex-1 overflow-y-auto px-4 md:px-6 pt-20">
        <div className="max-w-2xl ml-auto py-8">
          {messages.length > 0 && (
            <div className="space-y-12">
              <AnimatePresence mode="popLayout">
                {messages.map((message) => (
                  <motion.div
                    key={message.id}
                    initial={{ opacity: 0, y: 10, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.1 } }}
                    transition={{ 
                      duration: 0.2, 
                      ease: [0.23, 1, 0.32, 1] // Fast, smooth cubic-bezier
                    }}
                    className={cn(
                      "flex flex-col",
                      message.role === 'user' ? "items-end" : "items-start"
                    )}
                  >
                    {message.files && message.files.length > 0 && (
                      <div className={cn(
                        "flex flex-wrap gap-2 mb-2",
                        message.role === 'user' ? "justify-end" : "justify-start"
                      )}>
                        {message.files.map((file, i) => (
                          <div key={i} className="flex items-center gap-2 bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white/60">
                            <FileText size={14} />
                            <span>{file.name}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className={cn(
                      "markdown-body max-w-[85%]",
                      message.role === 'user' 
                        ? "bg-[#2f2f2f] border border-white/5 px-4 py-3 rounded-2xl rounded-tr-none text-white shadow-sm" 
                        : "text-left text-[#e5e5e5] px-2"
                    )}>
                      {message.thought && (
                        <div className="mb-4 border-l-2 border-white/10 pl-4 py-1">
                          <div className="text-[10px] uppercase tracking-widest text-white/30 font-bold mb-2 flex items-center gap-2">
                            <Brain size={12} />
                            Thought Process
                          </div>
                          <div className="text-sm text-white/40 italic leading-relaxed">
                            <Markdown>{message.thought}</Markdown>
                          </div>
                        </div>
                      )}
                      <Markdown>{message.content}</Markdown>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
              {isLoading && (
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="flex items-start"
                >
                  <div className="flex items-center h-8">
                    <Loader2 size={16} className="animate-spin opacity-40" />
                  </div>
                </motion.div>
              )}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>
      </main>

      {/* Input Area - No header/footer, just the search bar at the bottom */}
      <div className="p-6 md:pb-12">
        <div className="max-w-2xl ml-auto relative">
          {/* File Previews */}
          <AnimatePresence>
            {selectedFiles.length > 0 && (
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                className="flex flex-wrap gap-2 mb-3"
              >
                {selectedFiles.map((f, i) => (
                  <div key={i} className="group relative flex items-center gap-2 bg-white/10 border border-white/10 rounded-xl px-3 py-2 text-xs text-white/80">
                    <FileText size={14} />
                    <span className="max-w-[150px] truncate">{f.file.name}</span>
                    <button 
                      onClick={() => removeFile(i)}
                      className="p-1 hover:bg-white/10 rounded-full transition-colors"
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Search Suggestions */}
          <AnimatePresence>
            {suggestions.length > 0 && input.trim().length >= 3 && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                className="absolute bottom-full mb-4 w-full bg-[#1e1e1e] border border-white/10 rounded-2xl p-2 shadow-2xl z-20 overflow-hidden"
              >
                <div className="flex flex-col">
                  {suggestions.map((suggestion, i) => (
                    <button
                      key={i}
                      onClick={() => {
                        setInput(suggestion);
                        setSuggestions([]);
                      }}
                      className="w-full text-left px-4 py-3 hover:bg-white/5 rounded-xl transition-all flex items-center gap-3 group"
                    >
                      <Globe size={14} className="text-white/20 group-hover:text-white/40" />
                      <span className="text-sm text-white/60 group-hover:text-white/80 truncate">{suggestion}</span>
                    </button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <form onSubmit={handleSubmit} className="relative">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit(e);
                }
              }}
              placeholder="Message..."
              style={{ height: '130px' }}
              className="w-full bg-[#1e1e1e] text-white rounded-2xl px-6 py-4 pb-14 pr-14 border border-white/10 focus:outline-none focus:ring-1 focus:ring-white/20 transition-all resize-none placeholder:text-white/20"
            />
            
            {/* File Upload Button - Lower Left */}
            <div className="absolute left-4 bottom-4 flex items-center gap-2">
              <input 
                type="file" 
                multiple 
                className="hidden" 
                ref={fileInputRef}
                onChange={handleFileSelect}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="p-2 rounded-xl bg-white/5 text-white border border-white/10 hover:bg-white/10 transition-all"
                title="Attach Files"
              >
                <Paperclip size={20} />
              </button>
              <button
                type="button"
                onClick={() => setIsToolsSheetOpen(true)}
                className={cn(
                  "p-2 rounded-xl border transition-all flex items-center gap-2",
                  (settings.deepThinking || settings.webSearch || settings.creative || settings.guide || settings.behaviour !== 'Normal')
                    ? "bg-white/10 text-white border-white/20"
                    : "bg-white/5 text-white border-white/10 hover:bg-white/10"
                )}
                title="AI Tools & Behaviour"
              >
                <Sparkles size={20} />
              </button>
            </div>

            {/* Send Button - Lower Right */}
            <button
              type="submit"
              disabled={(!input.trim() && selectedFiles.length === 0) || isLoading}
              className="absolute right-4 bottom-4 p-2 rounded-xl bg-white/5 text-white border border-white/10 hover:bg-white/10 disabled:opacity-5 disabled:cursor-not-allowed transition-all"
            >
              <ArrowUp size={20} />
            </button>
          </form>
        </div>
      </div>
    </div>

      {/* Model Selection Sheet (Bottom Sheet) */}
      <AnimatePresence>
        {isModelSheetOpen && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsModelSheetOpen(false)}
              className="absolute inset-0 bg-black/60 z-40 backdrop-blur-sm"
            />
            {/* Sheet */}
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="absolute bottom-0 left-0 right-0 h-[50vh] bg-[#1e1e1e] border-t border-white/10 rounded-t-[32px] z-50 p-8 flex flex-col"
            >
              <div className="w-12 h-1.5 bg-white/10 rounded-full mx-auto mb-8" />
              <div className="flex-1 overflow-y-auto">
                <div className="max-w-md mx-auto space-y-2">
                  <h2 className="text-lg font-semibold mb-6 px-2">Select Model</h2>
                  {MODELS.map((model) => (
                    <button
                      key={model}
                      onClick={() => {
                        setSelectedModel(model);
                        setIsModelSheetOpen(false);
                      }}
                      className={cn(
                        "w-full flex items-center justify-between p-4 rounded-2xl transition-all",
                        selectedModel === model 
                          ? "bg-white/10 text-white" 
                          : "hover:bg-white/5 text-white/60"
                      )}
                    >
                      <span className="font-medium">{model}</span>
                      {selectedModel === model && <Check size={18} className="text-white" />}
                    </button>
                  ))}
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Tools & Behaviour Sheet */}
      <AnimatePresence>
        {isToolsSheetOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsToolsSheetOpen(false)}
              className="absolute inset-0 bg-black/60 z-40 backdrop-blur-sm"
            />
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="absolute bottom-0 left-0 right-0 h-[65vh] bg-[#1e1e1e] border-t border-white/10 rounded-t-[32px] z-50 p-8 flex flex-col"
            >
              <div className="w-12 h-1.5 bg-white/10 rounded-full mx-auto mb-8" />
              <div className="flex-1 overflow-y-auto">
                <div className="max-w-md mx-auto space-y-8 pb-12">
                  {/* Tools Section */}
                  <section>
                    <h2 className="text-lg font-semibold mb-4 px-2">AI Tools</h2>
                    <div className="grid grid-cols-2 gap-3">
                      {[
                        { id: 'deepThinking', label: 'Deep Thinking', icon: Brain, desc: 'Like DeepSeek AI' },
                        { id: 'webSearch', label: 'Web Search', icon: Globe, desc: 'Browse the web' },
                        { id: 'creative', label: 'Creative', icon: PenTool, desc: 'Imaginative responses' },
                        { id: 'guide', label: 'Guide', icon: Compass, desc: 'Step-by-step help' },
                      ].map((tool) => (
                        <button
                          key={tool.id}
                          onClick={() => setSettings(s => ({ ...s, [tool.id]: !s[tool.id as keyof ChatSettings] }))}
                          className={cn(
                            "flex flex-col items-start p-4 rounded-2xl transition-all border",
                            settings[tool.id as keyof ChatSettings] === true
                              ? "bg-white/10 border-white/20 text-white"
                              : "bg-white/5 border-white/5 text-white/60 hover:bg-white/10"
                          )}
                        >
                          <tool.icon size={20} className="mb-2" />
                          <span className="font-medium text-sm">{tool.label}</span>
                          <span className="text-[10px] opacity-40">{tool.desc}</span>
                        </button>
                      ))}
                    </div>
                  </section>

                  {/* Behaviour Section */}
                  <section>
                    <h2 className="text-lg font-semibold mb-4 px-2 flex items-center gap-2">
                      <UserCircle size={20} />
                      Behaviour
                    </h2>
                    <div className="space-y-2">
                      {BEHAVIOURS.map((b) => (
                        <button
                          key={b}
                          onClick={() => setSettings(s => ({ ...s, behaviour: b }))}
                          className={cn(
                            "w-full flex items-center justify-between p-4 rounded-2xl transition-all border",
                            settings.behaviour === b
                              ? "bg-white/10 border-white/20 text-white"
                              : "bg-white/5 border-white/5 text-white/60 hover:bg-white/10"
                          )}
                        >
                          <span className="font-medium">{b}</span>
                          {settings.behaviour === b && <Check size={18} />}
                        </button>
                      ))}
                    </div>
                  </section>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

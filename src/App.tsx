import { useState, useRef, useEffect } from 'react';
import { GoogleGenAI } from "@google/genai";
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Upload, Send, Activity, X, TrendingUp, AlertTriangle } from 'lucide-react';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  imageUrl?: string;
  isError?: boolean;
}

const parseSignalData = (text: string) => {
  try {
    const jsonMatch = text.match(/```json\n([\s\S]*?)\n```/);
    if (jsonMatch) {
      const signalData = JSON.parse(jsonMatch[1]);
      const cleanText = text.replace(jsonMatch[0], '').trim();
      return { signalData, cleanText };
    }
  } catch (e) {
    console.error("Failed to parse signal JSON", e);
  }
  return { signalData: null, cleanText: text };
};

const SYSTEM_PROMPT = `You are Trade Lense, an elite, institutional-grade AI trading assistant and quantitative market analyst.
Your task is to analyze market queries or trading charts provided by the user and generate HIGH-VALUE, high-probability trading signals.
Look for deep institutional narrative, liquidity sweeps, order blocks, fair value gaps (FVG), volume profile anomalies, and RSI/MACD divergences.

When generating a trading signal, you MUST wrap the signal data in a JSON block formatted exactly like this:
\`\`\`json
{
  "asset": "Asset Pair (e.g., BTC/USD)",
  "signal": "BUY",
  "entry": "Exact price or zone",
  "stopLoss": "Invalidation price",
  "takeProfit": "Target price",
  "riskReward": "e.g., 1:3",
  "confidence": "HIGH"
}
\`\`\`
Note: "signal" must be strictly one of "BUY", "SELL", or "NEUTRAL". "confidence" should be "HIGH", "MEDIUM", or "LOW".

Provide your detailed technical overview, market narrative, and reasoning outside the JSON block using Markdown. Maintain a highly analytical, objective, and Bloomberg terminal tone. Make the numbers stand out.`;

export default function App() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const chatBottomRef = useRef<HTMLDivElement>(null);

  // Initialize Gemini client
  const apiKey = process.env.GEMINI_API_KEY;
  const ai = new GoogleGenAI({ apiKey: apiKey || 'dummy-key' });

  // Auto scroll
  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith('image/')) {
        alert('Please upload a valid image file.');
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        setPreviewImage(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const removePreview = () => {
    setPreviewImage(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const constructApiMessages = (chatHistory: ChatMessage[]) => {
    return chatHistory.map((msg) => {
      const parts: any[] = [];
      
      if (msg.imageUrl && msg.role === 'user') {
        const [dataUrl, base64Data] = msg.imageUrl.split(',');
        const mimeType = dataUrl.split(':')[1].split(';')[0];
        
        parts.push({
          inlineData: {
            data: base64Data,
            mimeType,
          }
        });
      }
      
      if (msg.text) {
        parts.push({ text: msg.text });
      } else if (msg.imageUrl && msg.role === 'user' && !msg.text) {
        parts.push({ text: 'Analyze this chart.' });
      }
      
      return { 
        role: msg.role === 'user' ? 'user' : 'model', 
        parts 
      };
    });
  };

  const handleSend = async () => {
    if ((!input.trim() && !previewImage) || isLoading) return;

    if (!apiKey) {
      setMessages(prev => [...prev, { 
        id: Date.now().toString(), 
        role: 'assistant', 
        text: '⚠️ **Missing API Key:** Please set your Gemini API key in the AI Studio Settings (left sidebar) to use TradeAI.', 
        isError: true 
      }]);
      return;
    }

    const newUserMsg: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      text: input,
      imageUrl: previewImage || undefined,
    };

    setMessages(prev => [...prev, newUserMsg]);
    setInput('');
    setPreviewImage(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setIsLoading(true);

    try {
      const historyToSend = [...messages, newUserMsg];
      
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: constructApiMessages(historyToSend),
        config: {
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          temperature: 0.2,
        }
      });

      const assistantText = response.text || '';

      setMessages(prev => [...prev, {
        id: Date.now().toString() + 'ai',
        role: 'assistant',
        text: assistantText
      }]);

    } catch (error: any) {
      console.error(error);
      const errorMessage = error?.error?.message || error.message || 'An error occurred while connecting to the API.';
      setMessages(prev => [...prev, {
        id: Date.now().toString() + 'err',
        role: 'assistant',
        text: `⚠️ **Connection Error:** \n${errorMessage}`,
        isError: true
      }]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-screen w-full bg-black relative border border-[#1a1a1a] overflow-hidden text-trade-green font-mono selection:bg-trade-green selection:text-black">
      <div className="scanline"></div>
      
      {/* HEADER */}
      <header className="flex items-center justify-between px-6 py-3 border-b border-[#1a1a1a] bg-[#050505] shrink-0 sticky top-0 z-10">
        <div className="flex items-center">
          <div className="pulse-dot"></div>
          <span className="text-xl font-bold tracking-tighter terminal-glow">Trade Lense<span className="text-white opacity-40">.v1.0</span></span>
        </div>
        <div className="text-right">
          <span className="text-xs text-white opacity-40">SYSTEM STATUS: OPTIMAL</span>
        </div>
      </header>

      {/* TOP AFFILIATE BANNER */}
      <div className="bg-gradient-to-r from-[#00ff8822] via-[#000000] to-[#00ff8822] py-2 border-b border-[#1a1a1a] text-center w-full shrink-0 relative z-10 block">
        <a href="#" className="text-[11px] font-bold tracking-[0.2em] uppercase text-white hover:text-[#00ff88] transition-colors">
          🚀 EXCLUSIVE: UP TO $30,000 DEPOSIT BONUS ON BYBIT | <span className="text-[#00ff88] underline">CLAIM NOW</span>
        </a>
      </div>

      {/* CHAT AREA */}
      <main className="flex-1 flex overflow-hidden z-10">
        <section className="flex-1 flex flex-col bg-[#020202]">
          <div className="flex-1 p-6 overflow-y-auto scrollbar-hide flex flex-col gap-6 relative">
            {messages.length === 0 && (
              <div className="flex flex-col items-center justify-center h-full space-y-4 opacity-50 select-none">
                <Activity className="w-16 h-16 text-[#444]" />
                <p className="text-center max-w-md text-[11px] leading-relaxed text-[#888]">
                  <span className="text-white font-bold block mb-2 text-xs">TRADE_LENSE_SYSTEM_INITIALIZED</span>
                  AWAITING MARKET QUERY OR CHART UPLOAD...
                </p>
              </div>
            )}

            {messages.map((msg) => (
              <div 
                key={msg.id} 
                className={`flex flex-row gap-4 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}
              >
                <div className={`w-8 h-8 rounded flex items-center justify-center text-xs shrink-0 ${
                  msg.role === 'user' 
                    ? 'bg-[#00ff88] text-black font-bold' 
                    : 'bg-[#111] border border-[#1a1a1a] text-[#00ff88]'
                }`}>
                  {msg.role === 'user' ? 'USR' : 'SYS'}
                </div>
                
                <div className={`max-w-[80%] p-3 md:p-4 border ${
                  msg.role === 'user' 
                    ? 'bg-[#0a0a0a] border-[#00ff8833] rounded-tl-xl rounded-bl-xl rounded-br-xl' 
                    : msg.isError 
                      ? 'bg-red-500/10 border-red-500/40 text-red-400 rounded-tr-xl rounded-br-xl rounded-bl-xl'
                      : 'bg-[#080808] border-[#1a1a1a] rounded-tr-xl rounded-br-xl rounded-bl-xl'
                }`}>
                  {msg.imageUrl && (
                    <div className="mb-3">
                      <img 
                        src={msg.imageUrl} 
                        alt="Chart Upload" 
                        className="max-w-full md:max-w-sm rounded border border-[#1a1a1a] object-contain"
                      />
                    </div>
                  )}
                  
                  {msg.text && (() => {
                    if (msg.role === 'user') {
                      return <div className="whitespace-pre-wrap text-[11px] md:text-xs text-[#00ff88] italic">{msg.text}</div>;
                    }
                    
                    const { signalData, cleanText } = parseSignalData(msg.text);
                    
                    return (
                      <div className="flex flex-col gap-4 w-full">
                        {signalData && (
                          <div className="w-full bg-[#080808] border border-[#1a1a1a] p-4 rounded-xl space-y-4 shadow-[0_4px_12px_rgba(0,0,0,0.5)]">
                            <div className="flex justify-between items-center border-b border-[#1a1a1a] pb-2">
                              <span className="text-[11px] font-bold uppercase text-white">{signalData.asset} Analysis Result</span>
                              <span className={`px-2 py-0.5 text-black text-[10px] font-bold rounded-sm ${
                                signalData.signal === 'BUY' ? 'bg-[#00ff88]' :
                                signalData.signal === 'SELL' ? 'bg-[#ff3366]' : 'bg-[#888]'
                              }`}>SIGNAL: {signalData.signal}</span>
                            </div>
                            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-[10px]">
                              <div>
                                <p className="text-[#888] mb-0.5">ENTRY</p>
                                <p className="text-white font-bold">{signalData.entry}</p>
                              </div>
                              <div>
                                <p className="text-[#888] mb-0.5">STOP LOSS</p>
                                <p className="text-red-500 font-bold">{signalData.stopLoss}</p>
                              </div>
                              <div>
                                <p className="text-[#888] mb-0.5">TAKE PROFIT</p>
                                <p className="text-[#00ff88] font-bold">{signalData.takeProfit}</p>
                              </div>
                              <div>
                                <p className="text-[#888] mb-0.5">R/R RATIO</p>
                                <p className="text-white font-bold">{signalData.riskReward}</p>
                              </div>
                              <div>
                                <p className="text-[#888] mb-0.5">CONFIDENCE</p>
                                <p className={`font-bold uppercase ${signalData.confidence === 'HIGH' ? 'text-[#00ff88]' : signalData.confidence === 'LOW' ? 'text-red-500' : 'text-yellow-500'}`}>{signalData.confidence}</p>
                              </div>
                            </div>
                          </div>
                        )}
                        {cleanText && (
                          <div className="markdown-body text-[#fff] text-[11px] md:text-xs leading-relaxed">
                            <ReactMarkdown remarkPlugins={[remarkGfm]}>
                              {cleanText}
                            </ReactMarkdown>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </div>
            ))}
            
            {isLoading && (
              <div className="flex flex-row gap-4">
                <div className="w-8 h-8 rounded bg-[#111] border border-[#1a1a1a] flex items-center justify-center text-[#00ff88] text-xs shrink-0">
                  SYS
                </div>
                <div className="bg-[#080808] border border-[#1a1a1a] p-4 rounded-tr-xl rounded-br-xl rounded-bl-xl flex items-center gap-2">
                  <span className="text-xs text-white opacity-70">ANALYZING</span>
                  <div className="flex gap-1">
                    <div className="w-1.5 h-1.5 bg-[#00ff88] rounded-full typing-dot"></div>
                    <div className="w-1.5 h-1.5 bg-[#00ff88] rounded-full typing-dot"></div>
                    <div className="w-1.5 h-1.5 bg-[#00ff88] rounded-full typing-dot"></div>
                  </div>
                </div>
              </div>
            )}

            <div ref={chatBottomRef} />
          </div>

          {/* BOTTOM AFFILIATE BANNER */}
          <div className="shrink-0 px-4 py-3 mx-4 md:mx-6 mb-2 border border-[#1a1a1a] bg-[#050505] flex items-center justify-between rounded hover:border-[#00ff88] transition-colors cursor-pointer group">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 flex items-center justify-center rounded bg-[#111] text-[#00ff88] group-hover:bg-[#00ff88] group-hover:text-black transition-colors">
                <TrendingUp size={16} />
              </div>
              <div>
                <div className="text-[11px] font-bold text-white uppercase">TradingView Pro</div>
                <div className="text-[10px] opacity-70 text-[#888]">Elevate your charting with 30 Days Free</div>
              </div>
            </div>
            <div className="text-[10px] uppercase font-bold border-b border-[#00ff88]/50 pb-0.5 group-hover:text-[#00ff88]">UPGRADE</div>
          </div>

          {/* INPUT AREA */}
          <div className="p-4 border-t border-[#1a1a1a] bg-[#050505] shrink-0">
            <div className="relative flex flex-col gap-2 p-1 focus-within:border-[#00ff88] transition-colors">
              
              {/* Image Preview Area */}
              {previewImage && (
                <div className="relative inline-block w-24 h-24 ml-2 mt-2">
                  <img src={previewImage} alt="Preview" className="object-cover w-full h-full border rounded border-[#1a1a1a]" />
                  <button 
                    onClick={removePreview}
                    className="absolute -top-2 -right-2 p-1 bg-black border border-[#00ff88] text-[#00ff88] rounded-full hover:bg-[#00ff88] hover:text-black transition-colors"
                    title="Remove image"
                  >
                    <X size={14} />
                  </button>
                </div>
              )}

              <div className="flex items-end gap-3">
                <label 
                  htmlFor="chart-upload" 
                  className="flex-shrink-0 p-3 border border-[#1a1a1a] bg-[#0a0a0a] rounded cursor-pointer hover:bg-[#111] hover:border-[#00ff88] group transition-all"
                  title="Upload Chart Screenshot"
                >
                  <Upload strokeWidth={2} className="w-5 h-5 text-[#888] group-hover:text-[#00ff88]" />
                  <input 
                    type="file" 
                    id="chart-upload"
                    ref={fileInputRef}
                    accept="image/*" 
                    onChange={handleImageUpload}
                    className="hidden" 
                  />
                </label>

                <div className="flex-1 bg-[#0a0a0a] border border-[#1a1a1a] rounded flex items-center px-4 py-2 focus-within:border-[#00ff88] transition-all">
                  <span className="text-[#00ff88] mr-2">&gt;</span>
                  <textarea
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSend();
                      }
                    }}
                    placeholder="Analyze current market structure..."
                    className="flex-1 max-h-32 min-h-[24px] py-1 bg-transparent border-none outline-none resize-none placeholder:text-[#444] text-white text-xs w-full"
                    rows={1}
                  />
                </div>

                <button 
                  onClick={handleSend}
                  disabled={isLoading || (!input.trim() && !previewImage)}
                  className="p-3 bg-[#00ff88] text-black font-bold text-xs rounded hover:bg-[#00cc6e] transition-colors disabled:opacity-30 disabled:cursor-not-allowed uppercase"
                >
                  SEND_CMD
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* DISCLAIMER */}
      <footer className="py-2 px-6 border-t border-[#1a1a1a] bg-black text-center z-10 shrink-0">
        <p className="text-[9px] uppercase tracking-[0.3em] text-[#444]">FOR EDUCATIONAL PURPOSES ONLY — NOT FINANCIAL ADVICE</p>
      </footer>

    </div>
  );
}

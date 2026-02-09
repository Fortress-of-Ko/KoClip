'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
    SparklesIcon, LoadingIcon, SendIcon,
    CameraIcon, TrashIcon, PlusIcon,
    PlayIcon
} from './Icons';
import { Asset, ChatMessage } from '../types';
import { SportType } from '../services/geminiService';

interface ChatAssistantProps {
    isFullView?: boolean;
    selectedAsset: Asset | null;
    messages: ChatMessage[];
    onSendMessage: (text: string, refImages?: string[], refAudio?: string, audioName?: string) => void;
    onUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
    isProcessing: boolean;
    status: string;
    capturedFrame: string | null;
    onClearCapturedFrame: () => void;
    selectedSport: SportType;
    onSelectSport: (sport: SportType) => void;
}

type PresetType = 'tracking' | 'highlight' | 'none';

const ChatAssistant: React.FC<ChatAssistantProps> = ({
    isFullView = false,
    selectedAsset,
    messages,
    onSendMessage,
    onUpload,
    isProcessing,
    status,
    capturedFrame,
    onClearCapturedFrame,
    selectedSport,
    onSelectSport
}) => {
    const [inputText, setInputText] = useState("");
    const [activePreset, setActivePreset] = useState<PresetType>('none');
    const [refImages, setRefImages] = useState<string[]>([]);

    const scrollRef = useRef<HTMLDivElement>(null);
    const textAreaRef = useRef<HTMLTextAreaElement>(null);
    const imgInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
    }, [messages, isProcessing, refImages]);

    useEffect(() => {
        if (capturedFrame) {
            setRefImages(prev => [...prev, capturedFrame]);
            setActivePreset('tracking');
            onClearCapturedFrame();
        }
    }, [capturedFrame, onClearCapturedFrame]);

    useEffect(() => {
        if (textAreaRef.current) {
            textAreaRef.current.style.height = 'auto';
            textAreaRef.current.style.height = `${Math.min(textAreaRef.current.scrollHeight, 120)}px`;
        }
    }, [inputText]);

    const handleSend = () => {
        if (isProcessing) return;

        let finalPrompt = inputText.trim();
        if (activePreset === 'tracking' && !finalPrompt) {
            finalPrompt = `Analyze the target's visual features (clothing, shoes, physique, etc.) and compare them with all individuals in the video. Extract all scenes where this exact person appears. Apply strict visual matching criteria.`;
        } else if (activePreset === 'highlight' && !finalPrompt) {
            finalPrompt = `Extract the main highlight moments from the video and generate captions.`;
        }

        if (!finalPrompt && refImages.length === 0) return;

        onSendMessage(
            finalPrompt,
            refImages.length > 0 ? [...refImages] : undefined
        );

        setInputText("");
        setRefImages([]);
        setActivePreset('none');
        if (textAreaRef.current) textAreaRef.current.style.height = 'auto';
    };

    const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (ev) => setRefImages(prev => [...prev, ev.target?.result as string]);
            reader.readAsDataURL(file);
        }
        e.target.value = "";
    };

    const getPlaceholder = () => {
        if (activePreset === 'tracking') return "Describe the target or start identification directly...";
        if (activePreset === 'highlight') return "Enter criteria for key moments to extract...";
        return "Enter your command...";
    };

    return (
        <div className={`flex flex-col h-full w-full bg-[#050505] relative overflow-hidden ${!isFullView ? 'border-l border-white/5' : ''}`}>

            {/* Messages Area */}
            <div
                ref={scrollRef}
                className={`flex-1 overflow-y-auto p-6 md:p-8 space-y-8 scrollbar-hide relative z-10 ${isFullView ? 'max-w-4xl mx-auto w-full' : ''}`}
            >
                {messages.length === 0 && (
                    <div className="h-full flex flex-col items-center justify-start py-10 animate-in fade-in duration-700">
                        <div className="w-14 h-14 rounded-2xl bg-[#0a0a0a] border border-white/5 flex items-center justify-center mx-auto mb-6 shadow-2xl">
                            <SparklesIcon className="w-6 h-6 text-blue-500" />
                        </div>
                        <h3 className="text-xl font-black tracking-tighter text-white uppercase mb-2">Sports Forensic Hub</h3>
                        <p className="text-zinc-600 text-[8px] font-black uppercase tracking-[0.4em] mb-10">Select Intelligence Engine Mode</p>

                        <div className={`grid grid-cols-1 gap-3 w-full max-w-md ${isFullView ? 'md:grid-cols-2 md:max-w-xl' : ''}`}>
                            <button
                                onClick={() => setActivePreset('tracking')}
                                className={`p-5 rounded-[24px] border transition-all flex items-center gap-4 group text-left ${activePreset === 'tracking' ? 'bg-blue-600/10 border-blue-500/50 shadow-[0_0_40px_rgba(37,99,235,0.15)] scale-[1.02]' : 'bg-[#0a0a0a] border-white/5 hover:border-white/10 hover:bg-white/[0.02]'}`}
                            >
                                <div className={`w-12 h-12 rounded-xl flex items-center justify-center transition-colors ${activePreset === 'tracking' ? 'bg-blue-600 text-white' : 'bg-zinc-900 border border-white/5 text-zinc-500 group-hover:text-blue-400'}`}><CameraIcon className="w-6 h-6" /></div>
                                <div>
                                    <p className="text-[13px] font-black text-white uppercase tracking-tight">Athlete Search</p>
                                    <p className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest mt-0.5">Visual Re-ID Tracking</p>
                                </div>
                            </button>
                            <button
                                onClick={() => setActivePreset('highlight')}
                                className={`p-5 rounded-[24px] border transition-all flex items-center gap-4 group text-left ${activePreset === 'highlight' ? 'bg-amber-600/10 border-amber-500/50 shadow-[0_0_40px_rgba(217,119,6,0.15)] scale-[1.02]' : 'bg-[#0a0a0a] border-white/5 hover:border-white/10 hover:bg-white/[0.02]'}`}
                            >
                                <div className={`w-12 h-12 rounded-xl flex items-center justify-center transition-colors ${activePreset === 'highlight' ? 'bg-amber-600 text-white' : 'bg-zinc-900 border border-white/5 text-zinc-500 group-hover:text-amber-400'}`}><PlayIcon className="w-6 h-6" /></div>
                                <div>
                                    <p className="text-[13px] font-black text-white uppercase tracking-tight">Best Plays</p>
                                    <p className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest mt-0.5">Action Extraction</p>
                                </div>
                            </button>
                        </div>

                        {activePreset === 'tracking' && refImages.length === 0 && (
                            <div className="mt-8 w-full max-w-md animate-in zoom-in-95 duration-300">
                                <div className="flex justify-between items-center mb-3 px-1">
                                    <p className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest">Select Sport</p>
                                </div>
                                <div className="flex gap-2 mb-4 overflow-x-auto pb-2 scrollbar-hide">
                                    {(['basketball', 'soccer', 'tennis', 'general'] as SportType[]).map(sport => (
                                        <button
                                            key={sport}
                                            onClick={() => onSelectSport(sport)}
                                            className={`px-3 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest border transition-all flex-shrink-0 ${selectedSport === sport
                                                ? 'bg-blue-600 text-white border-blue-500 shadow-lg shadow-blue-500/20'
                                                : 'bg-zinc-900 text-zinc-500 border-white/5 hover:border-white/20 hover:text-zinc-300'
                                                }`}
                                        >
                                            <span className="mr-1.5 opacity-70">
                                                {sport === 'basketball' && '🏀'}
                                                {sport === 'soccer' && '⚽'}
                                                {sport === 'tennis' && '🎾'}
                                                {sport === 'general' && '🎯'}
                                            </span>
                                            {sport}
                                        </button>
                                    ))}
                                </div>

                                <div
                                    onClick={() => imgInputRef.current?.click()}
                                    className="aspect-video w-full rounded-[32px] border-2 border-dashed border-blue-500/30 bg-blue-500/5 flex flex-col items-center justify-center cursor-pointer hover:border-blue-500/60 hover:bg-blue-500/10 transition-all group"
                                >
                                    <div className="w-16 h-16 rounded-full bg-blue-600/20 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                                        <PlusIcon className="w-8 h-8 text-blue-500" />
                                    </div>
                                    <p className="text-[11px] font-black text-white uppercase tracking-[0.2em]">Upload Target Photo</p>
                                    <p className="text-[8px] font-bold text-zinc-600 uppercase tracking-widest mt-2">Target profile required for Re-ID</p>
                                </div>
                            </div>
                        )}

                        {activePreset === 'highlight' && (
                            <div className="mt-8 w-full max-w-md p-6 bg-zinc-950 border border-zinc-900 rounded-[32px] animate-in slide-in-from-bottom-4 duration-300">
                                <p className="text-[10px] font-black text-amber-500 uppercase tracking-[0.2em] mb-4">Highlight Analysis Configuration</p>

                                <div className="flex justify-between items-center mb-2">
                                    <p className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest">Select Sport Context</p>
                                </div>
                                <div className="flex gap-2 mb-6 overflow-x-auto pb-2 scrollbar-hide">
                                    {(['basketball', 'soccer', 'tennis', 'general'] as SportType[]).map(sport => (
                                        <button
                                            key={sport}
                                            onClick={() => onSelectSport(sport)}
                                            className={`px-3 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest border transition-all flex-shrink-0 ${selectedSport === sport
                                                ? 'bg-amber-600 text-white border-amber-500 shadow-lg shadow-amber-500/20'
                                                : 'bg-zinc-900 text-zinc-500 border-white/5 hover:border-white/20 hover:text-zinc-300'
                                                }`}
                                        >
                                            <span className="mr-1.5 opacity-70">
                                                {sport === 'basketball' && '🏀'}
                                                {sport === 'soccer' && '⚽'}
                                                {sport === 'tennis' && '🎾'}
                                                {sport === 'general' && '🎯'}
                                            </span>
                                            {sport}
                                        </button>
                                    ))}
                                </div>

                                <p className="text-[13px] font-bold text-zinc-400 leading-relaxed uppercase">Ready to find the best {selectedSport} moments. Press &quot;Run Analysis&quot; for {selectedSport === 'general' ? 'auto-detection' : `specialized ${selectedSport} functionality`}.</p>
                            </div>
                        )}
                    </div>
                )}

                {messages.map((msg) => (
                    <div key={msg.id} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'} animate-in fade-in slide-in-from-bottom-2`}>
                        <div className={`flex flex-col gap-2 max-w-[85%] ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                            {msg.role === 'user' && msg.media?.images && (
                                <div className="flex flex-wrap gap-1 mb-1">
                                    {msg.media.images.map((img, i) => (
                                        <div key={i} className="relative group">
                                            <img src={img} className="w-24 h-24 rounded-xl object-cover border-2 border-blue-600 shadow-xl" alt="" />
                                            <div className="absolute inset-0 bg-blue-600/20 rounded-xl mix-blend-overlay"></div>
                                        </div>
                                    ))}
                                </div>
                            )}
                            <div className={`p-4 md:p-5 rounded-[24px] text-[14px] leading-relaxed ${msg.role === 'user' ? 'bg-blue-600 text-white rounded-tr-none shadow-xl shadow-blue-900/10 font-bold' : 'bg-[#111] text-zinc-100 rounded-tl-none border border-white/10 shadow-2xl'}`}>
                                {msg.content}
                                {msg.type === 'analysis_result' && msg.data?.highlights && (
                                    <div className="mt-6 space-y-2 border-t border-white/5 pt-4">
                                        <p className="text-[9px] font-black text-blue-500 uppercase tracking-widest mb-3">
                                            {msg.data.hasTarget ? 'Target Identification Logs' : 'Highlights'}
                                        </p>
                                        {msg.data.highlights.map((h: { description: string; score: number; startTime: number; endTime: number; identificationNote?: string }, i: number) => (
                                            <div key={i} className="bg-white/[0.03] p-3 rounded-xl border border-white/[0.03] flex justify-between items-center group/item hover:bg-white/5 transition-all">
                                                <div className="flex flex-col">
                                                    <span className="text-[11px] font-bold text-zinc-100 whitespace-normal break-words mr-3">{h.description}</span>
                                                    {msg.data.hasTarget && h.identificationNote && (
                                                        <span className="text-[8px] font-medium text-green-400/70 mt-0.5">✓ {h.identificationNote}</span>
                                                    )}
                                                    {msg.data.hasTarget && (
                                                        <span className="text-[8px] font-black text-blue-400/50 uppercase mt-0.5 tracking-tighter">Match Confidence: {h.score}%</span>
                                                    )}
                                                </div>
                                                <span className="text-[9px] text-blue-400 font-mono font-black bg-blue-500/10 px-2.5 py-1.5 rounded-lg shrink-0 border border-blue-500/20">{h.startTime.toFixed(1)}s - {h.endTime.toFixed(1)}s</span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                        <span className="mt-2 text-[8px] font-black text-zinc-600 uppercase tracking-[0.2em] px-2">{msg.role === 'assistant' ? 'Scouting Assistant' : 'Scout Master'}</span>
                    </div>
                ))}

                {isProcessing && (
                    <div className="flex items-start gap-3 animate-in fade-in">
                        <div className="w-8 h-8 rounded-lg bg-blue-600/10 border border-blue-500/20 flex items-center justify-center shrink-0">
                            <LoadingIcon className="w-3 h-3 text-blue-500" />
                        </div>
                        <div className="bg-[#111] px-5 py-3 rounded-2xl border border-white/10 shadow-2xl">
                            <div className="flex items-center gap-2">
                                <span className="w-1.5 h-1.5 bg-blue-500 rounded-full animate-ping"></span>
                                <span className="text-[10px] font-black uppercase text-white tracking-[0.2em]">{status}</span>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Input Bar */}
            <div className={`px-4 pb-6 pt-2 shrink-0 ${isFullView ? 'max-w-4xl mx-auto w-full' : ''}`}>
                <div className="relative group">
                    {activePreset !== 'none' && (
                        <div className="absolute -top-3 left-6 z-20 px-3 py-1 bg-blue-600 rounded-full border border-white/20 shadow-xl flex items-center gap-2 animate-in slide-in-from-bottom-2">
                            <span className="text-[9px] font-black text-white uppercase tracking-widest">{activePreset === 'tracking' ? 'Target Search' : 'Highlight'} Active</span>
                        </div>
                    )}

                    <div className="bg-[#0d0d0d] border border-white/10 rounded-[28px] overflow-hidden transition-all focus-within:border-blue-500/30">
                        {refImages.length > 0 && (
                            <div className="flex gap-2 px-5 pt-5 pb-2 overflow-x-auto scrollbar-hide border-b border-white/[0.03]">
                                {refImages.map((img, idx) => (
                                    <div key={idx} className="relative shrink-0">
                                        <img src={img} className="w-16 h-16 rounded-xl object-cover border-2 border-blue-600 shadow-lg" alt="" />
                                        <button onClick={() => setRefImages(prev => prev.filter((_, i) => i !== idx))} className="absolute -top-2 -right-2 w-5 h-5 bg-red-600 rounded-full flex items-center justify-center border border-white/10 text-white shadow-lg">
                                            <TrashIcon className="w-3 h-3" />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}

                        <div className="p-3">
                            <div className="px-3 pt-2 pb-1">
                                <textarea
                                    ref={textAreaRef}
                                    rows={1}
                                    placeholder={getPlaceholder()}
                                    className="w-full bg-transparent border-none outline-none font-medium text-white text-[15px] placeholder:text-zinc-800 resize-none min-h-[24px] max-h-[120px]"
                                    value={inputText}
                                    onChange={(e) => setInputText(e.target.value)}
                                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
                                    disabled={isProcessing}
                                />
                            </div>

                            <div className="flex items-center justify-between px-2 pb-1">
                                <div className="flex items-center gap-1">
                                    <button onClick={() => imgInputRef.current?.click()} className="w-10 h-10 rounded-xl hover:bg-white/5 flex items-center justify-center transition-all text-zinc-500 hover:text-blue-400"><CameraIcon className="w-5 h-5" /></button>
                                    {activePreset !== 'none' && <button onClick={() => { setActivePreset('none'); setRefImages([]); }} className="ml-2 px-3 py-1 bg-white/5 rounded-lg text-[9px] font-black text-zinc-500 uppercase tracking-widest hover:text-red-500">Reset</button>}
                                </div>

                                <button
                                    onClick={handleSend}
                                    disabled={isProcessing || (!selectedAsset && !inputText.trim() && refImages.length === 0)}
                                    className={`flex items-center gap-3 px-8 py-3 rounded-2xl transition-all ${(selectedAsset || inputText.trim() || activePreset !== 'none' || refImages.length > 0) && !isProcessing ? 'bg-blue-600 text-white shadow-lg hover:bg-blue-500' : 'bg-[#151515] text-zinc-700'}`}
                                >
                                    <span className="text-[10px] font-black uppercase tracking-[0.2em]">Start Search</span>
                                    {isProcessing ? <LoadingIcon className="w-3.5 h-3.5" /> : <SendIcon className="w-3.5 h-3.5" />}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
                <input type="file" className="hidden" ref={imgInputRef} accept="image/*" onChange={handleImageUpload} />
            </div>
        </div>
    );
};

export default ChatAssistant;

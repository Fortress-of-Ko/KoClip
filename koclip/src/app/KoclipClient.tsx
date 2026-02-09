'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Asset, VideoClip, Caption, ProcessingState, ChatMessage } from './types';
import { analyzeHighlights, SportType } from './services/geminiService';
import Timeline from './components/Timeline';
import ChatAssistant from './components/ChatAssistant';
import AssetSidebar from './components/AssetSidebar';
import { PlayIcon, PauseIcon, SparklesIcon, ScissorsIcon, CameraIcon, RobotIcon, CropIcon, TrashIcon, LoadingIcon, DownloadIcon } from './components/Icons';

const generateVideoThumbnail = (file: File): Promise<string> => {
    return new Promise((resolve) => {
        const video = document.createElement('video');
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        video.src = URL.createObjectURL(file);
        video.currentTime = 1;
        video.muted = true;
        video.onloadeddata = () => {
            canvas.width = video.videoWidth / 4;
            canvas.height = video.videoHeight / 4;
            ctx?.drawImage(video, 0, 0, canvas.width, canvas.height);
            const dataUrl = canvas.toDataURL('image/jpeg');
            URL.revokeObjectURL(video.src);
            resolve(dataUrl);
        };
        video.onerror = () => resolve("https://images.unsplash.com/photo-1485846234645-a62644f84728?w=320&q=80");
    });
};

const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = error => reject(error);
    });
};

export default function KoclipClient() {
    const [viewMode, setViewMode] = useState<'editor' | 'chat'>('editor');
    const [assets, setAssets] = useState<Asset[]>([]);
    const [clips, setClips] = useState<VideoClip[]>([]);
    const [selectedAsset, setSelectedAsset] = useState<Asset | null>(null);
    const [captions, setCaptions] = useState<Caption[]>([]);
    const [currentTime, setCurrentTime] = useState(0);
    const [isPlaying, setIsPlaying] = useState(false);
    const [isLeftOpen, setIsLeftOpen] = useState(true);
    const [isRightOpen, setIsRightOpen] = useState(true);
    const [capturedFrame, setCapturedFrame] = useState<string | null>(null);
    const [messages, setMessages] = useState<ChatMessage[]>([]);

    const [isSelectingTarget, setIsSelectingTarget] = useState(false);
    const [selectionRect, setSelectionRect] = useState<{ x1: number, y1: number, x2: number, y2: number } | null>(null);
    const [selectedSport, setSelectedSport] = useState<SportType>('basketball');

    const activeClipIndexRef = useRef<number>(0);
    const [processing, setProcessing] = useState<ProcessingState>({
        isAnalyzing: false,
        status: "Idle",
        progress: 0
    });

    const videoRef = useRef<HTMLVideoElement>(null);
    const videoContainerRef = useRef<HTMLDivElement>(null);

    const totalDuration = useMemo(() => {
        const dur = clips.reduce((acc, clip) => acc + clip.duration, 0);
        return dur > 0 ? dur : 0;
    }, [clips]);

    useEffect(() => {
        if (videoRef.current && clips.length > 0 && !isPlaying) {
            let accumulated = 0;
            let targetClip: VideoClip | null = null;
            let targetIndex = 0;

            for (let i = 0; i < clips.length; i++) {
                const clip = clips[i];
                if (currentTime >= accumulated && currentTime <= accumulated + clip.duration + 0.01) {
                    targetClip = clip;
                    targetIndex = i;
                    break;
                }
                accumulated += clip.duration;
            }

            if (targetClip) {
                const video = videoRef.current;
                const clipSeekTime = targetClip.startTime + (currentTime - accumulated);
                activeClipIndexRef.current = targetIndex;

                if (video.src !== targetClip.url) {
                    video.src = targetClip.url;
                    video.load();
                }
                video.currentTime = clipSeekTime;
            }
        }
    }, [currentTime, clips, isPlaying]);

    useEffect(() => {
        let frameId: number;
        const syncTick = () => {
            if (isPlaying && videoRef.current && clips.length > 0) {
                const video = videoRef.current;
                const currentIndex = activeClipIndexRef.current;
                const currentClip = clips[currentIndex];

                if (currentClip) {
                    if (video.currentTime >= currentClip.endTime - 0.05) {
                        const nextIndex = currentIndex + 1;
                        if (nextIndex < clips.length) {
                            const nextClip = clips[nextIndex];
                            activeClipIndexRef.current = nextIndex;
                            if (video.src === nextClip.url) {
                                video.currentTime = nextClip.startTime;
                            } else {
                                video.src = nextClip.url;
                                video.currentTime = nextClip.startTime;
                                video.play().catch(() => { });
                            }
                        } else {
                            setIsPlaying(false);
                            video.pause();
                            setCurrentTime(totalDuration);
                            return;
                        }
                    }

                    let accumulated = 0;
                    for (let i = 0; i < currentIndex; i++) {
                        accumulated += clips[i].duration;
                    }
                    const globalTime = accumulated + (video.currentTime - currentClip.startTime);
                    setCurrentTime(Math.min(totalDuration, Math.max(0, globalTime)));
                }
                frameId = requestAnimationFrame(syncTick);
            }
        };
        if (isPlaying) frameId = requestAnimationFrame(syncTick);
        return () => cancelAnimationFrame(frameId);
    }, [isPlaying, clips, totalDuration]);

    const togglePlay = () => {
        if (clips.length > 0) {
            const video = videoRef.current;
            if (!video) return;
            if (isPlaying) {
                video.pause();
            } else {
                let accumulated = 0;
                for (let i = 0; i < clips.length; i++) {
                    if (currentTime < accumulated + clips[i].duration) {
                        activeClipIndexRef.current = i;
                        break;
                    }
                    accumulated += clips[i].duration;
                }
                video.play().catch(() => setIsPlaying(false));
            }
            setIsPlaying(!isPlaying);
        }
    };

    const handleSelectionStart = (e: React.MouseEvent) => {
        if (!isSelectingTarget || !videoContainerRef.current) return;
        const rect = videoContainerRef.current.getBoundingClientRect();
        setSelectionRect({
            x1: e.clientX - rect.left,
            y1: e.clientY - rect.top,
            x2: e.clientX - rect.left,
            y2: e.clientY - rect.top
        });
    };

    const handleSelectionMove = (e: React.MouseEvent) => {
        if (!isSelectingTarget || !selectionRect || !videoContainerRef.current) return;
        const rect = videoContainerRef.current.getBoundingClientRect();
        setSelectionRect(prev => prev ? ({
            ...prev,
            x2: e.clientX - rect.left,
            y2: e.clientY - rect.top
        }) : null);
    };

    const handleSelectionEnd = () => {
        if (!isSelectingTarget || !selectionRect || !videoRef.current || !videoContainerRef.current) return;

        const video = videoRef.current;
        const container = videoContainerRef.current;
        const rect = container.getBoundingClientRect();

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');

        const x = Math.min(selectionRect.x1, selectionRect.x2);
        const y = Math.min(selectionRect.y1, selectionRect.y2);
        const width = Math.abs(selectionRect.x2 - selectionRect.x1);
        const height = Math.abs(selectionRect.y2 - selectionRect.y1);

        if (width < 5 || height < 5) {
            setIsSelectingTarget(false);
            setSelectionRect(null);
            return;
        }

        const scaleX = video.videoWidth / rect.width;
        const scaleY = video.videoHeight / rect.height;

        canvas.width = width * scaleX;
        canvas.height = height * scaleY;

        ctx?.drawImage(
            video,
            x * scaleX, y * scaleY, width * scaleX, height * scaleY,
            0, 0, canvas.width, canvas.height
        );

        const dataUrl = canvas.toDataURL('image/jpeg');
        setCapturedFrame(dataUrl);
        setIsSelectingTarget(false);
        setSelectionRect(null);
    };

    const handleSplit = () => {
        if (clips.length === 0) return;
        let accumulated = 0;
        let targetIndex = -1;
        for (let i = 0; i < clips.length; i++) {
            const clipEnd = accumulated + clips[i].duration;
            if (currentTime >= accumulated && currentTime < clipEnd) {
                targetIndex = i;
                break;
            }
            accumulated += clips[i].duration;
        }
        if (targetIndex !== -1) {
            const targetClip = clips[targetIndex];
            const splitPointInClip = currentTime - accumulated;
            if (splitPointInClip < 0.1 || targetClip.duration - splitPointInClip < 0.1) return;
            const clip1: VideoClip = {
                ...targetClip,
                id: `clip-${Date.now()}-s1`,
                endTime: targetClip.startTime + splitPointInClip,
                duration: splitPointInClip
            };
            const clip2: VideoClip = {
                ...targetClip,
                id: `clip-${Date.now()}-s2`,
                startTime: targetClip.startTime + splitPointInClip,
                duration: targetClip.duration - splitPointInClip
            };
            const newClips = [...clips];
            newClips.splice(targetIndex, 1, clip1, clip2);
            setClips(newClips);
        }
    };

    const handleExport = () => {
        if (clips.length === 0) return;
        const assetName = selectedAsset?.file?.name || 'video.mp4';

        let content = `=== KOCLIP HIGHLIGHT EXPORT ===\n`;
        content += `Source: ${assetName}\n`;
        content += `Total Highlights: ${clips.length}\n`;
        content += `Export Date: ${new Date().toLocaleString()}\n\n`;

        content += `--- TIMESTAMPS ---\n`;
        clips.forEach((clip, i) => {
            const end = clip.startTime + clip.duration;
            content += `[Highlight ${i + 1}] ${clip.startTime.toFixed(2)}s - ${end.toFixed(2)}s\n`;
        });

        content += `\n--- FFMPEG COMMANDS (Run in terminal to extract video clips) ---\n`;
        content += `Note: Requires FFmpeg installed (https://ffmpeg.org)\n\n`;
        content += `# 1. Extract individual clips:\n`;

        clips.forEach((clip, i) => {
            content += `ffmpeg -i "${assetName}" -ss ${clip.startTime.toFixed(3)} -t ${clip.duration.toFixed(3)} -c:v libx264 -c:a aac "highlight_${i + 1}.mp4"\n`;
        });

        content += `\n# 2. Merge all highlights into one file:\n`;
        content += `(Create a file named 'list.txt' with the following lines:)\n`;
        clips.forEach((_, i) => content += `file 'highlight_${i + 1}.mp4'\n`);
        content += `\n(Then run this command:)\n`;
        content += `ffmpeg -f concat -safe 0 -i list.txt -c copy "final_koclip_highlight.mp4"\n`;

        const blob = new Blob([content], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `koclip_export_${Date.now()}.txt`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    };

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (!files || files.length === 0) return;
        setProcessing({ isAnalyzing: true, status: "Loading video...", progress: 0 });

        try {
            const newAssets: Asset[] = [];
            for (let i = 0; i < files.length; i++) {
                const file = files[i];
                const url = URL.createObjectURL(file);
                const isVideo = file.type.startsWith('video/');
                let duration = 0;
                let thumbnail = "";

                if (isVideo) {
                    try {
                        const tempVideo = document.createElement('video');
                        tempVideo.src = url;
                        await new Promise((resolve) => {
                            tempVideo.onloadedmetadata = resolve;
                            tempVideo.onerror = resolve;
                        });
                        duration = tempVideo.duration || 0;
                        thumbnail = await generateVideoThumbnail(file).catch(() => "");
                    } catch (err) {
                        console.error("Video processing error:", err);
                    }
                }

                const asset: Asset = {
                    id: Math.random().toString(36).substr(2, 9),
                    type: isVideo ? 'video' : 'image',
                    url,
                    file,
                    name: file.name,
                    thumbnail,
                    duration: isVideo ? duration : undefined
                };
                newAssets.push(asset);
                if (i === 0 && isVideo) setSelectedAsset(asset);
            }
            setAssets(prev => [...prev, ...newAssets]);
        } catch (error) {
            console.error("File upload flow error:", error);
        } finally {
            setProcessing({ isAnalyzing: false, status: "Ready", progress: 0 });
        }
    };

    const addToTimeline = (asset: Asset) => {
        if (asset.type !== 'video') return;
        const newClip: VideoClip = {
            id: `clip-${Date.now()}`,
            assetId: asset.id,
            url: asset.url,
            name: asset.name,
            duration: asset.duration || 0,
            startTime: 0,
            endTime: asset.duration || 0,
            thumbnail: asset.thumbnail
        };
        setClips(prev => [...prev, newClip]);
    };

    // Prevent accidental back navigation and refresh
    useEffect(() => {
        const handleBeforeUnload = (e: BeforeUnloadEvent) => {
            if (assets.length > 0) {
                e.preventDefault();
                e.returnValue = '';
            }
        };

        const handlePopState = () => {
            if (assets.length > 0) {
                // Trap the user on the current page
                window.history.pushState(null, '', window.location.href);
                // Optional: You could show a custom toast here
            }
        };

        window.addEventListener('beforeunload', handleBeforeUnload);

        // Push distinct state to allow trapping
        window.history.pushState(null, '', window.location.href);
        window.addEventListener('popstate', handlePopState);

        return () => {
            window.removeEventListener('beforeunload', handleBeforeUnload);
            window.removeEventListener('popstate', handlePopState);
        };
    }, [assets.length]);

    const handleSendMessage = async (text: string, refImages?: string[], refAudio?: string, audioName?: string) => {
        // Extract clean YouTube URL from message (handle text + url case)
        const urlMatch = text.match(/(https?:\/\/[^\s]+)/);
        const extractedUrl = urlMatch ? urlMatch[0] : null;
        const isYouTube = extractedUrl ? (extractedUrl.includes('youtube.com') || extractedUrl.includes('youtu.be')) : false;

        if ((!selectedAsset || selectedAsset.type !== 'video') && !isYouTube) return;

        const userMsg: ChatMessage = {
            id: `msg-${Date.now()}-user`,
            role: 'user',
            content: text || "Analyze this target's movements.",
            timestamp: new Date(),
            media: { images: refImages, audioName: audioName }
        };
        setMessages(prev => [...prev, userMsg]);

        let targetAsset = selectedAsset;
        if (!targetAsset && isYouTube && extractedUrl) {
            const newAsset: Asset = {
                id: `yt-${Date.now()}`,
                type: 'video',
                url: extractedUrl, // Use clean URL (no surrounding text)
                name: 'YouTube Video',
                thumbnail: '',
                duration: 0
            };
            setAssets(prev => [...prev, newAsset]);
            setSelectedAsset(newAsset);
            targetAsset = newAsset;
        }

        setProcessing({ isAnalyzing: true, status: isYouTube ? "Analyzing YouTube Link..." : "Analyzing sports action...", progress: 10 });

        try {
            const videoInput = targetAsset!.file ? targetAsset!.file : targetAsset!.url;

            const result = await analyzeHighlights(
                videoInput,
                refImages,
                text,
                refAudio,
                (status) => setProcessing(prev => ({ ...prev, status })),
                targetAsset!.duration || 0,
                targetAsset!.url,
                selectedSport
            );

            const maxDur = targetAsset!.duration || 9999;
            const highlightClips: VideoClip[] = (result.highlights || []).map((h, i) => {
                let start = Math.min(maxDur, Math.max(0, h.startTime));
                let end = Math.min(maxDur, Math.max(start + 0.1, h.endTime));

                // Removed artificial padding as per user request (was 2.0s)
                const PADDING = 0;
                start = Math.max(0, start - PADDING);
                end = Math.min(maxDur, end + PADDING);

                return {
                    id: `h-${Date.now()}-${i}`,
                    assetId: targetAsset!.id,
                    url: targetAsset!.url,
                    name: h.description,
                    duration: end - start,
                    startTime: start,
                    endTime: end,
                    thumbnail: targetAsset!.thumbnail || ''
                };
            });

            if (highlightClips.length > 0) {
                setClips(highlightClips);
                setCurrentTime(0);
                activeClipIndexRef.current = 0;
            }

            if (result.captions) setCaptions(result.captions);

            setMessages(prev => [...prev, {
                id: `msg-${Date.now()}-ai`,
                role: 'assistant',
                content: result.summary || "Player identification and motion analysis complete.",
                timestamp: new Date(),
                type: 'analysis_result',
                data: { highlights: result.highlights, asset: targetAsset, captionsCount: result.captions?.length, hasTarget: (refImages?.length || 0) > 0 }
            }]);
            setProcessing({ isAnalyzing: false, status: "Done", progress: 100 });
            setCapturedFrame(null);
        } catch (err: any) {
            console.error("Gemini Error:", err);
            setMessages(prev => [...prev, { id: `msg-${Date.now()}-error`, role: 'assistant', content: `Error occurred: ${err.message}`, timestamp: new Date() }]);
            setProcessing({ isAnalyzing: false, status: "Error", progress: 0 });
        }
    };

    return (
        <div className="flex flex-col h-screen bg-[#050505] text-[#f5f5f5] overflow-hidden select-none font-sans">
            <nav className="h-16 border-b border-white/[0.05] bg-[#0d0d0d] flex items-center justify-between px-8 z-[100] shrink-0 shadow-xl">
                <div className="flex items-center gap-4">
                    <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center shadow-lg shadow-blue-600/30">
                        <SparklesIcon className="text-white w-6 h-6" />
                    </div>
                    <div>
                        <h1 className="text-[13px] font-black uppercase tracking-[0.2em]">Koclip</h1>
                        <p className="text-[8px] font-black text-blue-500 uppercase tracking-widest mt-0.5">Forensic AI Engine</p>
                    </div>
                </div>
                <div className="bg-[#1a1a1a] p-1 rounded-2xl flex items-center gap-1 shadow-inner border border-white/5">
                    <button onClick={() => setViewMode('editor')} className={`px-6 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${viewMode === 'editor' ? 'bg-zinc-800 text-white shadow-lg' : 'text-zinc-500 hover:text-zinc-400'}`}>Editor</button>
                    <button onClick={() => setViewMode('chat')} className={`px-6 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-2 ${viewMode === 'chat' ? 'bg-blue-600 text-white shadow-lg' : 'text-zinc-500 hover:text-zinc-400'}`}><RobotIcon className="w-3.5 h-3.5" />Chat</button>
                </div>
                <div className="flex items-center gap-2 opacity-30">
                    <span className="text-[8px] font-black uppercase tracking-widest">v3.7 Action-Sync Ready</span>
                </div>
            </nav>
            <main className="flex-1 flex overflow-hidden relative">
                {viewMode === 'editor' && (
                    <>
                        {/* Left Sidebar */}
                        <div className="relative flex shrink-0 h-full border-r border-white/5">
                            <div className={`transition-all duration-300 ease-in-out bg-[#0a0a0a] ${isLeftOpen ? 'w-80' : 'w-0'} overflow-hidden`}>
                                <AssetSidebar assets={assets} onUpload={handleFileUpload} onAddToTimeline={addToTimeline} selectedAssetId={selectedAsset?.id} onSelectAsset={setSelectedAsset} />
                            </div>
                            <button onClick={() => setIsLeftOpen(!isLeftOpen)} className="absolute -right-3 top-[10%] z-[110] w-6 h-12 bg-[#1a1a1a] border border-white/10 rounded-full flex items-center justify-center hover:bg-[#222] transition-all"><span className={`text-[10px] text-zinc-300 font-bold ${isLeftOpen ? '' : 'rotate-180'}`}>‹</span></button>
                        </div>

                        {/* Middle Section */}
                        <div className="flex-1 flex flex-col min-w-0 bg-[#000] relative">
                            <div className="flex-1 flex flex-col items-center justify-center p-6 lg:p-10 overflow-hidden relative">
                                <div
                                    ref={videoContainerRef}
                                    className={`relative w-full max-w-5xl aspect-video bg-[#0d0d0d] rounded-[32px] overflow-hidden shadow-2xl border border-white/5 ${isSelectingTarget ? 'cursor-crosshair' : ''}`}
                                    onMouseDown={handleSelectionStart}
                                    onMouseMove={handleSelectionMove}
                                    onMouseUp={handleSelectionEnd}
                                >
                                    {clips.length > 0 || selectedAsset ? (
                                        <>
                                            <video ref={videoRef} className="w-full h-full object-contain bg-black" onEnded={() => setIsPlaying(false)} playsInline crossOrigin="anonymous" />

                                            {isSelectingTarget && (
                                                <div className="absolute inset-0 bg-black/60 z-50 flex items-center justify-center">
                                                    {selectionRect && (
                                                        <div
                                                            className="absolute border-2 border-blue-500 bg-blue-500/10 shadow-[0_0_20px_rgba(59,130,246,0.2)]"
                                                            style={{
                                                                left: Math.min(selectionRect.x1, selectionRect.x2),
                                                                top: Math.min(selectionRect.y1, selectionRect.y2),
                                                                width: Math.abs(selectionRect.x2 - selectionRect.x1),
                                                                height: Math.abs(selectionRect.y2 - selectionRect.y1)
                                                            }}
                                                        >
                                                            <div className="absolute top-0 left-0 w-3 h-3 border-l-2 border-t-2 border-white"></div>
                                                            <div className="absolute top-0 right-0 w-3 h-3 border-r-2 border-t-2 border-white"></div>
                                                            <div className="absolute bottom-0 left-0 w-3 h-3 border-l-2 border-b-2 border-white"></div>
                                                            <div className="absolute bottom-0 right-0 w-3 h-3 border-r-2 border-b-2 border-white"></div>
                                                        </div>
                                                    )}
                                                    <div className="text-white text-[10px] font-black uppercase tracking-[0.4em] opacity-40 animate-pulse pointer-events-none">Define Target Boundary</div>
                                                </div>
                                            )}

                                            {!isPlaying && !isSelectingTarget && (
                                                <div className="absolute inset-0 bg-black/30 flex items-center justify-center cursor-pointer z-10" onClick={togglePlay}>
                                                    <div className="w-16 h-16 rounded-full glass border border-white/20 flex items-center justify-center hover:scale-110 transition-all shadow-2xl"><PlayIcon className="w-6 h-6 ml-1 text-white" /></div>
                                                </div>
                                            )}
                                        </>
                                    ) : (
                                        <div className="w-full h-full flex flex-col items-center justify-center opacity-20">
                                            <p className="text-[12px] font-black uppercase tracking-[0.4em]">Ready for Import</p>
                                        </div>
                                    )}
                                </div>

                                {/* Editor Control Bar */}
                                <div className="mt-8 flex items-center gap-6 z-30">
                                    <div className="flex items-center gap-3">
                                        <button onClick={togglePlay} className="w-12 h-12 rounded-2xl glass border border-white/10 flex items-center justify-center hover:bg-white/5 transition-all shadow-lg active:scale-95">{isPlaying ? <PauseIcon className="w-5 h-5 text-white" /> : <PlayIcon className="w-5 h-5 ml-0.5 text-white" />}</button>
                                        <button onClick={handleSplit} className="h-12 px-5 rounded-2xl glass border border-white/10 flex items-center gap-3 hover:border-blue-500/50 transition-all group active:scale-95"><ScissorsIcon className="w-4 h-4 text-zinc-500 group-hover:text-blue-500" /><span className="text-[9px] font-black uppercase tracking-widest text-zinc-500 group-hover:text-white">Cut Segment</span></button>
                                        <button
                                            onClick={() => { setIsPlaying(false); videoRef.current?.pause(); setIsSelectingTarget(true); }}
                                            className={`h-12 px-5 rounded-2xl glass border transition-all flex items-center gap-3 active:scale-95 ${isSelectingTarget ? 'border-blue-600 bg-blue-600/10' : 'border-white/10 hover:border-blue-500/50'}`}
                                        >
                                            <CropIcon className={`w-4 h-4 ${isSelectingTarget ? 'text-blue-500' : 'text-zinc-600'}`} />
                                            <span className={`text-[9px] font-black uppercase tracking-widest ${isSelectingTarget ? 'text-white' : 'text-zinc-500'}`}>Identify Target</span>
                                        </button>

                                        <button
                                            onClick={handleExport}
                                            disabled={clips.length === 0}
                                            className={`h-12 px-5 rounded-2xl glass border transition-all flex items-center gap-3 active:scale-95 ${clips.length === 0 ? 'opacity-50 cursor-not-allowed border-white/5' : 'border-white/10 hover:border-blue-500/50 hover:bg-white/5'}`}
                                        >
                                            <DownloadIcon className="w-4 h-4 text-zinc-500 group-hover:text-blue-500" />
                                            <span className="text-[9px] font-black uppercase tracking-widest text-zinc-500 group-hover:text-white">Export Data</span>
                                        </button>
                                    </div>

                                    {capturedFrame && (
                                        <div className="flex items-center gap-4 pl-6 border-l border-white/10 animate-in slide-in-from-left-4">
                                            <div className="relative group">
                                                <img src={capturedFrame} className="w-12 h-12 rounded-xl object-cover border-2 border-blue-500 shadow-xl" alt="Target" />
                                                <button onClick={() => setCapturedFrame(null)} className="absolute -top-2 -right-2 w-5 h-5 bg-red-600 rounded-full flex items-center justify-center border border-black/20 text-white shadow-lg"><TrashIcon className="w-2.5 h-2.5" /></button>
                                            </div>
                                            <div className="flex flex-col gap-1.5">
                                                <span className="text-[8px] font-black text-blue-500 uppercase tracking-widest">Profile Captured</span>
                                                <button
                                                    onClick={() => handleSendMessage("Analyze this target.", [capturedFrame])}
                                                    disabled={processing.isAnalyzing}
                                                    className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg text-[9px] font-black uppercase tracking-widest text-white transition-all shadow-lg flex items-center gap-2"
                                                >
                                                    {processing.isAnalyzing ? <LoadingIcon className="w-3 h-3" /> : <><SparklesIcon className="w-3 h-3" /> Deep Analysis</>}
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="h-60 w-full shrink-0 border-t border-white/5 bg-[#030303]">
                                <Timeline clips={clips} captions={captions} currentTime={currentTime} onTimeChange={setCurrentTime} onRemoveClip={(id) => setClips(prev => prev.filter(c => c.id !== id))} totalDuration={totalDuration} />
                            </div>
                        </div>

                        {/* Right Sidebar (Chat) */}
                        <div className="relative flex shrink-0 h-full border-l border-white/5">
                            <button onClick={() => setIsRightOpen(!isRightOpen)} className="absolute -left-3 top-[10%] z-[110] w-6 h-12 bg-[#1a1a1a] border border-white/10 rounded-full flex items-center justify-center hover:bg-[#222] transition-all"><span className={`text-[10px] text-zinc-300 font-bold ${isRightOpen ? '' : 'rotate-180'}`}>›</span></button>
                            <div className={`transition-all duration-300 ease-in-out bg-[#050505] ${isRightOpen ? 'w-[400px]' : 'w-0'} overflow-hidden`}>
                                <ChatAssistant selectedAsset={selectedAsset} messages={messages} onSendMessage={handleSendMessage} onUpload={handleFileUpload} isProcessing={processing.isAnalyzing} status={processing.status} capturedFrame={capturedFrame} onClearCapturedFrame={() => setCapturedFrame(null)} selectedSport={selectedSport} onSelectSport={setSelectedSport} />
                            </div>
                        </div>
                    </>
                )}
                {viewMode === 'chat' && (
                    <div className="flex-1 w-full bg-[#050505] animate-in fade-in duration-500">
                        <ChatAssistant isFullView selectedAsset={selectedAsset} messages={messages} onSendMessage={handleSendMessage} onUpload={handleFileUpload} isProcessing={processing.isAnalyzing} status={processing.status} capturedFrame={capturedFrame} onClearCapturedFrame={() => setCapturedFrame(null)} selectedSport={selectedSport} onSelectSport={setSelectedSport} />
                    </div>
                )}
            </main>
        </div>
    );
}

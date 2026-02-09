'use client';

import React, { useRef, useState, useEffect, useCallback, useMemo } from 'react';
import { VideoClip, Caption } from '../types';
import { TrashIcon } from './Icons';

interface TimelineProps {
    clips: VideoClip[];
    captions: Caption[];
    currentTime: number;
    onTimeChange: (time: number) => void;
    onRemoveClip: (id: string) => void;
    totalDuration: number;
}

const Timeline: React.FC<TimelineProps> = ({ clips, captions, currentTime, onTimeChange, onRemoveClip, totalDuration }) => {
    const scrollRef = useRef<HTMLDivElement>(null);
    const [isDragging, setIsDragging] = useState(false);
    const [zoomLevel, setZoomLevel] = useState(120);

    const TIMELINE_START_OFFSET = 100;
    const contentWidth = useMemo(() => (totalDuration * zoomLevel) + (TIMELINE_START_OFFSET * 2) + 200, [totalDuration, zoomLevel]);

    const updateTimeFromEvent = useCallback((e: MouseEvent | TouchEvent | React.MouseEvent | React.TouchEvent) => {
        if (!scrollRef.current) return;

        const rect = scrollRef.current.getBoundingClientRect();
        const clientX = 'touches' in e ? (e as TouchEvent).touches[0].clientX : (e as MouseEvent).clientX;
        const scrollLeft = scrollRef.current.scrollLeft;
        const x = clientX - rect.left + scrollLeft - TIMELINE_START_OFFSET;

        let time = Math.max(0, Math.min(totalDuration, x / zoomLevel));

        // Snapping
        const snapThreshold = 8 / zoomLevel;
        let accumulated = 0;
        for (const clip of clips) {
            if (Math.abs(time - accumulated) < snapThreshold) { time = accumulated; break; }
            accumulated += clip.duration;
            if (Math.abs(time - accumulated) < snapThreshold) { time = accumulated; break; }
        }

        onTimeChange(time);
    }, [onTimeChange, totalDuration, zoomLevel, TIMELINE_START_OFFSET, clips]);

    const handleMouseDown = (e: React.MouseEvent | React.TouchEvent) => {
        if ((e.target as HTMLElement).closest('button')) return;
        setIsDragging(true);
        updateTimeFromEvent(e);
    };

    useEffect(() => {
        const handleMove = (e: MouseEvent | TouchEvent) => {
            if (isDragging) {
                if (e.cancelable) e.preventDefault();
                updateTimeFromEvent(e);
            }
        };
        const handleUp = () => setIsDragging(false);

        if (isDragging) {
            window.addEventListener('mousemove', handleMove);
            window.addEventListener('mouseup', handleUp);
            window.addEventListener('touchmove', handleMove, { passive: false });
            window.addEventListener('touchend', handleUp);
        }
        return () => {
            window.removeEventListener('mousemove', handleMove);
            window.removeEventListener('mouseup', handleUp);
            window.removeEventListener('touchmove', handleMove);
            window.removeEventListener('touchend', handleUp);
        };
    }, [isDragging, updateTimeFromEvent]);

    return (
        <div className="flex flex-col w-full h-full bg-[#030303] border-t border-white/5 select-none overflow-hidden font-sans">
            {/* Upper Control Strip */}
            <div className="flex justify-between items-center px-6 h-10 border-b border-white/[0.03] bg-[#080808] shrink-0">
                <div className="flex items-center gap-4">
                    <span className="text-[10px] font-black uppercase tracking-[0.2em] text-zinc-600">Sequencer v1.0</span>
                    <div className="flex items-center gap-3 font-mono text-[11px]">
                        <span className="text-blue-500 font-bold">{currentTime.toFixed(3)}s</span>
                        <span className="text-zinc-700">/</span>
                        <span className="text-zinc-600">{totalDuration.toFixed(3)}s</span>
                    </div>
                </div>

                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2">
                        <span className="text-[9px] font-black text-zinc-700 uppercase">Zoom</span>
                        <input
                            type="range" min="40" max="500" value={zoomLevel}
                            onChange={(e) => setZoomLevel(parseInt(e.target.value))}
                            className="w-24 h-0.5 bg-zinc-800 rounded-full appearance-none cursor-pointer accent-blue-600"
                        />
                    </div>
                </div>
            </div>

            <div
                ref={scrollRef}
                className="relative flex-1 overflow-x-auto overflow-y-hidden scrollbar-thin scrollbar-thumb-zinc-800 scrollbar-track-transparent"
                onMouseDown={handleMouseDown}
                onTouchStart={handleMouseDown}
            >
                <div className="relative h-full" style={{ width: `${contentWidth}px` }}>

                    {/* Main Grid Line */}
                    <div className="absolute inset-0 pointer-events-none" style={{ marginLeft: `${TIMELINE_START_OFFSET}px` }}>
                        <div className="absolute inset-0 opacity-[0.03]"
                            style={{
                                backgroundImage: `linear-gradient(to right, white 1px, transparent 1px)`,
                                backgroundSize: `${zoomLevel / 10}px 100%`,
                                width: `${totalDuration * zoomLevel}px`
                            }} />
                        <div className="absolute inset-0 opacity-[0.05]"
                            style={{
                                backgroundImage: `linear-gradient(to right, white 1px, transparent 1px)`,
                                backgroundSize: `${zoomLevel}px 100%`,
                                width: `${totalDuration * zoomLevel}px`
                            }} />

                        {/* Void Zone */}
                        <div
                            className="absolute top-0 bottom-0 pointer-events-none bg-[#000]/60"
                            style={{
                                left: `${totalDuration * zoomLevel}px`,
                                width: '2000px',
                                background: 'repeating-linear-gradient(135deg, transparent, transparent 10px, rgba(255,255,255,0.02) 10px, rgba(255,255,255,0.02) 20px)'
                            }}
                        />
                    </div>

                    {/* Time Ruler */}
                    <div className="absolute top-0 left-0 w-full h-8 bg-[#080808] border-b border-white/[0.02]">
                        {Array.from({ length: Math.ceil(totalDuration) + 1 }).map((_, i) => (
                            <div
                                key={i}
                                className={`absolute top-0 bottom-0 border-l ${i % 5 === 0 ? 'border-zinc-500 h-full' : 'border-zinc-800 h-2/3'}`}
                                style={{ left: `${TIMELINE_START_OFFSET + (i * zoomLevel)}px` }}
                            >
                                <span className={`absolute top-1.5 left-1.5 text-[8px] font-black ${i % 5 === 0 ? 'text-zinc-400' : 'text-zinc-700'}`}>
                                    {i}s
                                </span>
                            </div>
                        ))}
                    </div>

                    {/* Video Track (Main) */}
                    <div className="absolute top-12 left-0 right-0 h-24 flex items-center">
                        <div className="relative h-20 flex items-center" style={{ marginLeft: `${TIMELINE_START_OFFSET}px` }}>
                            {clips.map((clip) => (
                                <div
                                    key={clip.id}
                                    className="group relative h-16 bg-[#0f0f0f] border border-white/10 rounded-lg overflow-hidden flex-shrink-0 transition-all hover:bg-[#141414] shadow-lg"
                                    style={{ width: `${clip.duration * zoomLevel}px`, marginRight: '1px' }}
                                >
                                    <img src={clip.thumbnail} className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none" alt="" />

                                    {/* Clip Edge Handles */}
                                    <div className="absolute left-0 top-0 bottom-0 w-1 bg-zinc-800 opacity-40 group-hover:bg-blue-500/50" />
                                    <div className="absolute right-0 top-0 bottom-0 w-1 bg-zinc-800 opacity-40 group-hover:bg-blue-500/50" />

                                    <div className="absolute inset-0 p-2 flex flex-col justify-between z-10">
                                        <div className="flex justify-between items-start">
                                            <p className="text-white font-black text-[8px] uppercase truncate w-[85%]">{clip.name}</p>
                                            <button
                                                onClick={(e) => { e.stopPropagation(); onRemoveClip(clip.id); }}
                                                className="w-4 h-4 bg-red-600/10 hover:bg-red-600 rounded flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all"
                                            >
                                                <TrashIcon className="w-2 h-2 text-white" />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Caption Track */}
                    <div className="absolute top-36 left-0 right-0 h-8 flex items-center border-t border-white/[0.03]">
                        <div className="relative h-4 flex items-center" style={{ marginLeft: `${TIMELINE_START_OFFSET}px` }}>
                            {captions.map((cap) => (
                                <div
                                    key={cap.id}
                                    className="absolute h-3 bg-blue-600/20 border border-blue-500/30 rounded-full flex items-center px-2 group cursor-help hover:bg-blue-600/40"
                                    style={{ left: `${cap.start * zoomLevel}px`, width: `${(cap.end - cap.start) * zoomLevel}px` }}
                                >
                                    <span className="text-[6px] font-black text-blue-400 truncate uppercase">{cap.text}</span>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Playhead */}
                    <div
                        className="absolute top-0 bottom-0 w-[2px] bg-blue-600 z-50 pointer-events-none"
                        style={{ left: `${TIMELINE_START_OFFSET + (currentTime * zoomLevel)}px` }}
                    >
                        <div className="absolute -top-1 -left-[7px] w-4 h-4 bg-blue-600 rounded-full border-2 border-white shadow-2xl" />

                        {/* Floating Timecode */}
                        <div className="absolute bottom-4 -left-1/2 transform -translate-x-1/2 px-2 py-1 bg-blue-600 rounded-md text-[9px] font-mono font-black text-white shadow-xl whitespace-nowrap">
                            {currentTime.toFixed(2)}s
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Timeline;

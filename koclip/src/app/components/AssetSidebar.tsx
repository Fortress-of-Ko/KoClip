'use client';

import React from 'react';
import { Asset } from '../types';
import { PlusIcon } from './Icons';

interface AssetSidebarProps {
    assets: Asset[];
    onUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
    onAddToTimeline: (asset: Asset) => void;
    selectedAssetId?: string;
    onSelectAsset: (asset: Asset) => void;
}

const AssetSidebar: React.FC<AssetSidebarProps> = ({
    assets,
    onUpload,
    onAddToTimeline,
    selectedAssetId,
    onSelectAsset
}) => {
    return (
        <div className="flex flex-col h-full w-72">
            <div className="p-6 border-b border-[#1a1a1a] flex justify-between items-center shrink-0">
                <h2 className="text-[10px] font-black uppercase tracking-[0.2em] text-zinc-400">Media Library</h2>
                <label className="cursor-pointer w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-800 hover:border-blue-500/50 flex items-center justify-center transition-all group active:scale-95">
                    <PlusIcon className="w-4 h-4 text-zinc-400 group-hover:text-blue-500" />
                    <input type="file" className="hidden" multiple accept="video/*,image/*" onChange={onUpload} />
                </label>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4 scrollbar-hide">
                {assets.length === 0 ? (
                    <label className="h-full flex flex-col items-center justify-center text-center cursor-pointer group hover:bg-white/[0.02] rounded-3xl transition-all border-2 border-dashed border-transparent hover:border-zinc-800">
                        <input type="file" className="hidden" multiple accept="video/*,image/*" onChange={onUpload} />
                        <div className="w-16 h-16 rounded-full bg-zinc-900 flex items-center justify-center mb-6 group-hover:scale-110 group-hover:bg-blue-600/10 transition-all">
                            <PlusIcon className="w-6 h-6 text-zinc-500 group-hover:text-blue-500" />
                        </div>
                        <p className="text-[10px] font-black uppercase tracking-[0.3em] text-zinc-400 group-hover:text-zinc-200">Import Media</p>
                        <p className="text-[8px] font-black uppercase tracking-[0.2em] text-zinc-600 mt-2">Click to start editing</p>
                    </label>
                ) : (
                    assets.map((asset) => (
                        <div
                            key={asset.id}
                            onClick={() => onSelectAsset(asset)}
                            className={`group relative rounded-2xl overflow-hidden border-2 cursor-pointer transition-all ${selectedAssetId === asset.id ? 'border-blue-600 bg-blue-600/5 shadow-2xl' : 'border-zinc-900 bg-zinc-950/50 hover:border-zinc-800'
                                }`}
                        >
                            <div className="aspect-video relative overflow-hidden bg-black">
                                <img src={asset.thumbnail} className="w-full h-full object-cover opacity-70 group-hover:opacity-100 transition-opacity" alt={asset.name} />
                                <div className="absolute inset-0 bg-black/40 group-hover:bg-transparent transition-all"></div>

                                {/* Duration Tag */}
                                {asset.duration && (
                                    <div className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 border border-white/5 text-[9px] font-mono text-zinc-300">
                                        {Math.round(asset.duration)}s
                                    </div>
                                )}
                            </div>

                            <div className="p-3">
                                <p className="text-[10px] font-black uppercase text-zinc-100 truncate tracking-tight">{asset.name}</p>
                                <p className="text-[8px] font-black text-zinc-500 uppercase mt-1 tracking-widest">{asset.type}</p>
                            </div>

                            <button
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onAddToTimeline(asset);
                                }}
                                className="absolute top-2 right-2 w-8 h-8 bg-blue-600 text-white rounded-full opacity-0 group-hover:opacity-100 transition-all shadow-xl flex items-center justify-center scale-90 group-hover:scale-100 active:scale-90"
                            >
                                <PlusIcon className="w-4 h-4" />
                            </button>
                        </div>
                    ))
                )}
            </div>
        </div>
    );
};

export default AssetSidebar;

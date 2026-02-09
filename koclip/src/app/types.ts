export type AssetType = 'video' | 'image' | 'audio';

export interface Asset {
    id: string;
    type: AssetType;
    url: string;
    file?: File;
    name: string;
    thumbnail: string;
    duration?: number;
}

export interface VideoClip {
    id: string;
    assetId: string;
    url: string;
    name: string;
    duration: number;
    startTime: number;
    endTime: number;
    thumbnail: string;
}

export interface Caption {
    id: string;
    text: string;
    start: number;
    end: number;
}

export interface HighlightSegment {
    startTime: number;
    endTime: number;
    description: string;
    score: number;
    identificationNote?: string;
    musicSyncPoint?: string;
}

export interface ProcessingState {
    isAnalyzing: boolean;
    status: string;
    progress: number;
}

export interface ChatMessage {
    id: string;
    role: 'user' | 'assistant';
    content: string;
    timestamp: Date;
    type?: 'text' | 'analysis_result' | 'status';
    data?: any;
    media?: {
        images?: string[];
        audioName?: string;
    };
}

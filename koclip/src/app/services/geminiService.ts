'use client';

import { GoogleGenAI, Type } from "@google/genai";
import { HighlightSegment, Caption } from "../types";

// For local development, you can hardcode the API key here
// For production on Vercel, use NEXT_PUBLIC_GEMINI_API_KEY environment variable
const API_KEY = process.env.NEXT_PUBLIC_GEMINI_API_KEY || process.env.GEMINI_API_KEY || "YOUR_API_KEY_HERE";

const getAI = () => new GoogleGenAI({ apiKey: API_KEY });

function cleanBase64(data: string): string {
    if (data.includes(',')) {
        return data.split(',')[1];
    }
    return data;
}

// Helper to convert File to Base64
const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = error => reject(error);
    });
};

export type SportType = 'basketball' | 'soccer' | 'tennis' | 'general';

export async function analyzeHighlights(
    videoInput: File | string, // Can be File object, Base64 string, or YouTube URL
    referenceImagesBase64?: string[],
    customPrompt?: string,
    audioFileBase64?: string,
    onProgress?: (status: string) => void,
    videoDuration?: number,
    videoUrl?: string,
    sportType: SportType = 'basketball'
): Promise<{ highlights: HighlightSegment[]; captions: Caption[]; summary: string }> {

    const hasTarget = referenceImagesBase64 && referenceImagesBase64.length > 0;
    const ai = getAI();

    // ============================================================
    // STAGE 1: ANALYZE REFERENCE IMAGE → EXTRACT TARGET DESCRIPTION
    // ============================================================
    let targetDescription = "";
    if (hasTarget && referenceImagesBase64) {
        onProgress?.("Analyzing target appearance from reference image...");

        const imageParts = referenceImagesBase64.map(img => ({
            inlineData: { mimeType: "image/jpeg", data: cleanBase64(img) }
        }));

        try {
            const descResponse = await ai.models.generateContent({
                model: "gemini-3-pro-preview",
                contents: {
                    parts: [
                        ...imageParts,
                        {
                            text: `Describe this person's appearance in EXTREME DETAIL for identification purposes.
Include ALL of the following:
- Jersey/uniform: color, number, style
- Shoes: brand, color, style
- Hair: style, color, length
- Body build: height estimate, build type
- Accessories: headband, knee pads, wristbands, sleeves, etc.
- Skin tone
- Any other distinguishing features (tattoos, glasses, etc.)

Be as SPECIFIC as possible. This description will be used to find THIS EXACT PERSON in a basketball game video. The more unique details you provide, the better.` }
                    ]
                }
            });
            targetDescription = descResponse.text || "";
            console.log("[Stage 1] Target Description:", targetDescription);
            onProgress?.("Target identified. Now analyzing video...");
        } catch (e: any) {
            console.error("Image analysis failed:", e);
            onProgress?.("Warning: Could not analyze reference image. Proceeding with general analysis.");
        }
    } else {
        onProgress?.("Highlight analysis...");
    }

    // ============================================================
    // STAGE 2: ANALYZE VIDEO WITH TEXT DESCRIPTION
    // ============================================================

    // High FPS for sports precision (as requested)
    // Default 1 FPS is good for general, but 5 FPS is better for fast action
    // 10 FPS is even better for quick movements like crossovers and shots
    const VIDEO_FPS = 1;

    let videoPart: any;
    let isFileApiUsed = false;

    // 1. Handle YouTube URL (Direct Support via Gemini)
    if (typeof videoInput === 'string' && (
        videoInput.includes('youtube.com') ||
        videoInput.includes('youtu.be') ||
        videoInput.startsWith('https://www.youtube.com')
    )) {
        onProgress?.("Analyzing YouTube video directly...");
        videoPart = {
            fileData: {
                fileUri: videoInput,
                mimeType: "video/*"
            },
            videoMetadata: {
                fps: VIDEO_FPS
            }
        };
    }
    // 2. Handle File Object (Check size for File API vs Inline)
    else if (videoInput instanceof File) {
        const fileSizeMB = videoInput.size / (1024 * 1024);

        if (fileSizeMB > 19) { // Safety margin for 20MB limit
            onProgress?.(`Uploading large file (${fileSizeMB.toFixed(1)}MB) via File API...`);
            try {
                const uploadResult = await ai.files.upload({
                    file: videoInput,
                    config: {
                        displayName: videoInput.name,
                        mimeType: videoInput.type
                    }
                });

                onProgress?.("Waiting for video processing...");

                // Wait for file to be active
                let fileState = uploadResult.state;
                while (fileState === "PROCESSING") {
                    await new Promise(resolve => setTimeout(resolve, 2000));
                    if (!uploadResult.name) throw new Error("Upload failed: No name returned.");
                    const freshFile = await ai.files.get({ name: uploadResult.name });
                    fileState = freshFile.state;
                    onProgress?.(`Processing video... State: ${fileState}`);
                }

                if (fileState === "FAILED") {
                    throw new Error("Video processing failed on Gemini server.");
                }

                if (!uploadResult.uri) throw new Error("Upload failed: No URI returned.");

                videoPart = {
                    fileData: {
                        fileUri: uploadResult.uri,
                        mimeType: uploadResult.mimeType || "video/mp4"
                    },
                    videoMetadata: {
                        fps: VIDEO_FPS
                    }
                };
                isFileApiUsed = true;
            } catch (e: any) {
                console.error("File API Upload Failed", e);
                throw new Error(`File upload failed: ${e.message}`);
            }
        } else {
            // Small file -> Inline Base64
            onProgress?.("Processing video (Inline)...");
            const base64Data = await fileToBase64(videoInput);
            videoPart = {
                inlineData: {
                    mimeType: videoInput.type || "video/mp4",
                    data: cleanBase64(base64Data)
                },
                videoMetadata: {
                    fps: VIDEO_FPS
                }
            };
        }
    }
    // 3. Handle Legacy Base64 String
    else if (typeof videoInput === 'string') {
        videoPart = {
            inlineData: {
                mimeType: "video/mp4",
                data: cleanBase64(videoInput)
            },
            videoMetadata: {
                fps: VIDEO_FPS
            }
        };
    }

    const targetInstructions = targetDescription
        ? `=== TARGET PLAYER TO FIND ===
${targetDescription}
=== END TARGET DESCRIPTION ===

⚠️ CRITICAL DISTINCTION - ACTOR vs VISIBLE:
- "VISIBLE": The target player appears somewhere in the frame.
- "ACTOR": The target player is THE PERSON PERFORMING THE ACTION.

❌ WRONG: "Target is visible in the frame while ANOTHER player scores" → This is NOT the target's highlight!
✅ CORRECT: "Target player is THE ONE shooting/scoring/passing" → This IS the target's highlight.

You must ONLY include segments where the TARGET is the PRIMARY ACTOR (the person doing the action), NOT just visible in the background.

YOUR MISSION:
Find segments where the target player IS THE ONE PERFORMING offensive basketball actions (shooting, scoring, dribbling, passing, rebounding).

DUPLICATE PLAYER WARNING:
- Multiple players may have the SAME jersey number.
- Match ALL features: jersey + shoes + accessories + build.
- If jersey matches but shoes/accessories differ → WRONG PERSON → SKIP.

EXAMPLES OF CORRECT (INCLUDE):
✓ Target (jersey #0, black shoes) IS shooting the ball
✓ Target (jersey #0, black shoes) IS making a layup
✓ Target (jersey #0, black shoes) IS dribbling past a defender

EXAMPLES OF WRONG (DO NOT INCLUDE):
✗ Target is visible BUT another player is shooting ← WRONG ACTOR
✗ Someone with jersey #0 but WHITE shoes is scoring ← WRONG PERSON
✗ Cannot clearly see who is performing the action ← UNCERTAIN

RULES:
1. The target must be THE ACTOR, not just visible.
2. NEVER invent or hallucinate. Only describe what you ACTUALLY SEE.
3. When in doubt, leave it out.`
        : getSportPrompt(sportType);

    const userRequest = customPrompt
        ? `USER REQUEST: "${customPrompt}"`
        : "";

    // Sport-specific highlight prompts
    function getSportPrompt(sport: SportType): string {
        const prompts: Record<SportType, string> = {
            basketball: `You are a professional basketball highlight editor. Find ONLY the best, most exciting plays.

✅ INCLUDE (Real Highlights):
- SCORING: Made baskets (layups, dunks, jump shots, three-pointers) ONLY.
- BLOCKS: Shot blocks at the rim.
- STEALS: Taking the ball from an opponent.
- ATHLETIC PLAYS: Posterizing dunks, crossovers that break ankles, incredible finishes.
- CLUTCH MOMENTS: And-one plays, buzzer beaters.

❌ DO NOT INCLUDE (Not Highlights):
- MISSED SHOTS: Do not include ANY missed shots unless it's a spectacular block.
- SIMPLE PASSES: Routine passing around the perimeter is NOT a highlight.
- DRIBBLING WITHOUT SCORING: Fancy dribbling that results in a pass or miss is NOT a highlight.
- WALKING/JOGGING: Players moving up/down court without significant action.
- STANDING: Players waiting for free throws or inbounds.
- DEAD BALLS: Timeouts, substitutions, arguments.

CRITICAL:
- If a player dribbles beautifully but MISSES the shot, do NOT include it.
- If a player makes a nice pass but the teammate MISSES, do NOT include it.
- Only include COMPLETED plays that end in a score or a defensive stop.`,

            soccer: `You are a professional soccer/football highlight editor. Find ONLY the best, most exciting plays.

✅ INCLUDE (Real Highlights):
- GOALS: Any goal scored
- ASSISTS: Key passes leading directly to goals
- SAVES: Goalkeeper saves, especially spectacular ones
- SKILLS: Dribbles past defenders, nutmegs, skill moves
- SHOTS: Powerful shots, near misses that hit post/crossbar
- TACKLES: Clean tackles that win the ball
- HEADERS: Headed goals or clearances
- FREE KICKS/PENALTIES: Set piece attempts

❌ DO NOT INCLUDE (Not Highlights):
- Simple passes in midfield
- Walking or jogging
- Throw-ins, routine goal kicks
- Players standing around
- Regular possession without action`,

            tennis: `You are a professional tennis highlight editor. Find ONLY the best, most exciting points.

✅ INCLUDE (Real Highlights):
- ACES: Unreturnable serves
- WINNERS: Clean winning shots
- RALLIES: Long, exciting rallies with multiple exchanges
- DROP SHOTS: Successful drop shots
- VOLLEYS: Net play winners
- MATCH POINTS: Critical points in the match
- DIVING SHOTS: Athletic retrievals
- SMASHES: Overhead winners

❌ DO NOT INCLUDE (Not Highlights):
- Simple serve and return
- Faults and double faults
- Players walking between points
- Changeovers
- Routine baseline rallies`,

            general: `You are a professional sports highlight editor. Find ONLY the best, most exciting moments.

✅ INCLUDE (Real Highlights):
- SCORING: Any points/goals scored
- ATHLETIC PLAYS: Impressive physical feats
- CLUTCH MOMENTS: Game-changing plays
- SKILLS: Technical excellence
- DEFENSIVE PLAYS: Blocks, saves, tackles, interceptions
- CELEBRATIONS: Emotional reactions after big plays

❌ DO NOT INCLUDE (Not Highlights):
- Routine plays without excitement
- Walking, standing, waiting
- Dead ball situations
- Setup plays without action`
        };

        return prompts[sport] + `

QUALITY OVER QUANTITY:
- Only include plays that would make a highlight reel
- If you're unsure whether it's exciting enough, skip it
- Find ALL real highlights - no minimum or maximum count`;
    }

    const durationInfo = videoDuration ? `VIDEO DURATION: ${Math.round(videoDuration)} seconds. Analyze the ENTIRE video from start to end. All timestamps must be between 0 and ${Math.round(videoDuration)}.` : "";

    // Different prompts for target mode vs general highlights
    const scoringInstructions = hasTarget ? `
    CONFIDENCE SCORING:
    - 90-100: ALL features match (jersey + shoes + accessories + build)
    - 80-89: Most features match, one partially visible
    - 70-79: Jersey matches, but secondary features unclear
    - 0-69: Uncertain or features don't match → DO NOT INCLUDE
    
    Only include highlights with score >= 80.` : `
    EXCITEMENT SCORING (be strict!):
    - 90-100: AMAZING (dunk, clutch shot, incredible block, poster)
    - 80-89: GREAT (clean basket, nice assist, solid defense)
    - 70-79: GOOD but not exceptional
    - Below 70: NOT a highlight - DO NOT INCLUDE
    
    Only include plays scoring 80 or above. Quality over quantity.`;

    const prompt = `
    ${durationInfo}
    
    ${targetInstructions}
    
    ${userRequest}
    
    ${scoringInstructions}

    REQUIRED OUTPUT FOR EACH HIGHLIGHT:
    - startTime, endTime: timestamps in "MM:SS" format (e.g. "01:30", "02:15").
    - description: what happened in the play
    - score: ${hasTarget ? 'confidence score (0-100)' : 'excitement level (70-100)'}
    - identificationNote: ${hasTarget ? 'WHY you believe this is the target' : 'type of play (scoring/defense/playmaking/athletic)'}

    IMPORTANT: 
    - Use "MM:SS" format for ALL timestamps.
    - Only include highlights with score >= 85.
    - Timestamps MUST NOT exceed the video duration.
    - Do NOT invent timestamps. Only use times where you actually see the action.
    `;

    // Documentation recommends placing text prompts AFTER the video content
    // HYBRID APPROACH: Use BOTH text description AND raw images for maximum accuracy
    const parts: any[] = [
        videoPart
    ];

    // Add only the AI-generated text description (NO raw images to video analysis)
    if (hasTarget && targetDescription) {
        parts.push({ text: `=== TARGET PLAYER DESCRIPTION ===\n${targetDescription}\n=== END TARGET DESCRIPTION ===` });
    }

    parts.push({ text: prompt });

    try {
        const response = await ai.models.generateContent({
            model: "gemini-3-pro-preview",
            contents: { parts },
            config: {
                systemInstruction: `You are an elite sports video analyst specializing in individual player tracking.

YOUR CORE PRINCIPLES:
1. ACCURACY OVER QUANTITY: It's better to return fewer correct results than many incorrect ones.
2. STRICT MATCHING: Only include segments where you are 100% certain the target player is the main actor.
3. NO HALLUCINATION: Never invent, assume, or guess. Describe ONLY what you actually observe.
4. FEATURE VERIFICATION: Always verify jersey number AND shoe color AND accessories before confirming a match.
5. WHEN IN DOUBT, LEAVE IT OUT: If you're uncertain about identification, skip that segment entirely.

REMEMBER: The user needs precise, accurate results about ONE specific individual. False positives are worse than missing some highlights.`,
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        highlights: {
                            type: Type.ARRAY,
                            items: {
                                type: Type.OBJECT,
                                properties: {
                                    startTime: { type: Type.STRING }, // Changed to STRING for MM:SS
                                    endTime: { type: Type.STRING },   // Changed to STRING for MM:SS
                                    description: { type: Type.STRING },
                                    score: { type: Type.NUMBER },
                                    identificationNote: { type: Type.STRING }
                                },
                                required: ["startTime", "endTime", "description", "score", "identificationNote"]
                            }
                        },
                        captions: {
                            type: Type.ARRAY,
                            items: {
                                type: Type.OBJECT,
                                properties: {
                                    time: { type: Type.STRING }, // Also updated for consistency if Gemini returns MM:SS here too
                                    text: { type: Type.STRING }
                                },
                                required: ["text", "time"] // Added 'time' to required
                            }
                        },
                        summary: { type: Type.STRING }
                    },
                    required: ["highlights", "captions", "summary"]
                }
            }
        });

        onProgress?.("Processing analysis data...");

        // Helper to parse "MM:SS" or "SS" string to seconds number
        const parseTime = (timeStr: string | number): number => {
            if (typeof timeStr === 'number') return timeStr;
            if (!timeStr) return 0;

            // Clean string
            const cleanStr = timeStr.toString().trim();

            // Handle "MM:SS" format
            if (cleanStr.includes(':')) {
                const parts = cleanStr.split(':');
                if (parts.length === 2) {
                    const minutes = parseFloat(parts[0]);
                    const seconds = parseFloat(parts[1]);
                    return (minutes * 60) + seconds;
                }
                if (parts.length === 3) { // HH:MM:SS
                    const hours = parseFloat(parts[0]);
                    const minutes = parseFloat(parts[1]);
                    const seconds = parseFloat(parts[2]);
                    return (hours * 3600) + (minutes * 60) + seconds;
                }
            }

            // Fallback for simple seconds string
            return parseFloat(cleanStr);
        };

        const result = response.text ? JSON.parse(response.text) : { highlights: [], captions: [], summary: "" };

        // Post-processing: Convert MM:SS back to seconds for internal use
        if (result.highlights) {
            result.highlights = result.highlights.map((h: any) => ({
                ...h,
                startTime: parseTime(h.startTime),
                endTime: parseTime(h.endTime)
            }));

            const beforeCount = result.highlights.length;
            const scoreThreshold = hasTarget ? 85 : 80; // Both modes now require quality plays

            result.highlights = result.highlights.filter((h: any) => {
                const score = h.score || 0;
                const startTime = h.startTime || 0;
                const endTime = h.endTime || 0;

                // Must meet score threshold
                if (score < scoreThreshold) return false;

                // Timestamps must be valid (not zero-length)
                if (startTime === endTime) return false;

                // Timestamps must not exceed video duration
                if (videoDuration && (startTime > videoDuration || endTime > videoDuration)) {
                    console.log(`[Filter] Rejected: ${startTime}s-${endTime}s exceeds video duration ${videoDuration}s`);
                    return false;
                }

                return true;
            });

            console.log(`[Gemini] Filtering: ${beforeCount} -> ${result.highlights.length} clips (score>=${scoreThreshold}, valid timestamps)`);

            // Log highlights for debugging
            result.highlights.forEach((h: any, i: number) => {
                console.log(`[Highlight ${i + 1}] ${h.startTime}s-${h.endTime}s | Score: ${h.score} | ${h.identificationNote || h.description}`);
            });
        }

        if (result.captions) {
            result.captions = result.captions.map((c: any, i: number) => ({
                ...c,
                id: `cap-${Date.now()}-${i}`
            }));
        }

        return result;
    } catch (error: any) {
        console.error("Gemini Error:", error);
        throw new Error(`Analysis failed: ${error.message}`);
    }
}

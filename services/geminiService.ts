import { GoogleGenAI } from '@google/genai';

const MAX_RETRIES = 3;
const INITIAL_BACKOFF_MS = 1000;

let cachedClient: GoogleGenAI | null = null;
function getClient(): GoogleGenAI {
  if (!cachedClient) cachedClient = new GoogleGenAI({ apiKey: import.meta.env.VITE_GEMINI_API_KEY || '' });
  return cachedClient;
}

export const generateImage = async (
  prompt: string,
  aspectRatio: '16:9' | '9:16',
  contextText?: string,
  seed?: number
): Promise<{ base64: string; prompt: string }> => {
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const ai = getClient();

      let generationPrompt = prompt;
      if (contextText) {
        generationPrompt = `CONTEXT:\n"""\n${contextText}\n"""\n\nPROMPT:\n${prompt}`;
      }

      const response = await ai.models.generateContent({
        model: 'gemini-3-pro-image-preview',
        contents: { parts: [{ text: generationPrompt }] },
        config: {
          imageConfig: { aspectRatio, imageSize: "1K" },
          seed: seed
        },
      });

      const candidate = response.candidates?.[0];
      const imagePart = candidate?.content?.parts?.find(part => part.inlineData);

      if (imagePart?.inlineData) {
        return { base64: imagePart.inlineData.data, prompt: prompt };
      }

      if (!candidate) throw new Error('Model returned no response. Check your API key.');
      if (candidate.finishReason === 'SAFETY') throw new Error('Safety block occurred.');

      throw new Error(`Generation failed: ${candidate.finishReason || 'Unknown error'}`);

    } catch (error: any) {
      lastError = error;
      const msg = String(error.message).toLowerCase();

      // Catch and prefix fatal errors for App.tsx handling
      if (msg.includes('quota') || msg.includes('resource_exhausted')) {
        throw new Error('QUOTA_EXCEEDED: You exceeded your current quota. Please check your plan and billing details.');
      }
      if (msg.includes('permission') || msg.includes('not found')) {
        throw new Error('PERMISSION_DENIED: The API key is invalid or lacks permission. Please select a valid key from a paid GCP project.');
      }

      const isRetriable = msg.includes('503') || msg.includes('unavailable') || msg.includes('overloaded');

      if (isRetriable && attempt < MAX_RETRIES) {
        const delay = INITIAL_BACKOFF_MS * Math.pow(2, attempt - 1) + Math.random() * 1000;
        await new Promise(resolve => setTimeout(resolve, delay));
      } else {
        throw error;
      }
    }
  }
  throw lastError || new Error('Image generation failed.');
};

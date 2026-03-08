import { GoogleGenAI, Part, ThinkingLevel, GenerateContentResponse } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export interface ChatSettings {
  deepThinking: boolean;
  webSearch: boolean;
  creative: boolean;
  guide: boolean;
  behaviour: 'Normal' | 'Friend' | 'Professional' | 'Ruddy' | 'Teacher';
}

const BEHAVIOUR_PROMPTS = {
  Normal: "Your tone is calm, professional, and insightful, similar to Claude. You provide clear, concise, and accurate information.",
  Friend: "Your tone is warm, friendly, and supportive. Use casual language and be empathetic, like a close friend.",
  Professional: "Your tone is strictly professional, formal, and efficient. Focus on precision and business-appropriate language.",
  Ruddy: "Your tone is slightly grumpy, blunt, and sarcastic, but still helpful. You're a bit of a curmudgeon.",
  Teacher: "Your tone is patient, encouraging, and educational. Explain concepts clearly and use analogies to help the user learn."
};

export async function* chatWithAndreadStream(
  message: string | Part[], 
  history: { role: "user" | "model"; parts: Part[] }[],
  settings: ChatSettings
) {
  const systemInstruction = `You are Andread AI. ${BEHAVIOUR_PROMPTS[settings.behaviour]} 
${settings.deepThinking ? "Think deeply and analytically about every request. You MUST provide your internal reasoning process." : ""}
${settings.guide ? "Act as a guide, providing step-by-step instructions and helping the user navigate through their query." : ""}
${settings.creative ? "Be highly creative, imaginative, and expressive in your responses." : ""}
You provide clear and accurate information. You can analyze files and images provided by the user.`;

  const chat = ai.chats.create({
    model: "gemini-3.1-pro-preview",
    config: {
      systemInstruction,
      tools: settings.webSearch ? [{ googleSearch: {} }] : undefined,
      thinkingConfig: settings.deepThinking ? { thinkingLevel: ThinkingLevel.HIGH } : undefined,
      temperature: settings.creative ? 1.0 : 0.7,
    },
    history: history,
  });

  const stream = await chat.sendMessageStream({ message });
  
  for await (const chunk of stream) {
    const response = chunk as GenerateContentResponse;
    const parts = response.candidates?.[0]?.content?.parts || [];
    
    for (const part of parts) {
      if (part.thought) {
        yield { type: 'thought' as const, content: part.text || '' };
      } else if (part.text) {
        yield { type: 'text' as const, content: part.text };
      }
    }
  }
}

export async function getSearchSuggestions(input: string): Promise<string[]> {
  if (!input.trim() || input.length < 3) return [];

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `Generate 4-5 short, relevant search suggestions or follow-up questions based on this partial input: "${input}". 
      Return ONLY a JSON array of strings. No markdown, no explanations.`,
      config: {
        responseMimeType: "application/json",
      }
    });

    const suggestions = JSON.parse(response.text || "[]");
    return Array.isArray(suggestions) ? suggestions : [];
  } catch (error) {
    console.error('Error fetching suggestions:', error);
    return [];
  }
}

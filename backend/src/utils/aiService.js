const axios = require("axios");

const generateEnhancedContent = async (rawDescription, type) => {
  const apiKey = process.env.GEMINI_API_KEY;
  const models = [
    "gemini-1.5-flash",
    "gemini-2.0-flash",
    "gemini-1.5-pro",
    "gemini-helium",
    "gemini-flash-latest"
  ];

  const prompt = `
    You are an AI assistant for a Lost and Found application.
    The user provided this description of a ${type} item: "${rawDescription}"

    Your task:
    1. Rewrite the description to be clear, professional, and detailed.
    2. Generate a short, catchy title (max 6-8 words).
    3. Extract specific metadata: color, brand, distinctiveMark, and category (e.g., Electronics, Keys, Wallets, Pets).

    Strictly return your response as a JSON object with this exact structure:
    {
      "title": "...",
      "description": "...",
      "metadata": {
        "color": "...",
        "brand": "...",
        "distinctiveMark": "...",
        "category": "..."
      }
    }
    Do not include any markdown formatting like \`\`\`json. Just the raw JSON object.
  `;

  let lastError = null;

  for (const model of models) {
    try {
      const modelUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
      const response = await axios.post(modelUrl, {
        contents: [{ parts: [{ text: prompt }] }],
      });

      const candidate = response.data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!candidate) continue;

      const cleanJson = candidate.replace(/```json|```/g, "").trim();
      return JSON.parse(cleanJson);
    } catch (error) {
      console.error(`AI Service Error (${model}):`, error.response?.data || error.message);
      lastError = error;
    }
  }

  throw new Error("Failed to process AI request with all models");
};

module.exports = { generateEnhancedContent };

import "dotenv/config";
import { GoogleGenerativeAI } from "@google/generative-ai";

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_API_KEY);
const models = [
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
  "gemini-1.5-flash",
  "gemini-1.5-flash-latest",
  "gemini-flash-latest",
  "gemini-2.0-flash-001",
  "gemini-pro-latest",
];

for (const m of models) {
  try {
    const model = genAI.getGenerativeModel({
      model: m,
      generationConfig: { responseMimeType: "application/json" },
    });
    const r = await model.generateContent('Return JSON {"ok":true}');
    console.log("OK", m, r.response.text().slice(0, 100));
    process.exit(0);
  } catch (e) {
    console.log("FAIL", m, String(e.message).slice(0, 140));
  }
}
process.exit(1);

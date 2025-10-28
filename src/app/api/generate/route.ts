"use server";
import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { dbConnect } from "@/lib/db";
import { UserModel } from "@/models/user";
import { cookies } from "next/headers";
import { GoogleGenAI } from "@google/genai";

const genAI = new GoogleGenAI({
  apiKey: process.env.GOOGLE_API_KEY,
});

const getUser = async (publicId: string) => {
  await dbConnect();
  const user = await UserModel.findOne({ publicId });
  return user;
};

// const OpenRouter = async (fullMessages: any) => {
//   const response = await fetch(
//     "https://openrouter.ai/api/v1/chat/completions",
//     {
//       method: "POST",
//       headers: {
//         Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
//         "Content-Type": "application/json",
//       },
//       body: JSON.stringify({
//         model: "openai/gpt-oss-20b:free", // free/cheap model
//         messages: fullMessages,
//       }),
//     }
//   );

//   const data = await response.json();
//   const content = data.choices?.[0]?.message?.content || "";

//   return content;
// };

async function Gemini(fullMessages: any, modelName = "gemini-2.5-pro") {
  const contents = fullMessages.map((msg: any) => ({
    role: msg.role === "assistant" ? "model" : "user",
    parts: [{ text: msg.content }],
  }));

  const MAX_RETRIES = 3;
  const RETRY_DELAY = 2000;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const response = await genAI.models.generateContent({
        model: modelName,
        contents,
      });

      const text =
        response.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ||
        "No response generated.";

      return text;
    } catch (error: any) {
      console.error(`Gemini attempt ${attempt} failed:`, error.message);

      if (
        error.message.includes("overloaded") ||
        error.message.includes("429") ||
        error.message.includes("503")
      ) {
        if (attempt < MAX_RETRIES) {
          await new Promise((r) => setTimeout(r, RETRY_DELAY * attempt));
          continue;
        } else {
          console.log("Switching to fallback model...");
          return await Gemini(fullMessages, "gemini-2.0-flash"); // fallback model
        }
      }

      return "Error generating response from Gemini.";
    }
  }

  return "Gemini model is currently overloaded. Please try again later.";
}

export async function POST(req: Request) {
  const cookieStore = cookies();
  const publicId = (await cookieStore).get("public_id")?.value;

  if (!publicId) {
    return NextResponse.json(
      { error: "No public_id found in cookies" },
      { status: 401 }
    );
  }

  const user = await getUser(publicId);

  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const filePath = path.join(process.cwd(), "data", "creators_posts.txt");
  const creatorContext = fs.readFileSync(filePath, "utf-8");

  const SYSTEM_PROMPT = `
CORE OBJECTIVE:
Write a professional, human-like LinkedIn post inspired by top creators.
Avoid markdown, asterisks, or unless natural in tone.
Ensure the final text includes proper paragraph spacing and clear structure.

WRITER CONTEXT:
Fullname: ${user.fullname}
LinkedIn URL: ${user.linkedinUrl}
Current Position: ${user.profileData.currentPosition.title}
Headline: ${user.profileData.headline}
About: ${user.profileData.about}

REFERENCE CREATOR STYLES:
${creatorContext}

POST RULES:
- Give the linkedin post only no other extra thing
- Use plain text only. No markdown (**bold**, *, #, etc.).
- Use line breaks between sections or ideas.
- Use 2-3 relevant hashtags.
- Tone should feel thoughtful, authentic, and conversational.
- End with a clear, engaging question or call to action.
`;

  const { messages, model = "gemini-2.5-pro" } = await req.json();

  const fullMessages = [
    { role: "system", content: SYSTEM_PROMPT },
    ...messages,
  ];

  console.log("fullMessages", fullMessages);

  const content = await Gemini(fullMessages, model);
  const cleanContent = content
    .replace(/\*\*(.*?)\*\*/g, "$1") // remove bold
    .replace(/\*(.*?)\*/g, "$1") // remove italics
    .replace(/^#\s+/gm, "") // remove markdown-style headings only (e.g. "# Title")
    .replace(/\n{3,}/g, "\n\n") // normalize spacing
    .trim();

  return NextResponse.json({
    message: { role: "assistant", content: cleanContent },
  });
}

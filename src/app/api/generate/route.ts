"use server";

import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import fs from "fs";
import path from "path";
import { dbConnect } from "@/lib/db";
import { UserModel } from "@/models/user";
import { ConversationModel } from "@/models/conversation";
import { GoogleGenAI } from "@google/genai";

const genAI = new GoogleGenAI({
  apiKey: process.env.GOOGLE_API_KEY,
});

const getUser = async (publicId: string) => {
  await dbConnect();
  return await UserModel.findOne({ publicId });
};

async function Gemini(fullMessages: any, modelName = "gemini-2.5-flash") {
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
  try {
    const cookieStore = cookies();
    const publicId = (await cookieStore).get("public_id")?.value;
    const skipUser = (await cookieStore).get("skip_user")?.value;

    const { messages, model = "gemini-2.5-flash", chatId } = await req.json();
    await dbConnect();

    const filePath = path.join(process.cwd(), "data", "creators_posts.txt");
    const creatorContext = fs.readFileSync(filePath, "utf-8");

    let SYSTEM_PROMPT = "";

    if (publicId) {
      const user = await getUser(publicId);
      if (!user)
        return NextResponse.json({ error: "User not found" }, { status: 404 });

      SYSTEM_PROMPT = `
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
    } else if (skipUser) {
      SYSTEM_PROMPT = `CORE OBJECTIVE:
Write a professional, human-like LinkedIn post inspired by top creators.
Avoid markdown, asterisks, or unless natural in tone.
Ensure the final text includes proper paragraph spacing and clear structure.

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
    }

    const fullMessages = [
      { role: "system", content: SYSTEM_PROMPT },
      ...messages,
    ];

    console.log(fullMessages);

    const content = await Gemini(fullMessages, model);
    const cleanContent = content
      .replace(/\*\*/g, "")
      .replace(/^#\s+/gm, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

    if (!cleanContent || cleanContent === "No response generated.") {
      return NextResponse.json({
        message: { role: "assistant", content: "No valid response generated." },
      });
    }

    if (!publicId) {
      return NextResponse.json({
        message: { role: "assistant", content: cleanContent },
      });
    }

    let conversation = chatId ? await ConversationModel.findById(chatId) : null;

    if (!conversation) {
      conversation = await ConversationModel.create({
        userPublicId: publicId,
        title: "New Chat",
        messages: [],
      });
    }

    conversation.messages.push(...messages.slice(-1), {
      role: "assistant",
      content: cleanContent,
    });

    if (
      conversation.title === "New Chat" &&
      conversation.messages.length >= 2
    ) {
      const firstUserMessage = conversation.messages[0].content.slice(0, 80);
      const titlePrompt = [
        {
          role: "system",
          content:
            "Create a short 3-6 word title for this conversation. Title of the conversation should be in plain text No markdown (**bold**, *, #, etc.)",
        },
        { role: "user", content: firstUserMessage },
      ];
      const titleResp = await Gemini(titlePrompt, "gemini-2.5-flash-lite");
      conversation.title = titleResp.replace(/["\n]/g, "").trim() || "New Chat";
    }

    await conversation.save();

    return NextResponse.json({
      message: { role: "assistant", content: cleanContent },
      chatId: conversation._id.toString(),
      title: conversation.title,
    });
  } catch (err) {
    console.error("Error in /api/generate:", err);
    return NextResponse.json(
      { error: "Failed to generate content" },
      { status: 500 }
    );
  }
}

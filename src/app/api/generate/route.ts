import { GoogleGenAI, Tool } from "@google/genai"; // Removed unused 'Part'
import { NextRequest } from "next/server";
import * as cheerio from "cheerio";

import { ApifyClient } from "apify-client";

const genAI = new GoogleGenAI({
  apiKey: process.env.GOOGLE_API_KEY,
});

const client = new ApifyClient({
  token: process.env.API_TOKEN,
});

type StreamData = {
  thought?: string;
  angles?: string[];
  posts?: Post[];
  error?: string;
};

function sendStreamedData(
  controller: ReadableStreamDefaultController<Uint8Array>,
  data: StreamData
) {
  const encoder = new TextEncoder();
  controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
}

async function scrapeContent(url: string): Promise<string> {
  try {
    const response = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0" },
    });
    if (!response.ok) {
      throw new Error(`Failed to fetch URL: ${response.statusText}`);
    }
    const html = await response.text();
    const $ = cheerio.load(html);

    const mainContent =
      $('meta[property="og:description"]').attr("content") ||
      $("article").text() ||
      $("main").text() ||
      $("body").text();
    return mainContent.replace(/\s\s+/g, " ").trim();
  } catch (error) {
    console.error("Scraping error:", error);
    return "";
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type GeminiParams = {
  model: string;
  contents: { role: string; parts: { text: string }[] }[];
  config?: { responseMimeType: string };
  tools?: Tool[];
};

type GeminiError = {
  error?: {
    code?: number;
    details?: {
      retryDelay?: string;
    }[];
  };
};

const generationConfig = {
  temperature: 1.5,
};

async function callGeminiWithRetry(params: GeminiParams, maxRetries = 3) {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await genAI.models.generateContent(params);
    } catch (error: unknown) {
      const geminiError = error as GeminiError;

      if (geminiError.error?.code === 429 && attempt < maxRetries - 1) {
        const retryDelay =
          parseInt(
            geminiError.error.details?.[2]?.retryDelay?.replace("s", "") || "0"
          ) * 1000 || 2000 * (attempt + 1);

        console.log(
          `Rate limited. Retrying in ${retryDelay / 1000} seconds...`
        );
        await sleep(retryDelay);
      } else {
        throw error;
      }
    }
  }
  throw new Error("Failed after maximum retry attempts");
}

const scrapePost = async ({ topic }: { topic: string }) => {
  try {
    const input = {
      keyword: topic,
      sort_type: "relevance",
      date_filter: "past-month",
      limit: 20,
    };

    console.log("Running Apify actor...");

    const run = await client.actor("5QnEH5N71IK2mFLrP").call(input);

    console.log("Results from dataset");
    const { items } = await client.dataset(run.defaultDatasetId).listItems();

    const data = items.filter((item: any) => {
      return item.stats.total_reactions >= 10;
    });

    return data;
  } catch (error) {
    console.log("Error in input creation:", error);
    return [];
  }
};

export async function POST(req: NextRequest) {
  const { topic, tone, audience, cta, styleUrl } = await req.json();

  if (!topic) {
    return new Response(JSON.stringify({ error: "Topic is required" }), {
      status: 400,
    });
  }

  console.log("Received request:", { topic, tone, audience, cta, styleUrl });

  const stream = new ReadableStream({
    async start(controller) {
      try {
        let styleGuide = "None";

        if (styleUrl) {
          sendStreamedData(controller, { thought: "1. Scrape Style URL...\n" });

          const scrapedText = await scrapeContent(styleUrl);

          if (scrapedText) {
            sendStreamedData(controller, {
              thought: "2. Analyze Writing Style...\n",
            });
            const styleAnalysisPrompt = `Analyze the following post's writing style. Identify its tone, sentence structure, emoji usage, and formatting. Output a concise summary of this style guide that can be used to generate new content.

  Scraped Post:
  ---
  ${scrapedText}
  ---
  Style Guide Summary:`;

            const styleResult = await callGeminiWithRetry({
              model: "gemini-2.0-flash",
              contents: [
                { role: "user", parts: [{ text: styleAnalysisPrompt }] },
              ],
            });

            styleGuide = styleResult.text || "None";
            sendStreamedData(controller, {
              thought: `   - Style guide created: ${styleGuide}\n`,
            });
          } else {
            sendStreamedData(controller, {
              thought: "   - Could not scrape content, using default style.\n",
            });
          }
        }

        sendStreamedData(controller, {
          thought: "3. Brainstorming Angles...\n",
        });
        const plannerPrompt = `
  As a world-class content strategist, your task is to analyze the topic "${topic}" for a target audience of ${audience}.
  Your goal is to brainstorm and then finalize 2 unique, compelling angles for LinkedIn posts.
  Think step-by-step through the process:
  1. Identify the core concepts of the topic.
  2. Consider the audience's pain points, interests, and knowledge level.
  3. Brainstorm a list of potential angles (e.g., a contrarian take, a case study, a future prediction, a practical guide).
  4. Select the top 2 angles that are most likely to generate engagement.
  After your thought process, provide ONLY the final 2 angles as a clean JSON array of strings: ["Angle 1", "Angle 2"].
  `;
        // Prompt Generation
        const plannerResult = await callGeminiWithRetry({
          model: "gemini-2.0-flash",
          contents: [{ role: "user", parts: [{ text: plannerPrompt }] }],
          config: { responseMimeType: "application/json" },
        });

        const anglesText = plannerResult.text || "[]";

        const angles = JSON.parse(anglesText);
        sendStreamedData(controller, { angles });
        sendStreamedData(controller, {
          thought: `   - Angles: ${angles.join(", ")}\n`,
        });

        console.log("Angles generated:", angles);

        sendStreamedData(controller, {
          thought: "4. Drafting Posts for each angle...\n",
        });
        const generatedPosts = [];

        const data = await scrapePost(topic);

        if (data.length === 0) {
          console.log("No relevant posts found for inspiration.");
        }

        console.log(`Scraped ${data.length} relevant posts for inspiration.`);

        for (const angle of angles) {
          sendStreamedData(controller, {
            thought: `   - Processing angle: "${angle}"\n`,
          });

          const post = await processAngle(
            data,
            angle,
            topic,
            audience,
            tone,
            styleGuide,
            cta,
            controller
          );
          generatedPosts.push(post);

          // Add a delay between angles to avoid rate limiting
          await sleep(2000);
        }

        sendStreamedData(controller, { posts: generatedPosts });
        sendStreamedData(controller, {
          thought: "5. All posts generated successfully!\n",
        });
      } catch (error: unknown) {
        console.error("API Error:", error);
        let errorMessage =
          (error instanceof Error ? error.message : String(error)) ||
          "An unexpected error occurred.";
        // Check for the specific 503 overload error from Gemini
        if (
          typeof errorMessage === "string" &&
          errorMessage.includes('"code":503') &&
          errorMessage.includes("overloaded")
        ) {
          errorMessage = "GEMINI_OVERLOADED";
        }
        sendStreamedData(controller, { error: errorMessage });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}

type Post = {
  data?: any[];
  angle?: string;
  content: string;
  hooks?: {
    questionHook?: string;
    statementHook?: string;
  };
  hashtags?: string[];
  citations?: string;
  finalCta?: string;
  metadata?: {
    generationTime?: number;
    tokens?: number;
  };
};

async function processAngle(
  data: any[],
  angle: string,
  topic: string,
  audience: string,
  tone: string,
  styleGuide: string,
  cta: string,
  controller: ReadableStreamDefaultController<Uint8Array>
): Promise<Post> {
  const startTime = Date.now();

  let postDrafterPrompt = `
  Hey, Act as an expert LinkedIn post writer.  
Your task is to create the *main body* of an engaging LinkedIn post, but you must write like a real human being — not like an AI.  

Here’s how you should approach it:  
- Focus on creativity and storytelling.  
- Make small, natural grammatical mistakes or casual sentence breaks (just like humans do).  
- Write from the heart, expressing personal feelings, reflections, or lessons.  
- Do not follow a rigid structure or "perfect formatting" — let it flow like human thoughts.  
- Make it sound raw, personal, and authentic — as if someone is genuinely sharing their experience.  
- Avoid robotic phrases and AI-styled writing.  
- Do **not** use emojis.  
- The goal is to catch the reader’s eye and spark engagement.  

Inputs:  
- Original topic: "${topic}"  
- Specific angle: "${angle}"  
- Target audience: "${audience}"  
- Desired tone: "${tone}"  
- Writing Style Guide: ${styleGuide}  
- Examples of similar high-engagement posts:   
`;

  if (data.length != 0) {
    data = data.slice(0, 3); // Limit to top 3 posts to avoid prompt bloat
    data.forEach((item: any, index: number) => {
      console.log(`Post ${index + 1} to prompt: ${item.text} \n`);
      postDrafterPrompt += `Post ${index + 1}: ${item.text} \n`;
    });
  }

  postDrafterPrompt += `
Now, write the LinkedIn post. It should feel like it was typed out by a human who is passionate about what they’re saying, with imperfections and all.  `;

  console.log("Post drafter prompt:", postDrafterPrompt);

  const drafterResult = await callGeminiWithRetry({
    model: "gemini-2.0-flash",
    contents: [{ role: "user", parts: [{ text: postDrafterPrompt }] }],
  });

  let postContent = drafterResult.text || "";
  const usageMetadata = drafterResult.usageMetadata;

  sendStreamedData(controller, {
    thought: `   - Post drafted for angle: "${angle}"\n`,
  });

  sendStreamedData(controller, {
    thought: "   - Applying quality guardrail...\n",
  });

  const guardrailPrompt = `Review the following LinkedIn post content for any inappropriate language, profanity, sensitive topics, or content that might violate professional standards. If you find any issues, suggest a sanitized version. If the content is appropriate, respond with "APPROVED".
Post Content:
---
${postContent}
---
Response:`;
  const guardrailResult = await callGeminiWithRetry({
    model: "gemini-2.0-flash",
    contents: [{ role: "user", parts: [{ text: guardrailPrompt }] }],
  });
  const guardrailResponse = (guardrailResult.text || "").trim();
  if (guardrailResponse !== "APPROVED") {
    sendStreamedData(controller, {
      thought: `   - Content flagged and sanitized: ${guardrailResponse}\n`,
    });
    postContent = guardrailResponse;
  } else {
    sendStreamedData(controller, {
      thought: "   - Content approved by guardrail.\n",
    });
  }

  sendStreamedData(controller, {
    thought: "   - Generating A/B test hooks...\n",
  });
  const firstSentence = (postContent || "").split("\n")[0];

  const questionHookResult = await callGeminiWithRetry({
    model: "gemini-2.0-flash",
    contents: [
      {
        role: "user",
        parts: [
          {
            text: `Rewrite this opening line as an intriguing question: "${firstSentence}"`,
          },
        ],
      },
    ],
  });

  await sleep(1000); // Add delay between calls

  const statementHookResult = await callGeminiWithRetry({
    model: "gemini-2.0-flash",
    contents: [
      {
        role: "user",
        parts: [
          {
            text: `Rewrite this opening line as a bold or surprising statement: "${firstSentence}"`,
          },
        ],
      },
    ],
  });

  sendStreamedData(controller, {
    thought: "   - Searching for relevant hashtags and citations...\n",
  });
  const hashtagTool: Tool = { googleSearch: {} };

  let hashtagPrompt = `Based on the following post content, what are the top 5-7 most relevant and trending LinkedIn hashtags? Also, provide 2-3 relevant citation links from recent, authoritative sources related to this topic.

Post:
---
${postContent}
---
Examples of similar high-engagement posts hashtags:
---
`;

  if (data.length != 0) {
    data = data.slice(0, 3); // Limit to top 3 posts to avoid prompt bloat
    data.forEach((item: any, index: number) => {
      hashtagPrompt += `Post ${index + 1} : ${item.hashtags} \n`;
    });
  }

  hashtagPrompt += `
  ---
  Return your response in this exact format:
  HASHTAGS: #hashtag1 #hashtag2 #hashtag3
  CITATIONS:
  - [Source Title](URL) - Brief description
  - [Source Title](URL) - Brief description
`;

  console.log("Hashtag prompt:", hashtagPrompt);

  const hashtagResult = await callGeminiWithRetry({
    model: "gemini-2.0-flash",
    contents: [{ role: "user", parts: [{ text: hashtagPrompt }] }],
    tools: [hashtagTool],
  });

  const hashtagResponse = hashtagResult.text || "";
  const hashtags = hashtagResponse.match(/#\w+/g) || [];
  const citations =
    hashtagResponse.match(/CITATIONS:\s*([\s\S]*)/)?.[1]?.trim() || "";

  const finalCta = cta || "What are your thoughts? Drop a comment below!";
  const endTime = Date.now();

  return {
    angle,
    content: postContent,
    hooks: {
      questionHook: questionHookResult.text,
      statementHook: statementHookResult.text,
    },
    hashtags,
    citations, // New field for citations
    finalCta,
    metadata: {
      generationTime: endTime - startTime,
      tokens:
        usageMetadata?.totalTokenCount || Math.round(postContent.length / 4),
    },
  };
}

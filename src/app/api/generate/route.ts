import { GoogleGenAI, Tool } from "@google/genai"; // Removed unused 'Part'
import { NextRequest } from "next/server";
import * as cheerio from "cheerio";

import { ApifyClient } from "apify-client";
import OpenAI from "openai";

const genAI = new GoogleGenAI({
  apiKey: process.env.GOOGLE_API_KEY,
});

const client = new ApifyClient({
  token: process.env.API_TOKEN,
});

const openai = new OpenAI({
  baseURL: "https://openrouter.ai/api/v1",
  apiKey: process.env.OPENROUTER_API_KEY, // Your OpenRouter API key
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
  model?: string;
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

async function callGeminiWithRetry(params: GeminiParams, maxRetries = 3) {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await genAI.models.generateContent({
        model: params.model ?? process.env.GEMINI_MODEL ?? "gemini-2.0-flash",
        ...params,
      });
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

    const run = await client
      .actor(process.env.APIFY_SEARCH_AI ?? "")
      .call(input);

    console.log("Results from dataset");
    const { items } = await client.dataset(run.defaultDatasetId).listItems();

    const topPosts = items
      .filter((item: any) => item.stats?.total_reactions > 0) // Only posts with reactions
      .sort(
        (a: any, b: any) => b.stats.total_reactions - a.stats.total_reactions
      )
      .slice(0, 3); // Get only top 3

    return topPosts;
  } catch (error) {
    console.log("Error in input creation:", error);
    return [];
  }
};

function generateAnglesPrompt(
  data: any[],
  topic: string,
  background: string,
  audience: string
) {
  // Audience-specific angle strategies
  const audienceStrategies = {
    "Founders in SaaS":
      "Focus on strategic decision-making, scaling challenges, competitive advantages through AI adoption, ROI considerations, and leadership perspectives on technology investments.",
    "Product Managers":
      "Emphasize product development insights, user experience improvements, feature prioritization with AI assistance, MVP validation, and product-market fit acceleration.",
    "Software Engineers":
      "Target technical implementation, development workflow optimization, coding productivity, AI pair programming experiences, and practical development challenges.",
    Designers:
      "Address design process improvements, user research insights, prototyping acceleration, accessibility considerations, and creative workflow enhancements.",
    Marketers:
      "Cover campaign optimization, audience segmentation, personalization at scale, content strategy, and marketing automation insights.",
    General:
      "Focus on practical AI adoption for SMBs, cost-effective solutions, implementation challenges, and real business impact stories.",
  };

  const allowedAudiences = [
    "Founders in SaaS",
    "Product Managers",
    "Software Engineers",
    "Designers",
    "Marketers",
    "General",
  ] as const;
  type AudienceType = (typeof allowedAudiences)[number];

  const selectedStrategy =
    audienceStrategies[
      allowedAudiences.includes(audience as AudienceType)
        ? (audience as AudienceType)
        : "General"
    ];

  let plannerPrompt = `You are an expert content strategist specializing in LinkedIn posts for SDRs and client-facing professionals who build personal brands as AI adoption experts.

CONTEXT:
- Topic: "${topic}"
- Your Role/Background: ${background}
- Target Audience: ${audience}
- Mission: Help SMBs adopt AI through practical, authentic insights

AUDIENCE FOCUS (${audience}):
${selectedStrategy}

ANGLE REQUIREMENTS:
Each angle must:
✓ Have a clear post goal: brand awareness, thought leadership, community engagement, OR lead generation
✓ Focus on ONE key message that educates on AI adoption in SMBs
✓ Take a client-centered, practical perspective with real-world applicability
✓ Allow for natural integration of personal experience from ${background} role
✓ Create opportunities for authentic storytelling and genuine insights
✓ Avoid generic AI buzzwords - be specific and concrete
✓ Enable second-person writing style ("you" and "your")
✓ Support conversational, warm, professional tone

STRATEGIC APPROACH:
1. ANALYZE THE TOPIC: Break down "${topic}" into core concepts relevant to ${audience}
2. IDENTIFY PAIN POINTS: What specific challenges does ${audience} face that this topic addresses?
3. CONSIDER ENGAGEMENT DRIVERS: What angles would make ${audience} stop scrolling and engage?
4. EVALUATE AUTHENTICITY: Can each angle support genuine personal insights from ${background} perspective?
5. ASSESS DIFFERENTIATION: How can each angle stand out from typical AI content?

ANGLE VARIETY MATRIX (Choose 2 different types):
- Personal Experience: "What I learned when..." / "My biggest mistake with..."
- Contrarian Take: Challenge common assumptions about the topic
- Case Study: Real client/company example (can be anonymized)
- Future Insight: Practical prediction with actionable advice
- Behind-the-Scenes: Process or methodology breakdown
- Myth-Busting: Correct misconceptions about AI adoption
- Problem-Solution: Specific pain point with practical solution
- Comparison: AI vs traditional approaches with real examples

STYLE REFERENCE ANALYSIS:
Learn from these reference posts - note their storytelling patterns, personal voice, and angle approaches:`;

  data.forEach((item: any, index: number) => {
    plannerPrompt += `\n\nPost ${index + 1}:\n${item.text}`;
  });

  plannerPrompt += `\n\nTHINKING PROCESS:
1. Topic Core Concepts: [Identify 3-4 key aspects of "${topic}"]
2. Audience Pain Points: [List specific challenges ${audience} faces]
3. Engagement Potential: [What would make ${audience} comment/share?]
4. Personal Connection: [How can ${background} experience add authenticity?]
5. Differentiation Factor: [What unique perspective can you offer?]

ANGLE CRITERIA CHECKLIST (Both angles must meet):
□ Specific enough for 150-200 word deep-dive
□ Broad enough for cross-role engagement
□ Allows authentic personal storytelling from ${background} role
□ Addresses real ${audience} challenges
□ Supports educational content about AI adoption in SMBs
□ Creates natural conversation starters
□ Avoids generic "AI will change everything" messaging
□ Enables practical, actionable insights

OUTPUT FORMAT:
After your analysis, provide EXACTLY this format with no additional text:

["First angle description focusing on specific approach", "Second angle description with different strategic focus"]

IMPORTANT NOTES:
- Each angle should be 10-15 words describing the specific perspective/approach
- Make angles distinct from each other (different types from the matrix above)
- Ensure both angles can naturally incorporate ${background} professional experience
- Focus on angles that would generate genuine discussion and engagement
- Consider how each angle could subtly position expertise without hard selling

Generate the 2 strategic angles now.`;

  return plannerPrompt;
}

const scrapeProfilePosts = async ({ linkedinUrl }: { linkedinUrl: string }) => {
  try {
    const input = {
      username: linkedinUrl,
      limit: 5,
    };

    console.log("Running Apify actor for profile posts...");

    const run = await client
      .actor(process.env.APIFY_PROFILE_AI ?? "")
      .call(input);

    console.log("Results from dataset");
    const { items } = await client.dataset(run.defaultDatasetId).listItems();
    return items;
  } catch (error) {
    console.log("Error in profile scraping:", error);
    return [];
  }
};

async function callClaudeWithRetry({
  model,
  content,
}: {
  model?: string;
  content: string;
}) {
  try {
    const completion = await openai.chat.completions.create({
      model: model ?? "anthropic/claude-sonnet-4",
      messages: [{ role: "user", content: content }],
      temperature: 0.5,
    });

    console.log("Claude Generation:", completion.choices[0].message.content);
    return completion;
  } catch (error) {
    console.error("Error:", error);
    throw error;
  }
}

export async function POST(req: NextRequest) {
  const { topic, tone, audience, cta, styleUrl, background, linkedinUrl } =
    await req.json();

  if (!topic) {
    return new Response(JSON.stringify({ error: "Topic is required" }), {
      status: 400,
    });
  }

  console.log("Received request:", {
    topic,
    tone,
    audience,
    cta,
    styleUrl,
    background,
    linkedinUrl,
  });

  if (linkedinUrl) {
    console.log("LinkedIn URL provided:", linkedinUrl);
  }
  if (!linkedinUrl) {
    console.log("No LinkedIn URL provided, using topic for scraping:", topic);
  }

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

        const data = linkedinUrl
          ? await scrapeProfilePosts({ linkedinUrl })
          : await scrapePost({ topic });

        if (data.length === 0) {
          console.log("No relevant posts found for inspiration.");
        }

        console.log(`Scraped ${data.length} relevant posts for inspiration.`);

        const plannerPrompt = generateAnglesPrompt(
          data,
          topic,
          background || "General",
          audience || "General"
        );

        console.log("Planner prompt:", plannerPrompt);

        const plannerResult = await callGeminiWithRetry({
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
            controller,
            background,
            linkedinUrl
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

function feedPrompt(
  data: any[],
  topic: string,
  background: string,
  angle: string,
  audience: string,
  tone: string,
  styleGuide: string,
  cta: string,
  linkedinUrl: string
) {
  // Audience-specific guidance
  type AudienceKey =
    | "Founders in SaaS"
    | "Product Managers"
    | "Software Engineers"
    | "Designers"
    | "Marketers"
    | "General";

  const audienceGuidance: Record<
    AudienceKey,
    {
      approach: string;
      structure: string;
      hookStyle: string;
      ctaStyle: string;
    }
  > = {
    "Founders in SaaS": {
      approach:
        "Visionary/problem-solving tone. Focus on scaling challenges, AI adoption for competitive advantage, leadership decisions, and strategic insights.",
      structure: "Personal anecdote → strategic insight → actionable takeaway",
      hookStyle:
        "Bold statements about automation freeing founders for higher-level strategy",
      ctaStyle:
        "Invite discussion about scaling challenges or strategic decisions",
    },
    "Product Managers": {
      approach:
        "Analytical yet creative tone. Focus on MVPs, product-market fit, feature prioritization, and AI-assisted decision making.",
      structure:
        "Problem identification → PM perspective/solution → broader insight",
      hookStyle:
        "Questions or scenarios about product decisions and AI-assisted workflows",
      ctaStyle: "Ask about prioritization methods or product challenges",
    },
    "Software Engineers": {
      approach:
        "Technical but accessible tone. Focus on productivity, development workflows, AI pair programming, and practical implementation.",
      structure: "Technical challenge → personal perspective → practical value",
      hookStyle: "Real scenarios about AI improving development workflows",
      ctaStyle: "Ask about workflow bottlenecks or development practices",
    },
    Designers: {
      approach:
        "Creative and UX-focused tone. Focus on design patterns, user experience, and AI-assisted design workflows.",
      structure:
        "Design insight → emotional/user connection → creative process",
      hookStyle:
        "Stories about AI speeding up prototyping while keeping creativity central",
      ctaStyle: "Ask about design validation methods or creative processes",
    },
    Marketers: {
      approach:
        "Storytelling and strategic tone. Focus on campaign insights, audience psychology, personalization, and AI-driven marketing.",
      structure:
        "Market insight → personal marketing experience → strategic value",
      hookStyle: "Campaign stories or audience behavior observations",
      ctaStyle: "Discuss scaling personalization or marketing strategies",
    },
    General: {
      approach:
        "Professional yet conversational. Focus on AI adoption in SMBs with practical, client-centered perspective.",
      structure:
        "Hook → personal insight/story → practical takeaway → soft CTA",
      hookStyle: "Relatable business scenarios or surprising insights",
      ctaStyle: "Encourage discussion or sharing experiences",
    },
  };

  const selectedAudience =
    audienceGuidance[audience as AudienceKey] || audienceGuidance["General"];

  let postDrafterPrompt = `You are an expert LinkedIn post writer creating authentic, human-like content for SDRs and client-facing professionals building their personal brand as AI adoption experts.

CORE OBJECTIVE: Create a LinkedIn post that feels genuinely written by a human professional sharing real insights, not AI-generated content.

AUDIENCE-SPECIFIC APPROACH (${audience}):
- ${selectedAudience.approach}
- Structure: ${selectedAudience.structure}
- Hook Style: ${selectedAudience.hookStyle}
- CTA Style: ${selectedAudience.ctaStyle}

WRITING STYLE REQUIREMENTS:
✓ Write in second person ("you" and "your") to create direct connection
✓ Use conversational, warm, and professional tone - like an approachable expert
✓ Include natural imperfections: casual sentence breaks, minor grammatical variations
✓ Create realistic scenarios that align with the writer's ${background} role when personal anecdotes aren't provided
✓ Avoid AI buzzwords ("revolutionize," "game-changer," "unlock potential," "leverage synergies")
✓ Be specific and concrete when mentioning AI (e.g., "automated email sequences" not "AI-powered solutions")
✓ Use strategic emojis sparingly - only where they add genuine value

CONTENT STRUCTURE:
1. HOOK (First 2-3 lines): Create a compelling opening using ${
    selectedAudience.hookStyle
  }
2. STORY/INSIGHT: Share a relatable scenario or insight that connects to "${topic}" from "${angle}" perspective
3. PRACTICAL VALUE: Explain the "so what" - why this matters to your audience
4. SOFT CTA: ${
    cta
      ? `Use: "${cta}"`
      : `Create relevant CTA following: ${selectedAudience.ctaStyle}`
  }

CONSULTADD INTEGRATION (Only if contextually appropriate):
- If naturally fits the story, mention with phrases like "At Consultadd, I've seen..." or "In my work at Consultadd..."
- Subtly highlight: custom solutions, rapid deployment, accessible pricing, user-friendly approach
- Never hard-sell - keep it authentic and value-focused

STYLE REFERENCE ANALYSIS:
${
  linkedinUrl
    ? "Learn from these posts from the user's LinkedIn profile - pay attention to: sentence rhythm and flow, storytelling patterns, personal voice and vocabulary choices, how they structure insights and takeaways, their natural speaking patterns and phrases."
    : "Draw inspiration from these high-engagement posts"
} - pay attention to:
- Sentence rhythm and flow
- Storytelling patterns
- Personal voice and vocabulary choices
- How they structure insights and takeaways
- Their natural speaking patterns and phrases

REFERENCE POSTS FOR STYLE:`;

  data.forEach((item: any, index: number) => {
    postDrafterPrompt += `\n\nPost ${index + 1}:\n${item.text}`;
  });

  postDrafterPrompt += `\n\nINPUT DETAILS:
- Topic: "${topic}"
- Writer Background: ${background}
- Specific Angle: "${angle}"
- Target Audience: ${audience}
- Desired Tone: ${tone}
- Style Constraints: ${styleGuide}

FINAL REQUIREMENTS:
- Length: 100-150 words maximum
- Plain text only (no markdown, asterisks, or formatting symbols)
- Single post body only - no meta commentary, headers, or hashtags
- Make it feel like passionate, authentic human writing with natural imperfections
- Focus on ONE key message that educates on AI adoption in SMBs
- End with clear, engaging call-to-action

Write the LinkedIn post now - make it sound like a real person sharing genuine insights from their professional experience.`;

  return postDrafterPrompt;
}

async function processAngle(
  data: any[],
  angle: string,
  topic: string,
  audience: string,
  tone: string,
  styleGuide: string,
  cta: string,
  controller: ReadableStreamDefaultController<Uint8Array>,
  background: string,
  linkedinUrl: string
): Promise<Post> {
  const startTime = Date.now();

  const postDrafterPrompt = feedPrompt(
    data,
    topic,
    background,
    angle,
    audience,
    tone,
    styleGuide,
    cta,
    linkedinUrl
  );

  console.log("Post drafter prompt:", postDrafterPrompt);

  const drafterResult = await callClaudeWithRetry({
    content: postDrafterPrompt,
  });

  // const drafterResult = await callGeminiWithRetry({
  //   model: "gemini-2.5-flash",
  //   contents: [{ role: "user", parts: [{ text: postDrafterPrompt }] }],
  // });

  console.log("Drafter result:", drafterResult);

  const postContent = drafterResult.choices[0].message.content || "";
  const usage = drafterResult.usage;

  sendStreamedData(controller, {
    thought: `   - Post drafted for angle: "${angle}"\n`,
  });

  sendStreamedData(controller, {
    thought: "   - Generating A/B test hooks...\n",
  });
  const firstSentence = (postContent || "").split("\n")[0];

  const questionHookResult = await callGeminiWithRetry({
    model: "gemini-2.5-flash-lite",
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

  await sleep(1000);

  const statementHookResult = await callGeminiWithRetry({
    model: "gemini-2.5-flash-lite",
    contents: [
      {
        role: "user",
        parts: [
          {
            text: `Rewrite this opening line as a surprising statement: "${firstSentence}"`,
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

`;

  if (!linkedinUrl && data.length != 0) {
    hashtagPrompt += `Here are some examples of similar high-engagement posts for context:\n`;
    data.forEach((item: any, index: number) => {
      if (item.hashtags) {
        hashtagPrompt += `Post ${index + 1} : ${item.hashtags} \n`;
      }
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
    model: "gemini-2.5-flash-lite",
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
      tokens: usage?.total_tokens || Math.round(postContent.length / 4),
    },
  };
}

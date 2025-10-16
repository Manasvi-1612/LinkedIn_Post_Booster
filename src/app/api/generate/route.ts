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
  anglesText?: any; // Added to support streamed anglesText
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
  topic: string,
  trendData: any,
  audience: string,
  background: string,
  initialAngle?: string
) {
  const anglePrompt = `Generate Two Distinct Content Angles

TOPIC: "${topic}"
TARGET AUDIENCE: ${audience}
WRITER BACKGROUND: ${background}
${initialAngle ? `INITIAL ANGLE SUGGESTION: "${initialAngle}"` : ""}

TRENDING INSIGHTS:
${JSON.stringify(trendData, null, 2)}

Your task: Generate TWO completely different angles to approach this topic for LinkedIn. Each angle should appeal to the same audience but from different perspectives.

ANGLE FRAMEWORKS TO CHOOSE FROM:
1. STORY ANGLE - Share a relatable narrative or case study that illustrates the topic
   Example: "Share a story of someone who implemented AI and what changed for them"

2. LESSON ANGLE - Teach practical, actionable insights from experience
   Example: "Teach 2-3 practical things AI adoption has taught you or your clients"

3. MYTH-BUSTING ANGLE - Challenge common misconceptions or industry beliefs
   Example: "Challenge the belief that 'AI will replace human jobs' with nuanced perspective"

4. PERSPECTIVE ANGLE - Share contrarian or unique viewpoint on the topic
   Example: "Share your personal take on why AI adoption is harder than expected but worth it"

5. DATA/INSIGHT ANGLE - Use statistics, research, or real-world data to make your point
   Example: "Use data to show how AI adoption compounds ROI over 6-12 months"

6. PROBLEM-SOLUTION ANGLE - Identify specific pain point and present your solution
   Example: "Address the challenge of getting team buy-in for AI tools"

7. Controversal/Hot Take Angle - Present a bold opinion that sparks discussion
   Example: "Argue that AI adoption is overhyped for SMBs and explain why"

  
For each angle, provide:
- angle_type: Which framework (story, lesson, myth-busting, perspective, data, problem-solution, controversial)
- focus: Specific aspect of the topic to emphasize
- hook_strategy: How to open the post (question, bold statement, statistic, scenario). Hook must grab reader's attention immediately and develop curiosity gap.
- key_message: The main takeaway for the audience
- emotional_trigger: What emotion to evoke (curiosity, relief, inspiration, urgency)
- recommended_hook: Specific hook text from trending patterns
- recommended_stat: Which statistic from trend data to include (if applicable)

REQUIREMENTS:
- Angle 1 and Angle 2 must use DIFFERENT frameworks
- One angle should be more educational/practical
- One angle should be more inspirational/transformational
- Both must be relevant to ${audience} in ${background} context
- Each angle should feel distinct, not like variations of the same approach

Return ONLY valid Array of Objects with no markdown formatting. Use this exact structure:
[
  { angle_type, focus, hook_strategy, key_message, emotional_trigger, recommended_hook, recommended_stat },
  { angle_type, focus, hook_strategy, key_message, emotional_trigger, recommended_hook, recommended_stat }
]`;

  return anglePrompt;
}

function generateCompanyAnglesPrompt(
  topic: string,
  trendData: any,
  audience: string,
  industry: string,
  usp?: string,
  initialAngle?: string
) {
  const anglePrompt = `Generate Two Distinct Company Angles for LinkedIn

COMPANY CONTEXT:
Consultadd is a company that builds custom AI solutions for small and medium-sized businesses.
Core values: simplicity, innovation, accessibility, and transformation through practical AI.

POST OBJECTIVE:
Create two distinct strategic content angles for a LinkedIn company post that positions Consultadd as a helpful, forward-thinking AI partner — not a sales-driven vendor.

---
TOPIC: "${topic}"
TARGET AUDIENCE: ${audience}
INDUSTRY FOCUS: ${industry || "General SMB/Tech audience"}
UNIQUE SELLING PROPOSITION: ${
    usp || "Tailored AI solutions that simplify operations and drive efficiency"
  }
${initialAngle ? `INITIAL ANGLE SUGGESTION: "${initialAngle}"` : ""}

CURRENT TRENDING INSIGHTS:
${JSON.stringify(trendData, null, 2)}
---

Your task: Generate TWO distinct and complementary content angles that a company like Consultadd could use to speak to ${audience} on LinkedIn.

ANGLE FRAMEWORKS TO CHOOSE FROM:
1. Thought Leadership Insight – Share forward-looking perspective on AI adoption or innovation trends shaping the industry.
   Example: “Why SMBs adopting AI today will outperform competitors in 2026.”

2. Client Success Story – Frame a real or hypothetical business scenario where AI created measurable impact.
   Example: “How one small business automated 40% of operations without changing their existing workflow.”

3. Industry Trend Analysis – Simplify complex research or data for a business audience.
   Example: “3 surprising ways AI is changing customer experience in retail.”

4. Problem–Solution Framework – Highlight a business pain point and show how Consultadd’s approach solves it.
   Example: “Most SMBs don’t fail at AI because of tech — they fail because of change management.”

5. Contrarian/Hot Take Angle – Offer a bold, discussion-sparking opinion that reframes how business leaders think about AI.
   Example: “AI isn’t about automating work — it’s about rediscovering human creativity.”

6. Quick Tip / FAQ Format – Share quick insights, dos and don’ts, or myths about AI for SMBs.
   Example: “Before starting an AI project, ask these 3 questions.”

---
For each angle, provide:

- angle_type: Which framework you chose (e.g. Thought Leadership, Trend Analysis, Problem-Solution, etc.)
- focus: Specific business challenge, opportunity, or insight to highlight
- hook_strategy: How to open the post (bold statement, data point, relatable pain point, scenario)
- key_message: The main takeaway for business readers
- emotional_trigger: Which emotion to evoke (trust, curiosity, relief, confidence, empowerment)
- recommended_hook: Specific first-line hook based on trending post patterns
- recommended_stat: Relevant statistic from trend data (if available)

REQUIREMENTS:
✓ One angle must be *educational/informative (e.g., data, insight, or trend-based)  
✓ One angle must be *transformational or narrative-driven* (e.g., success story or future vision)  
✓ Both should sound natural coming from a **company voice**, not an individual  
✓ Avoid personal pronouns like “I” or “my”  
✓ Avoid AI clichés (“revolutionize,” “cutting-edge,” “next-gen”)  
✓ Keep tone confident, approachable, and pragmatic  
✓ Each angle must be distinct, not reworded versions of each other  

Return **only** a valid JSON Array of Objects, no markdown or extra text, exactly in this format:
[
  { angle_type, focus, hook_strategy, key_message, emotional_trigger, recommended_hook, recommended_stat },
  { angle_type, focus, hook_strategy, key_message, emotional_trigger, recommended_hook, recommended_stat }
]`;

  return anglePrompt;
}

function generateCompanyPrompt({
  topic,
  audience,
  industry,
  postType,
  usp,
  cta,
  referenceURL,
  angle,
}: {
  topic: string;
  audience: string;
  industry?: string;
  postType?: string;
  usp?: string;
  cta?: string;
  referenceURL?: string;
  angle?: any;
}) {
  return `
You are an expert AI content creator crafting LinkedIn posts for Consultadd, a company specializing in custom AI solutions for small and medium-sized businesses.

OBJECTIVE:
Create a conversational, story-driven, and authentic LinkedIn post for Consultadd based on the following inputs.

INPUTS:
- Topic: "${topic}"
- Target Audience: ${audience}
- Industry Focus: ${industry || "Not specified"}
- Post Type: ${postType || "Thought Leadership Insight"}
- Unique Selling Proposition: ${
    usp || "Reinventing operations with tailored AI solutions"
  }
- Call to Action: "${
    cta || "Comment your thoughts or tag a colleague who’d relate"
  }"
- Reference URL: ${referenceURL || "None"}

ANGLE CONTEXT:
${angle ? JSON.stringify(angle, null, 2) : "No specific angle provided"}

BRAND VOICE:
Confident, approachable, and solution-focused.
Avoid transactional or sales-oriented tones. Write like a business partner sharing insights, not a vendor making a pitch.

GUIDELINES:
✓ Speak directly to business leaders and professionals
✓ Keep tone clear, concise, and jargon-free
✓ Emphasize Consultadd’s role as an AI transformation partner
✓ Highlight practical use cases that show how AI makes work simpler and more efficient
✓ Maintain a balanced tone of authority and helpfulness
✓ Keep post length between 80–120 words
✓ Avoid AI buzzwords such as revolutionize, game-changer, next-gen, or cutting-edge
✓ Avoid markdown, emojis, and hashtags
✓ End with a simple and natural CTA

STRUCTURE:
1. Hook: Start with an insight, statistic, or relatable business pain point.
2. Body: Connect it to how AI solutions can solve this challenge or create opportunity.
3. Subtle Value: Weave in ${
    usp || "Consultadd’s value proposition"
  } naturally within the story.
4. Close: End with a takeaway, reflection, or question that encourages engagement.

Now, generate a LinkedIn post that reflects Consultadd’s tone and aligns with the provided angle and context.
`;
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
  const {
    topic,
    tone,
    audience,
    cta,
    background,
    linkedinUrl,
    mode,
    industry,
    usp,
  } = await req.json();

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
    background,
    linkedinUrl,
    mode,
    industry,
    usp,
  });

  const stream = new ReadableStream({
    async start(controller) {
      try {
        sendStreamedData(controller, {
          thought: "3. Brainstorming Angles...\n",
        });

        const isCompany = mode === "company";

        const trendData = await discoverTrends(
          topic,
          audience || "General",
          isCompany,
          linkedinUrl
        );

        console.log("Discovered trend data:", trendData);

        const plannerPrompt = isCompany
          ? generateCompanyAnglesPrompt(
              topic,
              trendData,
              audience,
              industry,
              usp
            )
          : generateAnglesPrompt(
              topic,
              JSON.parse(trendData),
              background || "General",
              audience || "General"
            );

        console.log("Planner prompt:", plannerPrompt);

        const plannerResult = await callClaudeWithRetry({
          content: plannerPrompt,
        });

        console.log("Planner result:", plannerResult);

        const anglesText = JSON.parse(
          plannerResult.choices[0].message.content ?? "{}"
        );

        console.log("Angles generated:", anglesText);

        sendStreamedData(controller, { anglesText });
        sendStreamedData(controller, {
          thought: "4. Drafting Posts for each angle...\n",
        });
        const generatedPosts = [];

        for (const angle of anglesText) {
          sendStreamedData(controller, {
            thought: `   - Processing angle: "${angle}"\n`,
          });

          console.log("Processing angle:", angle);

          const post = await processAngle(
            trendData,
            angle,
            topic,
            audience,
            tone,
            cta,
            controller,
            background,
            linkedinUrl,
            isCompany,
            industry,
            mode
          );
          generatedPosts.push(post);

          await sleep(500);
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

async function discoverTrends(
  topic: string,
  audience: string,
  isCompany: boolean,
  linkedinUrl?: string
) {
  const perplexityPrompt = isCompany
    ? `Scrape the recent LinkedIn content from the profile at ${linkedinUrl}. Analyze and embed the unique writing style, post format, and intent behind their posts. Then, based on current LinkedIn and industry trends for businesses in the "${audience}" segment:
1. Identify the top 5 trending subtopics around "${topic}" relevant to company or brand communication
2. Generate 4-5 LinkedIn post angles for companies like Consultadd to position themselves as thought leaders—each mirroring the style and intent observed from ${linkedinUrl}
3. Provide recent statistics or industry reports with credible sources
4. List key pain points faced by businesses in this segment that Consultadd's AI solutions could address

Return ONLY valid JSON with no markdown formatting. Use this exact structure nothing more:
{
  "trends": ["item1", "item2", "item3"],
  "angles": ["angle1", "angle2", "angle3", "angle4"],
  "statistics": ["stat1", "stat2", "stat3"],
  "painPoints": ["pain1", "pain2", "pain3"]
}`
    : `Scrape the recent LinkedIn content from the profile at ${linkedinUrl}. Analyze and embed the unique writing style, hook techniques, and intent behind their posts. Then, based on current LinkedIn trends:
1. Identify the top 5 trending subtopics related to "${topic}"
2. Generate 4-5 trending LinkedIn hooks which:
   - Use a confessional, counterintuitive, or provocative tone
   - Create a strong curiosity gap that grabs reader's attention immediately
   - Precisely reflect the posting style and intent seen on ${linkedinUrl}
3. Include recent statistics and data points (with sources)
4. List popular pain points and questions this audience is asking

Return ONLY valid JSON with no markdown formatting. Use this exact structure nothing more:
{
  "trends": ["item1", "item2", "item3"],
  "hooks": ["hook1", "hook2", "hook3", "hook4", "hook5"],
  "statistics": ["stat1", "stat2", "stat3"],
  "painPoints": ["pain1", "pain2", "pain3"]
}`;

  const response = await fetch("https://api.perplexity.ai/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.PERPLEXITY_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "sonar-pro",
      messages: [
        {
          role: "user",
          content: perplexityPrompt,
        },
      ],
      temperature: 0.6,
    }),
  });

  const result = await response.json();
  let content = result.choices[0].message.content;

  content = content
    .replace(/^```/gm, "")
    .replace(/^```\n?/gm, "")
    .replace(/^n```/gm, "")
    .trim();

  return content;
}

function buildEnhancedPrompt(
  angle: any,
  trendData: any,
  audience: string,
  tone: string,
  linkedinUrl?: string
): string {
  console.log("TREND DATA:", trendData);
  return `Context Enhancement
SELECTED ANGLE:
${JSON.stringify(angle, null, 2)}

TRENDING INSIGHTS:
${trendData.trends.map((t: string, i: number) => `${i + 1}. ${t}`).join("\n")}

CURRENT HIGH-PERFORMING HOOKS FOR ${audience}:
${trendData.hooks.map((h: string, i: number) => `${i + 1}. ${h}`).join("\n")}

RECENT STATISTICS TO CONSIDER:
${trendData.statistics.join("\n")}

REFERENCE LINKEDIN URL TO COPY THE WRITING STYLE AND INTENT BEHIND THE POST:
${linkedinUrl || "N/A"}

1. OPENING STRATEGY:
   - Exact hook using the recommended pattern: "${
     angle.recommended_hook
   }" it must grab reader's attention immediately
   - Hook should be one liner but create strong curiosity gap
   - How to tie hook to the angle focus: "${angle.focus}"

2. BODY STRUCTURE:
   - How to develop the ${
     angle.angle_type
   } angle. Reader's should get insight into the topic from this unique perspective
   - Where to place the statistic: "${angle.recommended_stat || "N/A"}"
   - Supporting points that build toward the key message
   - Natural transition points

3. TONE & VOICE:
   - How to match "${tone}" tone with ${angle.angle_type} framework
   - Specific vocabulary from style references to incorporate
   - Sentence rhythm patterns to follow
   - Natural imperfections to include (casual breaks, conversational style)

4. EMOTIONAL JOURNEY:
   - How to trigger "${angle.emotional_trigger}" emotion
   - Build toward insight/revelation
   - Leave reader feeling empowered/curious

5. CLOSING STRATEGY:
   - How to deliver the key message: "${angle.key_message}" 
   - Natural segue to CTA
   - Conversational closing line`;
}

function generateDraft(
  angle: any,
  enhancedContext: any,
  audience: string,
  background: string,
  cta: string
) {
  const draftPrompt = `Generate LinkedIn Post for Specific Angle 

ANGLE FRAMEWORK: ${angle.angle_type}
FOCUS: ${angle.focus}
KEY MESSAGE: ${angle.key_message}
EMOTIONAL TRIGGER: ${angle.emotional_trigger}

DETAILED BRIEF:
${JSON.stringify(enhancedContext, null, 2)}


WRITER CONTEXT:
- Background: ${background}
- Target Audience: ${audience}
- Call-to-Action: "${cta}"

CRITICAL REQUIREMENTS:
✓ Write in second person ("you" and "your") for direct connection
✓ Start with the exact hook: "${angle.recommended_hook}"
✓ Develop content using ${angle.angle_type} framework
✓ Include statistic naturally: "${angle.recommended_stat || "N/A"}"
✓ Build toward key message: "${angle.key_message}"
✓ Trigger emotion: ${angle.emotional_trigger}
✓ Length of the post: 75-100 words maximum
✓ Plain text only (no markdown, asterisks, or formatting)
✓ Natural, conversational tone with slight imperfections
✓ End with engaging CTA: "${cta}"

AVOID:
✗ AI buzzwords ("revolutionize", "game-changer", "unlock potential")
✗ Generic statements - be specific and concrete
✗ Perfect grammar - embrace natural conversational flow
✗ Overly formal language - sound like a real person
✗ Donot use '-' dashes
✗ Never use this format question then answer, example: The result? A 90% drop in manual entry time and the team could focus on growth projects instead of data chores.
✗ Never use this format:- We don't do x we do y - very AI generated

Generate the LinkedIn post now. Make it feel authentically human, like a ${background} professional sharing genuine insights with their network.`;

  return draftPrompt;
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
- Length: 75-100 words maximum
- Plain text only (no markdown, asterisks, or formatting symbols)
- Single post body only - no meta commentary, headers, or hashtags
- Make it feel like passionate, authentic human writing with natural imperfections
- Focus on ONE key message that educates on AI adoption in SMBs
- End with clear, engaging call-to-action

Write the LinkedIn post now - make it sound like a real person sharing genuine insights from their professional experience.`;

  return postDrafterPrompt;
}

async function processAngle(
  trendData: any,
  angle: any,
  topic: string,
  audience: string,
  tone: string,
  cta: string,
  controller: ReadableStreamDefaultController<Uint8Array>,
  background: string,
  linkedinUrl: string,
  isCompany: boolean,
  industry?: string,
  postType?: string,
  usp?: string
): Promise<Post> {
  const startTime = Date.now();

  if (isCompany) {
    const postPrompt = generateCompanyPrompt({
      topic,
      audience,
      industry,
      postType,
      usp,
      cta,
      referenceURL: linkedinUrl,
      angle,
    });

    console.log("Company post prompt:", postPrompt);

    const postContent = await callClaudeWithRetry({
      content: postPrompt,
    });
    const usage = postContent.usage;

    sendStreamedData(controller, {
      thought: `   - Post drafted for angle: "${angle}"\n`,
    });

    const finalCta = cta || "What are your thoughts? Drop a comment below!";
    const endTime = Date.now();

    return {
      angle: JSON.stringify(angle),
      content: postContent.choices[0].message.content || "",
      finalCta,
      metadata: {
        generationTime: endTime - startTime,
        tokens: usage?.total_tokens,
      },
    };
  }

  const postDrafterPrompt = buildEnhancedPrompt(
    angle,
    JSON.parse(trendData),
    audience,
    tone,
    linkedinUrl
  );

  console.log("Post drafter prompt:", postDrafterPrompt);

  const drafterResult = await callClaudeWithRetry({
    content: postDrafterPrompt,
  });

  console.log("Drafter result:", drafterResult);

  const enhancedContext = drafterResult.choices[0].message.content || "";
  const usage = drafterResult.usage;

  console.log("Enhanced context:", enhancedContext);

  sendStreamedData(controller, {
    thought: `   - Post drafted for angle: "${angle}"\n`,
  });

  sendStreamedData(controller, {
    thought: "   - Generating A/B test hooks...\n",
  });

  const draftPrompt = generateDraft(
    angle,
    enhancedContext,
    audience,
    background,
    cta
  );

  console.log("Draft prompt for final post:", draftPrompt);

  const postContent = await callClaudeWithRetry({
    content: draftPrompt,
  });

  const finalCta = cta || "What are your thoughts? Drop a comment below!";
  const endTime = Date.now();

  return {
    angle: JSON.stringify(angle),
    content: postContent.choices[0].message.content || "",
    finalCta,
    metadata: {
      generationTime: endTime - startTime,
      tokens: usage?.total_tokens,
    },
  };
}

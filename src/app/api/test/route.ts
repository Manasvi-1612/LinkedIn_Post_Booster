import { NextRequest } from "next/server";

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

function generateDraft(
  angle: any,
  enhancedContext: any,
  audience: string,
  background: string,
  cta: string,
  styleReference?: string
) {
  const draftPrompt = `Generate LinkedIn Post for Specific Angle 

ANGLE FRAMEWORK: ${angle.angle_type}
FOCUS: ${angle.focus}
KEY MESSAGE: ${angle.key_message}
EMOTIONAL TRIGGER: ${angle.emotional_trigger}

DETAILED BRIEF:
${JSON.stringify(enhancedContext, null, 2)}

STYLE REFERENCES:
${styleReference || "None"}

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

  const angle = {
    angle_type: "lesson",
    focus:
      "Three practical networking concepts every full-stack developer should implement in their next project",
    hook_strategy:
      "Bold statement about hidden performance bottlenecks that most developers overlook",
    key_message:
      "Understanding packet flow, DNS optimization, and routing behavior gives you superpowers for building truly scalable applications",
    emotional_trigger: "curiosity",
    recommended_hook:
      "I was shocked to discover how most backend APIs actually slow down your network — here's what nobody tells you about data flow.",
    recommended_stat:
      "Carousels and native document posts see 3x more engagement on LinkedIn compared to regular text updates in 2025",
  };

  const enhancedContext = `enhancedContext`;

  //   const draftPrompt = generateDraft(
  //     angle,
  //     enhancedContext,
  //     styleUrl
  //     audience,
  //     background,
  //     cta
  //   );

  //   const stream = new ReadableStream({
  //     async start(controller) {
  //       try {
  //         const generatedPosts = [];
  //         generatedPosts.push(post);
  //         generatedPosts.push(post);

  //         sendStreamedData(controller, { posts: generatedPosts });
  //         sendStreamedData(controller, {
  //           thought: "5. All posts generated successfully!\n",
  //         });
  //       } catch (error: unknown) {
  //         console.error("API Error:", error);
  //         let errorMessage =
  //           (error instanceof Error ? error.message : String(error)) ||
  //           "An unexpected error occurred.";
  //         // Check for the specific 503 overload error from Gemini
  //         if (
  //           typeof errorMessage === "string" &&
  //           errorMessage.includes('"code":503') &&
  //           errorMessage.includes("overloaded")
  //         ) {
  //           errorMessage = "GEMINI_OVERLOADED";
  //         }
  //         sendStreamedData(controller, { error: errorMessage });
  //       } finally {
  //         controller.close();
  //       }
  //     },
  //   });

  //   return new Response(stream, {
  //     headers: {
  //       "Content-Type": "text/event-stream",
  //       "Cache-Control": "no-cache",
  //       Connection: "keep-alive",
  //     },
  //   });

  return new Response("ok", { status: 200 });
}

import { dbConnect } from "@/lib/db";
import { ConversationModel } from "@/models/conversation";
import { NextResponse } from "next/server";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  await dbConnect();

  const conversation = await ConversationModel.findById(id);

  if (!conversation) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json({
    messages: conversation.messages,
    title: conversation.title,
  });
}

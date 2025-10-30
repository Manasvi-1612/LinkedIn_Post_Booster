import { model, models, Schema } from "mongoose";

const MessageSchema = new Schema({
  role: { type: String, enum: ["user", "assistant"], required: true },
  content: { type: String, required: true },
});

const ConversationSchema = new Schema(
  {
    userPublicId: { type: String, required: true },
    title: { type: String, default: "New Chat" },
    messages: [MessageSchema],
  },
  { timestamps: true }
);

export const ConversationModel =
  models.conversation || model("conversation", ConversationSchema);

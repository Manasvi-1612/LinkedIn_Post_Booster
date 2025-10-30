"use server";
import { cookies } from "next/headers";
import { dbConnect } from "../db";
import { ConversationModel } from "@/models/conversation";

export const getUserMode = async () => {
  const cookieStore = cookies();
  const skipUser = (await cookieStore).get("skip_user")?.value;
  const publicId = (await cookieStore).get("public_id")?.value;

  if (skipUser) return "guest";
  if (publicId) return "user";
  return "unknown";
};

export const clearCookies = async () => {
  const cookieStore = cookies();

  (await cookieStore).delete("skip_user");
  (await cookieStore).delete("public_id");

  return { message: "Cookies cleared" };
};

export const getChats = async () => {
  await dbConnect();

  const cookieStore = cookies();
  const publicId = (await cookieStore).get("public_id")?.value;

  if (!publicId) return [];

  const conversations = await ConversationModel.find(
    { userPublicId: publicId },
    "_id title updatedAt"
  ).sort({ updatedAt: -1 });

  return conversations.map((c) => ({
    id: c._id.toString(),
    title: c.title,
  }));
};

import { UserInterface } from "@/types/user";
import { model, models, Schema } from "mongoose";

const UserSchema: Schema<UserInterface> = new Schema(
  {
    fullname: { type: String },
    linkedinUrl: { type: String },
    publicId: { type: String },
    profileData: {
      headline: { type: String },
      about: { type: String },
      profilePictureUrl: { type: String },
      currentPosition: {
        title: { type: String },
        company: { type: String },
        duration: { type: String },
      },
      posts: [
        {
          text: { type: String },
          postUrl: { type: String },
          numLikes: { type: Number },
          numComments: { type: Number },
        },
      ],
    },
  },
  { timestamps: true }
);

export const UserModel =
  models.user_profile || model<UserInterface>("user_profile", UserSchema);

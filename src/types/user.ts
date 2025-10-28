import { Document } from "mongoose";

interface PostsInterface {
  text: string;
  postUrl: string;
  reactions: number;
  comments: number;
}

export interface UserInterface extends Document {
  _id: string;
  email: string;
  fullname: string;
  linkedinUrl: string;
  publicId: string;
  profileData: {
    headline: string;
    about: string;
    profilePictureUrl: string;
    currentPosition: {
      title: string;
      company: string;
      duration: string;
    };
    posts: PostsInterface[];
  };
  createdAt: Date;
  updatedAt: Date;
}

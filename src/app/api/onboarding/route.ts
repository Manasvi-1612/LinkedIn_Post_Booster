import { dbConnect } from "@/lib/db";
import { UserModel } from "@/models/user";
import { ApifyClient } from "apify-client";
import { NextResponse } from "next/server";

const client = new ApifyClient({
  token: process.env.API_TOKEN,
});

const scrapeProfile = async ({ url }: { url: string }): Promise<any[]> => {
  try {
    const input = {
      username: url,
      includeEmail: false,
    };
    console.log("Running Apify actor...");
    const run = await client.actor("VhxlqQXRwhW8H5hNV").call(input);

    const { items } = await client.dataset(run.defaultDatasetId).listItems();
    return items;
  } catch (error) {
    console.log("Error in Apify actor run:", error);
    return [];
  }
};

export async function POST(request: Request) {
  try {
    await dbConnect();

    // ✅ Parse JSON input (since frontend sends JSON)
    const url = await request.text();

    const match = url.match(/linkedin\.com\/in\/([^/]+)/);
    const publicId = match ? match[1] : null;

    if (!publicId) {
      return NextResponse.json(
        { error: "Invalid LinkedIn URL" },
        { status: 400 }
      );
    }

    let user = await UserModel.findOne({ publicId }).exec();

    if (user) {
      const response = NextResponse.json(
        { message: "User already exists" },
        { status: 200 }
      );
      response.cookies.set("public_id", publicId, {
        httpOnly: true,
        maxAge: 30 * 24 * 60 * 60,
      });
      return response;
    }

    const items = await scrapeProfile({ url });
    if (!items?.length) {
      return NextResponse.json(
        { error: "No data returned from Apify actor" },
        { status: 204 }
      );
    }

    const data = items[0];
    const { basic_info, experience } = data as any;

    const profileData = {
      headline: basic_info.headline,
      about: basic_info.about,
      profilePictureUrl: basic_info.profile_picture_url,
      currentPosition:
        experience && experience.length > 0
          ? {
              title: experience[0].title,
              company: experience[0].company,
              industry: experience[0].employment_type || "",
              duration: experience[0].duration || "",
            }
          : {},
      posts: [],
    };

    user = new UserModel({
      fullname: basic_info.fullname,
      linkedinUrl: basic_info.profile_url,
      publicId: basic_info.public_identifier,
      profileData,
    });

    await user.save();

    console.log("User saved/updated successfully");

    const response = NextResponse.json(
      { message: "Profile loaded successfully" },
      { status: 200 }
    );

    response.cookies.set("public_id", basic_info.public_identifier, {
      maxAge: 30 * 24 * 60 * 60,
    });

    return response;
  } catch (error) {
    console.log("Server Error:", error);
    return NextResponse.json(
      { error: "Something went wrong!!" },
      { status: 500 }
    );
  }
}

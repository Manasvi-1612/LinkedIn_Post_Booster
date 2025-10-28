import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function middleware(request: NextRequest) {
  const { pathname, origin } = request.nextUrl;
  const publicId = request.cookies.get("public_id")?.value;

  const onboardingUrl = new URL("/onboarding", origin);
  const homeUrl = new URL("/", origin);

  // 1️⃣ If user has NO cookie and tries to access home ('/'), redirect to onboarding
  if (!publicId && pathname === "/") {
    return NextResponse.redirect(onboardingUrl);
  }

  // 2️⃣ If user HAS cookie and tries to access onboarding, redirect to home
  if (publicId && pathname === "/onboarding") {
    return NextResponse.redirect(homeUrl);
  }

  // 3️⃣ Otherwise, continue
  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/onboarding"], // apply only to these routes
};

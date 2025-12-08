import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// export function middleware(request: NextRequest) {
//   const { pathname, origin } = request.nextUrl;
//   const publicId = request.cookies.get("public_id")?.value;
//   const skipUser = request.cookies.get("skip_user")?.value;

//   const onboardingUrl = new URL("/onboarding", origin);
//   const homeUrl = new URL("/", origin);

//   if (!publicId && !skipUser && pathname === "/") {
//     return NextResponse.redirect(onboardingUrl);
//   }

//   if ((publicId || skipUser) && pathname === "/onboarding") {
//     return NextResponse.redirect(homeUrl);
//   }

//   return NextResponse.next();
// }

// export const config = {
//   matcher: ["/", "/onboarding"], // apply only to these routes
// };

export function middleware(request: NextRequest) {
  return NextResponse.next();
}

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { COOKIE_NAME, parseCookieValue } from "@/lib/dev-login";

export default async function Home() {
  const cookieStore = await cookies();
  const session = parseCookieValue(cookieStore.get(COOKIE_NAME)?.value);
  if (session) {
    redirect("/gfgm");
  }
  redirect("/login");
}

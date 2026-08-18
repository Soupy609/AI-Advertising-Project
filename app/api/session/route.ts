import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  createSessionCookieValue,
  isValidEmail,
  verifySessionCookieValue,
} from "@/lib/usage/session";
import { getUsageStatus } from "@/lib/usage/usageStore";

export async function GET(req: NextRequest) {
  const email = verifySessionCookieValue(req.cookies.get(SESSION_COOKIE)?.value);
  if (!email) {
    return NextResponse.json({ loggedIn: false });
  }
  const usage = await getUsageStatus(email);
  return NextResponse.json({ loggedIn: true, email, usage });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim() : "";

  if (!isValidEmail(email)) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  const usage = await getUsageStatus(email);
  const res = NextResponse.json({ loggedIn: true, email, usage });
  res.cookies.set(SESSION_COOKIE, createSessionCookieValue(email), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 90, // 90 days
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ loggedIn: false });
  res.cookies.delete(SESSION_COOKIE);
  return res;
}

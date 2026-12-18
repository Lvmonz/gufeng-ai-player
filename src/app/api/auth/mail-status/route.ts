import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { isMailerConfigured } from "@/lib/mailer";

export async function GET() {
  // Touch request headers so Next.js 16 Cache Components treats env availability dynamically.
  await headers();
  return NextResponse.json({
    configured: isMailerConfigured(),
  });
}

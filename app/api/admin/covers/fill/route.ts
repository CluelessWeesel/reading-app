import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { fillAllEmptyCovers } from "@/lib/masterCovers";

// Fill every empty cover that has a master or a cover on some account.
export async function POST() {
  const { error } = await requireAdmin();
  if (error) return error;
  return NextResponse.json({ filled: await fillAllEmptyCovers() });
}

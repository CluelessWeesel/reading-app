import { safeNext } from "@/lib/safeNext";
import { LoginForm } from "./LoginForm";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[]; error?: string | string[] }>;
}) {
  const { next, error } = await searchParams;
  return <LoginForm next={safeNext(next)} initialError={typeof error === "string" ? error : null} />;
}

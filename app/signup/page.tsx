import { SignupForm } from "./SignupForm";

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ code?: string | string[] }> }) {
  const { code } = await searchParams;
  // ?code= lets an invite link prefill the code.
  return <SignupForm initialCode={typeof code === "string" ? code : ""} />;
}

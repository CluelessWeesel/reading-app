import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getNames } from "@/lib/names";
import { getSharedSections } from "@/lib/sharing";
import { getDefaultViews } from "@/lib/defaultViews";
import { AccountView } from "./AccountView";

export default async function AccountPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/account");

  return (
    <div className="min-h-full flex-1 px-4 py-8 sm:px-8 sm:py-12">
      <div className="mx-auto max-w-xl">
        <AccountView displayName={user.displayName} email={user.email ?? ""} names={await getNames(user)}
          handle={user.handle ?? ""}
          isAdmin={user.isAdmin}
          sharedSections={[...(await getSharedSections(user.id))]}
          defaultViews={await getDefaultViews(user.id)}
        />
      </div>
    </div>
  );
}

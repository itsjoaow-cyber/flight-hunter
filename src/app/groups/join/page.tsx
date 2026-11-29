import type { Metadata } from "next";
import { joinGroup } from "@/app/actions";
import { ActionForm, Submit } from "@/components/action-form";
import { Card } from "@/components/ui";
import { requireSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Join group" };

/** Invite link target. Joining still requires an explicit click (no state change on GET). */
export default async function JoinPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code = "" } = await searchParams;
  await requireSession(`/groups/join?code=${encodeURIComponent(code)}`);
  return (
    <div className="mx-auto max-w-md">
      <Card>
        <h1 className="text-xl font-semibold">You&apos;ve been invited to a group</h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">Members can see the group&apos;s shared searches, fares and votes. Your private saves stay private.</p>
        <ActionForm action={joinGroup} hidden={{ code }} className="mt-4">
          <Submit>Join group</Submit>
        </ActionForm>
      </Card>
    </div>
  );
}

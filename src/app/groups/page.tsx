import type { Metadata } from "next";
import Link from "next/link";
import { createGroup, joinGroup } from "@/app/actions";
import { ActionForm, Submit } from "@/components/action-form";
import { Badge, Card, EmptyState, PageHeader, input } from "@/components/ui";
import { requireSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Groups" };

export default async function GroupsPage() {
  const { store } = await requireSession("/groups");
  const groups = await store.listGroups();

  return (
    <div className="grid gap-8">
      <PageHeader title="Groups" subtitle="Shared workspaces for planning trips with friends. Only members can see a group's content." />

      {groups.length ? (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {groups.map((g) => (
            <li key={g.id}>
              <Link href={`/groups/${g.id}`} className="block rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm hover:border-accent dark:border-zinc-800 dark:bg-zinc-900">
                <p className="text-lg font-semibold">{g.name}</p>
                <p className="mt-1 flex items-center gap-2 text-sm text-zinc-500">
                  {g.memberCount} member{g.memberCount === 1 ? "" : "s"} <Badge>{g.myRole}</Badge>
                </p>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="You're not in any groups yet">Create one for your next trip, or join with an invite code from a friend.</EmptyState>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <ActionForm action={createGroup} className="grid gap-2">
            <label htmlFor="g-name" className="font-semibold">
              Create a group
            </label>
            <div className="flex gap-2">
              <input id="g-name" name="name" required maxLength={60} placeholder="e.g. Ski trip 2027" className={`${input} min-w-0 flex-1`} />
              <Submit>Create</Submit>
            </div>
          </ActionForm>
        </Card>
        <Card>
          <ActionForm action={joinGroup} className="grid gap-2">
            <label htmlFor="g-code" className="font-semibold">
              Join with an invite code
            </label>
            <div className="flex gap-2">
              <input id="g-code" name="code" required maxLength={32} autoComplete="off" spellCheck={false} placeholder="Paste code" className={`${input} min-w-0 flex-1 font-mono`} />
              <Submit variant="secondary">Join</Submit>
            </div>
          </ActionForm>
        </Card>
      </div>
    </div>
  );
}

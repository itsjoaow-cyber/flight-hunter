import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteDeal, deleteSearch, removeMember, rotateInvite, setMemberRole } from "@/app/actions";
import { ActionForm, Submit } from "@/components/action-form";
import { CopyLinkButton } from "@/components/copy-button";
import { DealCard } from "@/components/deal-card";
import { Reactions } from "@/components/reactions";
import { Badge, Card, EmptyState, PageHeader, btn } from "@/components/ui";
import { requireSession } from "@/lib/auth/session";
import { describeSearch, searchToParams } from "@/lib/search/schema";
import { can } from "@/lib/store/policy";

export const metadata: Metadata = { title: "Group" };

export default async function GroupPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { store, user } = await requireSession(`/groups/${id}`);
  // Membership is verified server-side; non-members get the same 404 as a missing group.
  const group = await store.getGroup(id);
  if (!group) notFound();
  const role = group.myRole;

  return (
    <div className="grid gap-8">
      <PageHeader
        title={group.name}
        subtitle={
          <span className="inline-flex items-center gap-2">
            {group.memberCount} member{group.memberCount === 1 ? "" : "s"} · you are <Badge>{role}</Badge>
          </span>
        }
      >
        <Link href="/" className={btn.primary}>
          Find fares to share
        </Link>
      </PageHeader>

      <div className="grid gap-8 lg:grid-cols-[1.6fr_1fr]">
        <div className="grid content-start gap-8">
          <section aria-labelledby="gs">
            <h2 id="gs" className="mb-3 text-lg font-semibold">
              Group shortlist
            </h2>
            {group.deals.length ? (
              <ul className="grid gap-3">
                {group.deals.map((d) => (
                  <li key={d.id}>
                    <DealCard
                      deal={d.deal}
                      href={`/deals/${d.id}`}
                      footer={
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-3">
                            <Reactions deal={d} />
                            <p className="text-sm text-zinc-500">
                              Shared by {d.ownerName ?? "a member"}
                              {d.note && <span className="text-zinc-700 dark:text-zinc-300">: “{d.note}”</span>}
                            </p>
                          </div>
                          {can.deleteItem(d, user.id, role) && (
                            <ActionForm action={deleteDeal} hidden={{ id: d.id }} confirm="Remove this fare from the group?">
                              <Submit variant="danger">Remove</Submit>
                            </ActionForm>
                          )}
                        </div>
                      }
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="Nothing shortlisted yet" action={{ href: "/", label: "Search fares" }}>
                Run a search and choose “Share to {group.name}” on any fare.
              </EmptyState>
            )}
          </section>

          <section aria-labelledby="gq">
            <h2 id="gq" className="mb-3 text-lg font-semibold">
              Group searches
            </h2>
            {group.searches.length ? (
              <ul className="grid gap-2">
                {group.searches.map((s) => (
                  <li key={s.id}>
                    <Card className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <p className="font-medium">{s.name}</p>
                        <p className="truncate text-sm text-zinc-500">{describeSearch(s.params)}</p>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <Link href={`/search?${searchToParams(s.params)}`} className={btn.secondary}>
                          Run
                        </Link>
                        {can.deleteItem(s, user.id, role) && (
                          <ActionForm action={deleteSearch} hidden={{ id: s.id }}>
                            <Submit variant="danger">Delete</Submit>
                          </ActionForm>
                        )}
                      </div>
                    </Card>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No shared searches">Save a search to this group from a results page.</EmptyState>
            )}
          </section>
        </div>

        <aside className="grid content-start gap-4">
          {group.inviteCode && (
            <Card>
              <h2 className="font-semibold">Invite friends</h2>
              <p className="mt-1 text-sm text-zinc-500">Anyone with this code can join as a member. Rotate it to revoke old links.</p>
              <p className="mt-3 select-all break-all rounded-xl bg-zinc-100 px-3 py-2 font-mono text-sm dark:bg-zinc-800">{group.inviteCode}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <CopyLinkButton path={`/groups/join?code=${encodeURIComponent(group.inviteCode)}`} />
                <ActionForm action={rotateInvite} hidden={{ groupId: group.id }} confirm="Create a new code? The current code and links will stop working.">
                  <Submit variant="ghost">New code</Submit>
                </ActionForm>
              </div>
            </Card>
          )}

          <Card>
            <h2 className="font-semibold">Members</h2>
            <ul className="mt-2 divide-y divide-zinc-100 dark:divide-zinc-800">
              {group.members.map((m) => {
                const self = m.userId === user.id;
                return (
                  <li key={m.userId} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span className="font-medium">
                      {m.displayName}
                      {self && <span className="text-zinc-500"> (you)</span>}
                    </span>
                    <span className="flex items-center gap-1">
                      {can.changeRoles(role) && m.role !== "owner" ? (
                        <ActionForm action={setMemberRole} hidden={{ groupId: group.id, userId: m.userId, role: m.role === "admin" ? "member" : "admin" }}>
                          <button className={btn.ghost} title={m.role === "admin" ? "Make member" : "Make admin"}>
                            <Badge tone={m.role === "admin" ? "blue" : "neutral"}>{m.role}</Badge>
                            <span className="sr-only">{m.role === "admin" ? "Change to member" : "Promote to admin"}</span>
                          </button>
                        </ActionForm>
                      ) : (
                        <Badge tone={m.role === "owner" ? "accent" : m.role === "admin" ? "blue" : "neutral"}>{m.role}</Badge>
                      )}
                      {can.removeMember(role, m.role, self) && (
                        <ActionForm
                          action={removeMember}
                          hidden={{ groupId: group.id, userId: m.userId }}
                          confirm={self ? "Leave this group? You'll need a new invite to rejoin." : `Remove ${m.displayName} from the group?`}
                        >
                          <Submit variant="danger">{self ? "Leave" : "Remove"}</Submit>
                        </ActionForm>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
            {can.changeRoles(role) && <p className="mt-2 text-xs text-zinc-500">Tap a role badge to toggle admin. Admins can invite and moderate.</p>}
          </Card>
        </aside>
      </div>
    </div>
  );
}

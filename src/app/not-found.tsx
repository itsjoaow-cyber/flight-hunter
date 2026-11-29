import Link from "next/link";
import { btn } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h1 className="text-2xl font-semibold">Not found</h1>
      <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">This page doesn&apos;t exist, or you don&apos;t have access to it.</p>
      <Link href="/" className={`${btn.primary} mt-6`}>
        Back to search
      </Link>
    </div>
  );
}

"use client";

import { BookingCheckView } from "@/components/airline-check";
import type { BookingCheck } from "@/lib/providers/serpapi";

export function Preview({ check, expired }: { check: BookingCheck; expired: boolean }) {
  return <BookingCheckView c={check} expired={expired} expiresAt={check.expiresAt} onExpired={() => {}} />;
}

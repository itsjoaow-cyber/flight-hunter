/** Runs once when a server instance starts: refuse to serve with a production misconfiguration rather than failing per request. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  const { secretProblem } = await import("@/lib/auth/sign");
  const problem = secretProblem();
  if (problem) {
    console.error(`[startup] ${problem}. See .env.example.`);
    throw new Error(problem);
  }
}

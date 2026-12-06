/**
 * Server values the pipeline reads. Every one is optional: without it the feature it
 * guards switches itself off and logs why, so `pnpm dev`, tests and a first deploy all work
 * with no secrets at all. Set real values with `void secret put <NAME>`; never commit them.
 * AGENTS.md ("The pipeline") says which piece needs which.
 */
import { boolean, defineEnv, string } from "void/env";

export default defineEnv({
  /** Bearer token the aligner's GitHub Action sends with its timings (PUT /api/timings/...). */
  ALIGNER_TOKEN: string().optional(),
  /** Fine-grained GitHub token with Actions: write on the repo, to start align.yml. */
  GITHUB_DISPATCH_TOKEN: string().optional(),
  /** "owner/name" of the repo whose align.yml the poll starts. */
  GITHUB_REPOSITORY: string().optional(),
  /**
   * Salt for the hashed client networks in rate-limit keys, so a stored key can't be matched
   * to an address by hashing every IPv4 address. Without it the hashes are unsalted.
   */
  IP_HASH_SALT: string().optional(),
  /** Only needed if "enhanced push security" is turned on for the Expo project. */
  EXPO_ACCESS_TOKEN: string().optional(),
  /**
   * Log pushes instead of sending them. On unless set to false, so a dev server with test
   * devices can never reach exp.host; production sets PUSH_DRY_RUN=false.
   */
  PUSH_DRY_RUN: boolean().default(true),
});

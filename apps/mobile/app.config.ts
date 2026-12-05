import { existsSync } from "node:fs";
import type { ConfigContext, ExpoConfig } from "expo/config";

// Everything static is in app.json. This only adds Android's Firebase file, which push alerts need:
// the repo is public, so the file is kept in EAS (GOOGLE_SERVICES_JSON holds its path during a build).
// A local checkout without it still builds, with no push on Android; an EAS Android build stops.
const googleServicesFile = process.env.GOOGLE_SERVICES_JSON ?? "./google-services.json";

// An EAS build without it would still succeed, and no Android phone could turn alerts on.
if (
  process.env.EAS_BUILD &&
  process.env.EAS_BUILD_PLATFORM === "android" &&
  !existsSync(googleServicesFile)
)
  throw new Error(`GOOGLE_SERVICES_JSON is not set in this EAS environment: Android push needs it`);

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...(config as ExpoConfig),
  android: {
    ...config.android,
    ...(existsSync(googleServicesFile) && { googleServicesFile }),
  },
});

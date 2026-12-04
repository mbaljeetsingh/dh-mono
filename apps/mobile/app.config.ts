import { existsSync } from "node:fs";
import type { ConfigContext, ExpoConfig } from "expo/config";

// Everything static is in app.json. This only adds Android's Firebase file, which push alerts need:
// the repo is public, so the file is kept in EAS (GOOGLE_SERVICES_JSON holds its path during a build).
// A checkout without it still builds, with no push on Android.
const googleServicesFile = process.env.GOOGLE_SERVICES_JSON ?? "./google-services.json";

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...(config as ExpoConfig),
  android: {
    ...config.android,
    ...(existsSync(googleServicesFile) && { googleServicesFile }),
  },
});

/** Register or update (PUT) and unregister (DELETE) a device for push alerts. See src/pipeline/devices.ts. */
import { createFileRoute } from "@tanstack/react-router";

import { handleDevices } from "@/pipeline/devices";

export const Route = createFileRoute("/api/devices")({
  server: {
    handlers: {
      PUT: ({ request }) => handleDevices(request),
      DELETE: ({ request }) => handleDevices(request),
    },
  },
});

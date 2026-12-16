// Bundles the worker and realtime services into dist/*.cjs for the runtime image (migrate.cjs is bundled in the
// Dockerfile). `pg` and `socket.io` stay outside the bundles: OpenTelemetry instruments them as Node.js loads them,
// which does not work on bundled code. Some OpenTelemetry packages read import.meta.url, which does not exist in CJS.
import { build } from "esbuild";

const common = {
  bundle: true,
  platform: "node",
  format: "cjs",
  banner: { js: 'const __importMetaUrl = require("node:url").pathToFileURL(__filename).href;' },
  define: { "import.meta.url": "__importMetaUrl" },
};

await build({ ...common, entryPoints: ["worker.ts"], outfile: "dist/worker.cjs", external: ["pg", "pg-native"] });
await build({
  ...common,
  entryPoints: ["realtime.ts"],
  outfile: "dist/realtime.cjs",
  external: ["pg", "pg-native", "socket.io"],
});

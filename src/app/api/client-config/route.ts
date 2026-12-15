// Settings the browser needs, read at request time so that they come from the environment of the running
// container, not of the build. Holds nothing secret: the Faro collector URL is public by design.
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json(
    { faroUrl: process.env.FARO_URL || null, appName: process.env.FARO_APP_NAME || "app" },
    { headers: { "Cache-Control": "public, max-age=300" } },
  );
}

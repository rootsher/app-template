export default function setup() {
  if (!process.env.DATABASE_URL) {
    throw new Error(
      "DATABASE_URL is not set. Tests run against a real Postgres, e.g. " +
        "`docker compose -f compose.dev.yaml up -d` and `export DATABASE_URL=postgres://app:app@127.0.0.1:5432/app`.",
    );
  }
}

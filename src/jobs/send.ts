import { getProducer } from "./boss";

// How app code adds a job: through the producer, which only sends (no workers, no schedules). Nothing in the
// template calls it from a page; an app does so from its own server code, never from a public endpoint without a
// login or a limit. socketId, when given, is the realtime connection to tell when the job is done.
export async function sendExampleJob(socketId?: string): Promise<string | null> {
  const boss = await getProducer();
  return boss.send("example", socketId ? { socketId } : {});
}

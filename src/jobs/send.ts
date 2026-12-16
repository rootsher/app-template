import { getProducer } from "./boss";

// Adds a job to the "example" queue. Returns the job id.
export async function sendExampleJob(socketId: string): Promise<string | null> {
  const boss = await getProducer();
  return boss.send("example", { socketId });
}

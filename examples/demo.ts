/**
 * Scripted conversation through the command router.
 * Offline by default (in-memory store, local model). Pass --cloud to use .env.
 *
 *   bun run demo
 *   bun run demo -- --cloud
 */

import { describeRuntime } from "../src/agent.js";
import { createAgent } from "../src/runtime.js";
import type { ReflectConfig } from "../src/types/index.js";
import { loadConfig } from "../src/utils/config.js";

const INPUTS = [
  "Finally shipped the auth flow after 3 days of debugging. Feels great.",
  "I keep putting off the docs. Need to figure out why.",
  "Had an idea: what if we used websockets instead of polling for live updates?",
  "Grateful for the team standup today. Everyone was supportive.",
  "Frustrated that the CI pipeline keeps failing on the same flaky test.",
  "Decided to switch the new service from REST to a smaller internal API.",
  "Learned that 768-dimensional embeddings are enough to find paraphrases.",
  "reflect",
  "mood",
  "search auth",
  "streak",
  "tags",
  "week",
  "help",
];

async function demo() {
  const cloud = process.argv.includes("--cloud");
  const loaded = loadConfig({ requireSecrets: cloud, requireDatabase: cloud });
  const config: ReflectConfig = cloud
    ? loaded
    : { ...loaded, groqApiKey: "", geminiApiKey: "", databaseUrl: "" };
  const sender = cloud ? "demo" : "local";

  console.log(`\n--- HindSight demo (${cloud ? "cloud" : "offline"}) ---`);
  console.log(describeRuntime(config));
  console.log("");

  const agent = await createAgent(config);
  for (const input of INPUTS) {
    console.log(`> ${input}`);
    const reply = await agent.processText(input, sender);
    console.log(`< ${reply}\n`);
  }

  await agent.getStore().close();
  console.log("--- Demo complete ---\n");
}

demo().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

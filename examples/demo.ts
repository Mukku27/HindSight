/**
 * Demo script — tests Reflect's processing pipeline without iMessage.
 * Run: bun run examples/demo.ts
 */

import { loadConfig } from "../src/utils/config.js";
import { ReflectAgent } from "../src/agent.js";

async function demo() {
  const config = loadConfig();

  // override to avoid starting the watcher
  const agent = new (class extends ReflectAgent {
    async start() {
      // no-op, we'll call processText directly
    }
  })(config);

  await agent.getStore().init();

  console.log("\n--- Reflect Demo ---\n");

  const inputs = [
    "Finally shipped the auth flow after 3 days of debugging. Feels great.",
    "I keep procrastinating on writing docs. Need to figure out why.",
    "Had an idea: what if we used websockets instead of polling for live updates?",
    "Grateful for the team standup today. Everyone was really supportive.",
    "Frustrated that the CI pipeline keeps failing on the same flaky test.",
    "Decided to switch from REST to GraphQL for the new service.",
    "Learned that Bun's SQLite is way faster than better-sqlite3 for reads.",
    "reflect",
    "mood",
    "search shipping",
    "streak",
    "tags",
    "week",
  ];

  for (const input of inputs) {
    console.log(`\n> ${input}`);
    const reply = await agent.processText(input);
    console.log(`< ${reply}\n`);
    // small delay to respect API rate limits
    await new Promise((r) => setTimeout(r, 1500));
  }

  console.log("\n--- Demo complete ---\n");
  process.exit(0);
}

demo().catch(console.error);

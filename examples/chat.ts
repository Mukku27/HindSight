/**
 * Local REPL for the journal. Uses Neon and Groq when those env vars are set,
 * and an in-memory heuristic session otherwise.
 *
 *   bun run chat
 */

import { stdin as input, stdout as output } from "node:process";
import readline from "node:readline/promises";
import { describeRuntime } from "../src/agent.js";
import { createAgent } from "../src/runtime.js";
import { loadConfig } from "../src/utils/config.js";

const SENDER = "local";

async function chat() {
  const config = loadConfig({ requireSecrets: false, requireDatabase: false });
  const agent = await createAgent(config);

  console.log("HindSight");
  console.log(describeRuntime(config));
  console.log('Type a journal entry or a command. "exit" quits.\n');

  if (!input.isTTY) {
    const chunks: Buffer[] = [];
    for await (const chunk of input) chunks.push(Buffer.from(chunk));
    const text = Buffer.concat(chunks).toString("utf8");
    for (const line of text.split("\n")) {
      if (!line.trim()) continue;
      console.log(`> ${line}`);
      console.log(await agent.processText(line, SENDER));
      console.log("");
    }
    await agent.getStore().close();
    return;
  }

  const rl = readline.createInterface({ input, output });
  try {
    while (true) {
      const line = await rl.question("> ");
      const trimmed = line.trim();
      if (!trimmed) continue;
      if (trimmed === "exit" || trimmed === "quit") break;
      console.log(await agent.processText(trimmed, SENDER));
      console.log("");
    }
  } finally {
    rl.close();
    await agent.getStore().close();
  }
}

chat().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

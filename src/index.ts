import { loadConfig } from "./utils/config.js";
import { createAgent } from "./runtime.js";
import { IMessageTransport } from "./messaging/imessage.js";
import { redactSecrets } from "./utils/redact.js";

const config = loadConfig();

try {
  const agent = await createAgent(config);
  const transport = new IMessageTransport(config);
  await agent.start(transport);
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  console.error(
    "Fatal error:",
    redactSecrets(message, [config.databaseUrl, config.groqApiKey, config.geminiApiKey]),
  );
  process.exit(1);
}

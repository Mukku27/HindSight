import { loadConfig } from "./utils/config.js";
import { ReflectAgent } from "./agent.js";

const config = loadConfig();
const agent = new ReflectAgent(config);

agent.start().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});

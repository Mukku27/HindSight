const COLORS = {
  reset: "\x1b[0m",
  dim: "\x1b[2m",
  cyan: "\x1b[36m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  red: "\x1b[31m",
  magenta: "\x1b[35m",
} as const;

function ts(): string {
  return new Date().toLocaleTimeString("en-US", { hour12: false });
}

export const log = {
  info: (msg: string) =>
    console.log(
      `${COLORS.dim}${ts()}${COLORS.reset} ${COLORS.cyan}[hindsight]${COLORS.reset} ${msg}`,
    ),

  success: (msg: string) =>
    console.log(
      `${COLORS.dim}${ts()}${COLORS.reset} ${COLORS.green}[hindsight]${COLORS.reset} ${msg}`,
    ),

  warn: (msg: string) =>
    console.log(
      `${COLORS.dim}${ts()}${COLORS.reset} ${COLORS.yellow}[hindsight]${COLORS.reset} ${msg}`,
    ),

  error: (msg: string) =>
    console.error(
      `${COLORS.dim}${ts()}${COLORS.reset} ${COLORS.red}[hindsight]${COLORS.reset} ${msg}`,
    ),

  debug: (msg: string, enabled: boolean) => {
    if (enabled) {
      console.log(`${COLORS.dim}${ts()} [debug]${COLORS.reset} ${msg}`);
    }
  },

  incoming: (sender: string, text: string) =>
    console.log(
      `${COLORS.dim}${ts()}${COLORS.reset} ${COLORS.magenta}[incoming]${COLORS.reset} ${sender}: ${text}`,
    ),
};

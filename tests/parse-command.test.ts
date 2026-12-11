import { describe, expect, test } from "bun:test";
import { parseCommand } from "../src/commands/index.js";

describe("parseCommand", () => {
  test("treats prose as a journal entry", () => {
    expect(parseCommand("Shipped the auth flow")).toEqual({
      name: "log",
      args: "Shipped the auth flow",
    });
  });

  test("maps shortcuts and keeps search case", () => {
    expect(parseCommand("r")).toEqual({ name: "reflect", args: "" });
    expect(parseCommand("SEARCH Shipping")).toEqual({ name: "search", args: "Shipping" });
    expect(parseCommand("?")).toEqual({ name: "help", args: "" });
  });
});

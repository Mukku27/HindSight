import { describe, expect, test } from "bun:test";
import { clampReply } from "../src/utils/text.js";
import { testAgent } from "./helpers.js";

describe("ReflectAgent", () => {
  test("logs, isolates senders, and answers help", async () => {
    const agent = await testAgent();
    const reply = await agent.processText("Shipped the onboarding flow today", "alice");
    expect(reply).toContain("Logged as win");

    const other = await agent.processText("streak", "bob");
    expect(other).toContain("No entries yet");

    const own = await agent.processText("streak", "alice");
    expect(own).toContain("1 total");

    expect(await agent.processText("help", "alice")).toContain("reflect");
    expect(await agent.processText("yo", "alice")).toContain("Too short");
  });

  test("searches one sender and ignores another", async () => {
    const embedder = {
      model: "test",
      async embed(text: string) {
        const vector = [0, 0];
        const lowered = text.toLowerCase();
        if (lowered.includes("auth")) vector[0] = 1;
        if (lowered.includes("river")) vector[1] = 1;
        return vector;
      },
    };
    const agent = await testAgent({}, embedder);
    await agent.processText("Shipped the auth flow after a long debug", "alice");
    await agent.processText("Quiet morning walk by the river", "bob");

    const found = await agent.processText("search auth", "alice");
    expect(found.toLowerCase()).toContain("auth");

    const missed = await agent.processText("search auth", "bob");
    expect(missed).toContain("Nothing found");
  });

  test("ignores duplicate, group, and foreign messages", async () => {
    const agent = await testAgent({ watcherPhone: "+15551234500" });
    const first = await agent.handleInbound({
      id: "m1",
      sender: "+1 (555) 123-4500",
      text: "help",
      isFromMe: false,
      isReaction: false,
      isGroupChat: false,
    });
    const duplicate = await agent.handleInbound({
      id: "m1",
      sender: "+15551234500",
      text: "help",
      isFromMe: false,
      isReaction: false,
      isGroupChat: false,
    });
    const group = await agent.handleInbound({
      id: "m2",
      sender: "+15551234500",
      text: "hello from the group",
      isFromMe: false,
      isReaction: false,
      isGroupChat: true,
    });
    const stranger = await agent.handleInbound({
      id: "m3",
      sender: "+15550000000",
      text: "hello",
      isFromMe: false,
      isReaction: false,
      isGroupChat: false,
    });

    expect(first).toContain("Reflect");
    expect(duplicate).toBeNull();
    expect(group).toBeNull();
    expect(stranger).toBeNull();
    expect(await agent.getStore().count()).toBe(0);
  });

  test("mentions an earlier entry when the new one is very similar", async () => {
    const embedder = {
      model: "test",
      async embed(text: string) {
        return text.toLowerCase().includes("auth") ? [1, 0] : [0, 1];
      },
    };
    const agent = await testAgent({}, embedder);
    await agent.processText("Shipped the auth flow after a long debug", "alice");
    const related = await agent.processText("Shipped the auth flow again this morning", "alice");
    const unrelated = await agent.processText("Quiet morning walk by the river", "alice");

    expect(related).toContain("Related to");
    expect(related).toContain("auth flow");
    expect(unrelated).not.toContain("Related to");
  });

  test("orders entries that share a timestamp by insert order", async () => {
    const agent = await testAgent();
    const now = Date.now();
    const store = agent.getStore();
    await store.insert({
      sender: "local",
      text: "first",
      timestamp: now,
      date_str: "today",
      category: "general",
      sentiment: "neutral",
      tags: [],
    });
    await store.insert({
      sender: "local",
      text: "second",
      timestamp: now,
      date_str: "today",
      category: "general",
      sentiment: "neutral",
      tags: [],
    });
    const recent = await store.getRecent("local", 2);
    expect(recent[0]?.text).toBe("second");
    expect(recent[1]?.text).toBe("first");
  });

  test("clamps long replies", () => {
    expect(clampReply("ok", 10)).toBe("ok");
    expect(clampReply("abcdefghij", 5)).toBe("abcd…");
  });
});

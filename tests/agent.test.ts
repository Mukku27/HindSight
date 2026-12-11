import { describe, expect, test } from "bun:test";
import { ReflectAgent } from "../src/agent.js";
import { handleSearch } from "../src/commands/search.js";
import { HeuristicModel } from "../src/llm/heuristic.js";
import type { TextModel } from "../src/llm/types.js";
import { MemoryStore } from "../src/memory/memory-store.js";
import { Retrieval } from "../src/memory/retrieval.js";
import { clampReply } from "../src/utils/text.js";
import { testAgent, testConfig } from "./helpers.js";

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

    expect(first).toContain("HindSight");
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

  test("keeps the logged entry when related-entry lookup fails", async () => {
    const config = testConfig();
    const store = new MemoryStore();
    await store.init();
    const embedder = {
      model: "test",
      async embed() {
        return [1, 0];
      },
    };
    const retrieval = new Retrieval(store, embedder, false);
    retrieval.findRelated = async () => {
      throw new Error("transient db error");
    };
    const agent = new ReflectAgent({
      config,
      store,
      llm: new HeuristicModel(),
      embedder,
      retrieval,
    });

    const reply = await agent.processText("Shipped the retry fix today", "alice");
    expect(reply).toContain("Logged as win");
    expect(await store.count("alice")).toBe(1);
  });

  test("computes search timespan from min and max timestamps regardless of relevance order", async () => {
    const store = new MemoryStore();
    await store.init();
    const day = 86_400_000;
    const now = Date.now();
    const embedder = {
      model: "test",
      async embed(text: string) {
        if (text.includes("exact")) return [1, 0];
        if (text.includes("mid")) return [0.9, 0.4];
        return [0.7, 0.7];
      },
    };

    await store.insert({
      sender: "alice",
      text: "mid relevance note from 10 days ago",
      timestamp: now - 10 * day,
      date_str: "earlier",
      category: "thought",
      sentiment: "neutral",
      tags: ["auth"],
      embedding: [0.9, 0.4],
      embeddingModel: "test",
    });
    await store.insert({
      sender: "alice",
      text: "exact match note from 4 days ago",
      timestamp: now - 4 * day,
      date_str: "middle",
      category: "win",
      sentiment: "positive",
      tags: ["auth"],
      embedding: [1, 0],
      embeddingModel: "test",
    });
    await store.insert({
      sender: "alice",
      text: "older relevance match from today",
      timestamp: now,
      date_str: "today",
      category: "thought",
      sentiment: "neutral",
      tags: ["auth"],
      embedding: [0.7, 0.7],
      embeddingModel: "test",
    });

    let capturedPrompt = "";
    const spyModel: TextModel = {
      async complete(_system, user) {
        capturedPrompt = user;
        return "summary";
      },
      async completeJSON(_system, _user, fallback) {
        return fallback;
      },
    };

    const retrieval = new Retrieval(store, embedder, false);
    await handleSearch("exact", "alice", retrieval, spyModel);
    expect(capturedPrompt).toContain("3 matching entries over 10 days:");
  });

  test("ignores embeddings without a matching model in MemoryStore", async () => {
    const store = new MemoryStore();
    await store.init();
    await store.insert({
      sender: "alice",
      text: "unlabeled vector",
      timestamp: Date.now(),
      date_str: "today",
      category: "thought",
      sentiment: "neutral",
      tags: [],
      embedding: [1, 0],
    });
    await store.insert({
      sender: "alice",
      text: "labeled vector",
      timestamp: Date.now(),
      date_str: "today",
      category: "thought",
      sentiment: "neutral",
      tags: [],
      embedding: [1, 0],
      embeddingModel: "model-a",
    });

    const matches = await store.searchByEmbedding("alice", [1, 0], "model-a", 5, 0.3);
    expect(matches).toHaveLength(1);
    expect(matches[0]?.entry.text).toBe("labeled vector");
  });

  test("shares one journal and activity row across phone formatting variants", async () => {
    const agent = await testAgent({ watcherPhone: "+1 (555) 123-4500", nudgeEnabled: true });
    await agent.handleInbound({
      id: "m1",
      sender: "+1 (555) 123-4500",
      text: "Shipped the onboarding flow today",
      isFromMe: false,
      isReaction: false,
      isGroupChat: false,
    });
    const streak = await agent.handleInbound({
      id: "m2",
      sender: "+15551234500",
      text: "streak",
      isFromMe: false,
      isReaction: false,
      isGroupChat: false,
    });

    expect(streak).toContain("1 total entries");
    const activity = await agent.getStore().getActivity("+15551234500");
    expect(activity).not.toBeNull();
  });
});

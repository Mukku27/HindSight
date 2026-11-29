import { IMessageSDK, type Message } from "@photon-ai/imessage-kit";
import type { ReflectConfig } from "../types/index.js";
import type { InboundMessage, Messenger, WatchEvents } from "./types.js";

export class IMessageTransport implements Messenger {
  private sdk: IMessageSDK | null = null;

  constructor(private config: ReflectConfig) {}

  async start(events: WatchEvents): Promise<void> {
    this.sdk = new IMessageSDK({
      debug: this.config.debug,
      watcher: {
        pollInterval: this.config.pollInterval,
        excludeOwnMessages: true,
      },
    });

    await this.sdk.startWatching({
      onMessage: async (message: Message) => {
        await events.onMessage(toInbound(message));
      },
      onError: (error) => {
        events.onError(error);
      },
    });
  }

  async send(to: string, text: string): Promise<void> {
    if (!this.sdk) throw new Error("iMessage transport is not started.");
    await this.sdk.send(to, text);
  }

  stop(): void {
    this.sdk?.stopWatching();
  }

  async close(): Promise<void> {
    await this.sdk?.close();
    this.sdk = null;
  }
}

function toInbound(message: Message): InboundMessage {
  return {
    id: message.id,
    sender: message.sender,
    text: message.text,
    isFromMe: message.isFromMe,
    isReaction: message.isReaction,
    isGroupChat: message.isGroupChat,
  };
}

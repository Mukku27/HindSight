export interface InboundMessage {
  id: string;
  sender: string;
  text: string | null;
  isFromMe: boolean;
  isReaction: boolean;
  isGroupChat: boolean;
}

export interface WatchEvents {
  onMessage: (message: InboundMessage) => Promise<void>;
  onError: (error: Error) => void;
}

export interface Messenger {
  send(to: string, text: string): Promise<void>;
  start(events: WatchEvents): Promise<void>;
  stop(): void;
  close(): Promise<void>;
}

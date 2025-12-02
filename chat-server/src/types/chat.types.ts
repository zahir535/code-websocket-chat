import { WebSocket } from 'uWebSockets.js';

export enum MessageType {
  CHAT = 'chat',
  JOIN = 'join',
  LEAVE = 'leave',
  SYSTEM = 'system',
  PRIVATE = 'private',
  TYPING = 'typing',
}

export interface ChatMessage {
  type: MessageType;
  content: string;
  sender: string;
  timestamp: number;
  recipientId?: string;
}

export interface ClientData {
  id: string;
  username: string;
  joinedAt: number;
  lastMessageTime: number;
  messageCount: number;
}

export interface WebSocketWithData extends WebSocket<ClientData> {
  getUserData(): ClientData;
}

export interface ParsedMessage {
  valid: boolean;
  message?: ChatMessage;
  error?: string;
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfter?: number;
  messagesRemaining?: number;
}

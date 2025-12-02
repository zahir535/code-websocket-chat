import { RateLimitResult } from '../types/chat.types';

export interface RateLimiterConfig {
  maxMessages: number;
  windowMs: number;
}

export class RateLimiter {
  private config: RateLimiterConfig;
  private clientMessages: Map<string, number[]>;

  constructor(config: RateLimiterConfig = { maxMessages: 10, windowMs: 60000 }) {
    this.config = config;
    this.clientMessages = new Map();
  }

  checkRateLimit(clientId: string): RateLimitResult {
    const now = Date.now();
    const windowStart = now - this.config.windowMs;

    let messageTimes = this.clientMessages.get(clientId) || [];
    messageTimes = messageTimes.filter(time => time > windowStart);

    if (messageTimes.length >= this.config.maxMessages) {
      const oldestMessage = messageTimes[0];
      const retryAfter = Math.ceil((oldestMessage + this.config.windowMs - now) / 1000);

      return {
        allowed: false,
        retryAfter,
        messagesRemaining: 0,
      };
    }

    messageTimes.push(now);
    this.clientMessages.set(clientId, messageTimes);

    return {
      allowed: true,
      messagesRemaining: this.config.maxMessages - messageTimes.length,
    };
  }

  resetClient(clientId: string): void {
    this.clientMessages.delete(clientId);
  }

  cleanup(): void {
    const now = Date.now();
    const windowStart = now - this.config.windowMs;

    for (const [clientId, messageTimes] of this.clientMessages.entries()) {
      const recentMessages = messageTimes.filter(time => time > windowStart);

      if (recentMessages.length === 0) {
        this.clientMessages.delete(clientId);
      } else {
        this.clientMessages.set(clientId, recentMessages);
      }
    }
  }
}

import { ChatMessage, MessageType, ParsedMessage } from "../types/chat.types";

export class MessageParser {
  private static readonly MAX_MESSAGE_LENGTH = 1000;
  private static readonly MAX_USERNAME_LENGTH = 50;

  static parseMessage(rawMessage: string): ParsedMessage {
    try {
      const parsed = JSON.parse(rawMessage);

      if (!this.isValidMessageType(parsed.type)) {
        return {
          valid: false,
          error: "Invalid message type",
        };
      }

      if (typeof parsed.content !== "string") {
        return {
          valid: false,
          error: "Message content must be a string",
        };
      }

      if (parsed.content.length > this.MAX_MESSAGE_LENGTH) {
        return {
          valid: false,
          error: `Message exceeds maximum length of ${this.MAX_MESSAGE_LENGTH} characters`,
        };
      }

      if (parsed.content.trim().length === 0) {
        return {
          valid: false,
          error: "Message content cannot be empty",
        };
      }

      if (
        typeof parsed.sender !== "string" ||
        parsed.sender.trim().length === 0
      ) {
        return {
          valid: false,
          error: "Sender must be a valid string",
        };
      }

      if (parsed.sender.length > this.MAX_USERNAME_LENGTH) {
        return {
          valid: false,
          error: `Username exceeds maximum length of ${this.MAX_USERNAME_LENGTH} characters`,
        };
      }

      const sanitizedContent = this.sanitizeContent(parsed.content);

      const message: ChatMessage = {
        type: parsed.type,
        content: sanitizedContent,
        sender: this.sanitizeUsername(parsed.sender),
        timestamp: Date.now(),
        recipientId: parsed.recipientId,
      };

      if (message.type === MessageType.PRIVATE && !message.recipientId) {
        return {
          valid: false,
          error: "Private messages must include a recipientId",
        };
      }

      return {
        valid: true,
        message,
      };
    } catch (error) {
      return {
        valid: false,
        error: "Invalid JSON format",
      };
    }
  }

  private static isValidMessageType(type: string): type is MessageType {
    return Object.values(MessageType).includes(type as MessageType);
  }

  private static sanitizeContent(content: string): string {
    return content
      .trim()
      .replace(/[\u0000-\u001F\u007F-\u009F]/g, "")
      .substring(0, this.MAX_MESSAGE_LENGTH);
  }

  private static sanitizeUsername(username: string): string {
    return username
      .trim()
      .replace(/[\u0000-\u001F\u007F-\u009F]/g, "")
      .substring(0, this.MAX_USERNAME_LENGTH);
  }

  static createSystemMessage(
    content: string,
    sender: string = "System"
  ): ChatMessage {
    return {
      type: MessageType.SYSTEM,
      content: this.sanitizeContent(content),
      sender,
      timestamp: Date.now(),
    };
  }

  static serializeMessage(message: ChatMessage): string {
    return JSON.stringify(message);
  }
}

import { WebSocket } from "uWebSockets.js";
import { ClientData, ChatMessage, MessageType } from "../types/chat.types";
import { MessageParser } from "../utils/messageParser";

export class ClientManager {
  private clients: Map<string, WebSocket<ClientData>>;

  constructor() {
    this.clients = new Map();
  }

  addClient(
    clientId: string,
    ws: WebSocket<ClientData>,
    username: string
  ): void {
    this.clients.set(clientId, ws);
    console.log(`Client added: ${clientId} (${username})`);
  }

  removeClient(clientId: string): void {
    const removed = this.clients.delete(clientId);
    if (removed) {
      console.log(`Client removed: ${clientId}`);
    }
  }

  getClient(clientId: string): WebSocket<ClientData> | undefined {
    return this.clients.get(clientId);
  }

  hasClient(clientId: string): boolean {
    return this.clients.has(clientId);
  }

  getClientCount(): number {
    return this.clients.size;
  }

  getAllClientIds(): string[] {
    return Array.from(this.clients.keys());
  }

  getAllClients(): Array<{ id: string; username: string; joinedAt: number }> {
    const clientList: Array<{
      id: string;
      username: string;
      joinedAt: number;
    }> = [];

    this.clients.forEach((ws, id) => {
      const userData = ws.getUserData();
      clientList.push({
        id: userData.id,
        username: userData.username,
        joinedAt: userData.joinedAt,
      });
    });

    return clientList;
  }

  sendToClient(clientId: string, message: ChatMessage): boolean {
    const client = this.clients.get(clientId);

    if (!client) {
      console.warn(`Client not found: ${clientId}`);
      return false;
    }

    try {
      const serialized = MessageParser.serializeMessage(message);
      client.send(serialized);
      return true;
    } catch (error) {
      console.error(`Error sending message to client ${clientId}:`, error);
      return false;
    }
  }

  broadcast(message: ChatMessage, excludeClientId?: string): number {
    let sentCount = 0;
    const serialized = MessageParser.serializeMessage(message);
    const failedClients: string[] = [];

    this.clients.forEach((ws, clientId) => {
      if (excludeClientId && clientId === excludeClientId) {
        return;
      }

      try {
        ws.send(serialized);
        sentCount++;
      } catch (error) {
        console.error(`Error broadcasting to client ${clientId}:`, error);
        failedClients.push(clientId);
      }
    });

    // Clean up failed clients (they're likely closed)
    failedClients.forEach((clientId) => {
      this.clients.delete(clientId);
      console.log(`Removed stale client: ${clientId}`);
    });

    return sentCount;
  }

  broadcastSystemMessage(content: string, excludeClientId?: string): number {
    const systemMessage = MessageParser.createSystemMessage(content);
    return this.broadcast(systemMessage, excludeClientId);
  }

  broadcastUserJoin(username: string, clientId: string): void {
    const message = MessageParser.createSystemMessage(
      `${username} has joined the chat`
    );
    this.broadcast(message, clientId);
  }

  broadcastUserLeave(username: string): void {
    const message = MessageParser.createSystemMessage(
      `${username} has left the chat`
    );
    this.broadcast(message);
  }

  sendClientList(clientId: string): void {
    const clientList = this.getAllClients();
    const message: ChatMessage = {
      type: MessageType.SYSTEM,
      content: JSON.stringify({ clients: clientList }),
      sender: "System",
      timestamp: Date.now(),
    };

    this.sendToClient(clientId, message);
  }
}

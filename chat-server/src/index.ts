import { App, HttpResponse, HttpRequest } from "uWebSockets.js";
import { v4 as uuidv4 } from "uuid";
import { ClientData, MessageType } from "./types/chat.types";
import { MessageParser } from "./utils/messageParser";
import { RateLimiter } from "./utils/rateLimiter";
import { ClientManager } from "./services/clientManager";

const PORT = process.env.PORT ? parseInt(process.env.PORT) : 9001;
const RATE_LIMIT_MAX_MESSAGES = 10;
const RATE_LIMIT_WINDOW_MS = 60000;

const clientManager = new ClientManager();
const rateLimiter = new RateLimiter({
  maxMessages: RATE_LIMIT_MAX_MESSAGES,
  windowMs: RATE_LIMIT_WINDOW_MS,
});

setInterval(() => {
  rateLimiter.cleanup();
}, 60000);

const app = App();

app.ws("/*", {
  compression: 1,
  maxPayloadLength: 16 * 1024,
  idleTimeout: 120,

  upgrade: (res: HttpResponse, req: HttpRequest, context) => {
    const url = req.getUrl();
    const query = req.getQuery();
    const secWebSocketKey = req.getHeader("sec-websocket-key");
    const secWebSocketProtocol = req.getHeader("sec-websocket-protocol");
    const secWebSocketExtensions = req.getHeader("sec-websocket-extensions");

    const params = new URLSearchParams(query);
    const username = params.get("username") || `User_${Date.now()}`;

    res.upgrade(
      {
        url,
        username,
      },
      secWebSocketKey,
      secWebSocketProtocol,
      secWebSocketExtensions,
      context
    );
  },

  // run when a client connected to the websocket
  open: (ws) => {
    const userData = ws.getUserData() as ClientData & { username: string };
    const clientId = uuidv4();

    const clientData: ClientData = {
      id: clientId,
      username: userData.username,
      joinedAt: Date.now(),
      lastMessageTime: 0,
      messageCount: 0,
    };

    Object.assign(userData, clientData);

    clientManager.addClient(clientId, ws as any, clientData.username);

    const welcomeMessage = MessageParser.createSystemMessage(
      `Welcome to the chat, ${clientData.username}!`
    );
    clientManager.sendToClient(clientId, welcomeMessage);

    clientManager.broadcastUserJoin(clientData.username, clientId);

    clientManager.sendClientList(clientId);

    console.log(`Client connected: ${clientId} (${clientData.username})`);
  },

  message: (ws, message, isBinary) => {
    const userData = ws.getUserData() as ClientData;

    const rateLimit = rateLimiter.checkRateLimit(userData.id);
    if (!rateLimit.allowed) {
      const errorMessage = MessageParser.createSystemMessage(
        `Rate limit exceeded. Please wait ${rateLimit.retryAfter} seconds before sending more messages.`
      );
      clientManager.sendToClient(userData.id, errorMessage);
      return;
    }

    const decoder = new TextDecoder();
    const messageString = isBinary
      ? decoder.decode(message)
      : decoder.decode(message);

    const parsed = MessageParser.parseMessage(messageString);

    if (!parsed.valid || !parsed.message) {
      const errorMessage = MessageParser.createSystemMessage(
        `Error: ${parsed.error || "Invalid message format"}`
      );
      clientManager.sendToClient(userData.id, errorMessage);
      return;
    }

    const chatMessage = parsed.message;
    chatMessage.sender = userData.username;
    chatMessage.timestamp = Date.now();

    userData.lastMessageTime = Date.now();
    userData.messageCount++;

    switch (chatMessage.type) {
      case MessageType.CHAT:
        clientManager.broadcast(chatMessage);
        console.log(`[CHAT] ${chatMessage.sender}: ${chatMessage.content}`);
        break;

      case MessageType.PRIVATE:
        if (chatMessage.recipientId) {
          const sent = clientManager.sendToClient(
            chatMessage.recipientId,
            chatMessage
          );
          if (sent) {
            clientManager.sendToClient(userData.id, chatMessage);
            console.log(
              `[PRIVATE] ${chatMessage.sender} -> ${chatMessage.recipientId}`
            );
          } else {
            const errorMessage = MessageParser.createSystemMessage(
              "Recipient not found or offline"
            );
            clientManager.sendToClient(userData.id, errorMessage);
          }
        }
        break;

      case MessageType.TYPING:
        clientManager.broadcast(chatMessage, userData.id);
        break;

      default:
        const errorMessage = MessageParser.createSystemMessage(
          "Unsupported message type"
        );
        clientManager.sendToClient(userData.id, errorMessage);
    }
  },

  drain: (ws) => {
    const userData = ws.getUserData() as ClientData;
    console.log(
      `WebSocket backpressure: ${ws.getBufferedAmount()} for client ${
        userData.id
      }`
    );
  },

  /// run when a client disconnect from the websocket
  close: (ws, code) => {
    const userData = ws.getUserData() as ClientData;

    // Remove client first to avoid sending to closed connection
    clientManager.removeClient(userData.id);
    rateLimiter.resetClient(userData.id);

    // Then broadcast leave message to remaining clients
    clientManager.broadcastUserLeave(userData.username);

    console.log(
      `Client disconnected: ${userData.id} (${userData.username}) - Code: ${code}`
    );
  },
});

// normal http to use clientManager class
app.get("/health", (res) => {
  res.writeHeader("Content-Type", "application/json");
  res.end(
    JSON.stringify({
      status: "ok",
      clients: clientManager.getClientCount(),
      timestamp: Date.now(),
    })
  );
});

// normal http to use clientManager class
app.get("/stats", (res) => {
  res.writeHeader("Content-Type", "application/json");
  res.end(
    JSON.stringify({
      connectedClients: clientManager.getClientCount(),
      clients: clientManager.getAllClients(),
      timestamp: Date.now(),
    })
  );
});

app.listen(PORT, (token) => {
  if (token) {
    console.log(`WebSocket server listening on port ${PORT}`);
    console.log(`Health check available at: http://localhost:${PORT}/health`);
    console.log(`Stats available at: http://localhost:${PORT}/stats`);
  } else {
    console.error("Failed to start WebSocket server");
  }
});

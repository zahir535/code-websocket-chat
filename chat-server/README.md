# WebSocket Chat Server

A high-performance WebSocket chat server built with [uWebSockets.js](https://github.com/uNetworking/uWebSockets.js), featuring rate limiting, message validation, and support for both public and private messaging.

## Features

- **High Performance**: Built on uWebSockets.js for maximum throughput and minimal latency
- **Rate Limiting**: Protects against spam with configurable message rate limits (10 messages per 60 seconds by default)
- **Message Validation**: Sanitizes and validates all incoming messages
- **Private Messaging**: Send direct messages to specific clients
- **Typing Indicators**: Broadcast typing status to other users
- **Client Management**: Track connected clients and broadcast user join/leave events
- **Health Monitoring**: HTTP endpoints for health checks and statistics

## Installation

```bash
npm install
```

## Running the Server

```bash
# Development mode with auto-reload
npm start

# Build for production
npm run build

# Type checking
npm run ts.check
```

The server will start on port `9001` by default (configurable via `PORT` environment variable).

## Server Endpoints

### WebSocket Connection

Connect to: `ws://localhost:9001/?username=YourName`

Query parameters:
- `username` (optional): Your display name. Defaults to `User_<timestamp>` if not provided.

### HTTP Endpoints

- **GET /health**: Health check endpoint
  ```json
  {
    "status": "ok",
    "clients": 5,
    "timestamp": 1234567890
  }
  ```

- **GET /stats**: Detailed server statistics
  ```json
  {
    "connectedClients": 5,
    "clients": [
      {
        "id": "uuid",
        "username": "Alice",
        "joinedAt": 1234567890
      }
    ],
    "timestamp": 1234567890
  }
  ```

## Message Protocol

All messages are JSON formatted.

### Message Types

#### 1. Chat Message (Broadcast)
Send a message to all connected clients:
```json
{
  "type": "chat",
  "content": "Hello everyone!",
  "sender": "Alice"
}
```

#### 2. Private Message
Send a direct message to a specific client:
```json
{
  "type": "private",
  "content": "Hi there!",
  "sender": "Alice",
  "recipientId": "recipient-uuid"
}
```

#### 3. Typing Indicator
Notify others that you're typing:
```json
{
  "type": "typing",
  "content": "typing...",
  "sender": "Alice"
}
```

#### 4. System Messages
Received automatically for events (read-only):
```json
{
  "type": "system",
  "content": "Alice has joined the chat",
  "sender": "System",
  "timestamp": 1234567890
}
```

### Received Message Format

All messages received from the server include:
```json
{
  "type": "chat|private|system|typing",
  "content": "message content",
  "sender": "username",
  "timestamp": 1234567890,
  "recipientId": "optional-uuid-for-private-messages"
}
```

## Client Example (JavaScript)

```javascript
// Connect to the server
const ws = new WebSocket('ws://localhost:9001/?username=Alice');

// Connection opened
ws.onopen = () => {
  console.log('Connected to chat server');

  // Send a chat message
  ws.send(JSON.stringify({
    type: 'chat',
    content: 'Hello everyone!',
    sender: 'Alice'
  }));
};

// Receive messages
ws.onmessage = (event) => {
  const message = JSON.parse(event.data);
  console.log(`[${message.type}] ${message.sender}: ${message.content}`);
};

// Send a private message
function sendPrivateMessage(recipientId, content) {
  ws.send(JSON.stringify({
    type: 'private',
    content: content,
    sender: 'Alice',
    recipientId: recipientId
  }));
}

// Send typing indicator
function sendTypingIndicator() {
  ws.send(JSON.stringify({
    type: 'typing',
    content: 'typing...',
    sender: 'Alice'
  }));
}

// Handle connection close
ws.onclose = () => {
  console.log('Disconnected from chat server');
};

// Handle errors
ws.onerror = (error) => {
  console.error('WebSocket error:', error);
};
```

## Architecture

### Project Structure

```
src/
├── index.ts                    # Main server entry point
├── types/
│   └── chat.types.ts          # TypeScript type definitions
├── utils/
│   ├── messageParser.ts       # Message validation and parsing
│   └── rateLimiter.ts         # Rate limiting implementation
└── services/
    └── clientManager.ts       # Client connection management
```

### Key Components

#### MessageParser
- Validates incoming messages
- Sanitizes content to prevent control character injection
- Enforces maximum message and username lengths
- Provides message serialization utilities

#### RateLimiter
- Sliding window rate limiting
- Configurable limits (default: 10 messages per 60 seconds)
- Per-client tracking
- Automatic cleanup of expired entries

#### ClientManager
- Tracks all connected clients
- Broadcasts messages to all or specific clients
- Manages user join/leave notifications
- Provides client listing functionality

## Configuration

Environment variables:
- `PORT`: Server port (default: 9001)

Rate limit configuration (in [src/index.ts](src/index.ts)):
```typescript
const RATE_LIMIT_MAX_MESSAGES = 10;    // Max messages
const RATE_LIMIT_WINDOW_MS = 60000;    // Time window (ms)
```

Message validation limits (in [src/utils/messageParser.ts](src/utils/messageParser.ts)):
```typescript
private static readonly MAX_MESSAGE_LENGTH = 1000;
private static readonly MAX_USERNAME_LENGTH = 50;
```

## Error Handling

The server provides helpful error messages for common issues:

- **Rate limit exceeded**: `"Rate limit exceeded. Please wait X seconds..."`
- **Invalid message format**: `"Invalid JSON format"`
- **Empty message**: `"Message content cannot be empty"`
- **Message too long**: `"Message exceeds maximum length of 1000 characters"`
- **Invalid message type**: `"Invalid message type"`
- **Private message missing recipient**: `"Private messages must include a recipientId"`
- **Recipient not found**: `"Recipient not found or offline"`

## Security Features

1. **Message Sanitization**: Removes control characters from messages and usernames
2. **Length Validation**: Enforces maximum lengths to prevent buffer overflow attacks
3. **Rate Limiting**: Prevents spam and DoS attacks
4. **Type Validation**: Ensures all messages conform to expected structure
5. **Backpressure Handling**: Monitors and logs WebSocket backpressure

## Performance

- **Compression**: Built-in message compression enabled
- **Max Payload**: 16 KB per message
- **Idle Timeout**: 120 seconds
- **Efficient Broadcasting**: Direct buffer sending to all clients

## Testing the Server

```bash
# Using websocat (install: cargo install websocat)
websocat "ws://localhost:9001/?username=TestUser"

# Send a test message
{"type":"chat","content":"Hello!","sender":"TestUser"}

# Check server health
curl http://localhost:9001/health

# View statistics
curl http://localhost:9001/stats
```

## License

ISC

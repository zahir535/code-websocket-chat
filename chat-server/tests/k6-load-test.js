import ws from 'k6/ws';
import { check, sleep } from 'k6';
import { Counter, Trend, Rate } from 'k6/metrics';

// Custom metrics
const wsConnectionErrors = new Counter('ws_connection_errors');
const wsMessageErrors = new Counter('ws_message_errors');
const wsMessageLatency = new Trend('ws_message_latency');
const messagesReceived = new Counter('ws_messages_received');
const messagesSent = new Counter('ws_messages_sent');
const rateLimitHit = new Counter('rate_limit_hit');
const connectionSuccessRate = new Rate('connection_success_rate');

// Test configuration - Load Test
export const options = {
  stages: [
    { duration: '30s', target: 50 },   // Ramp up to 50 users over 30s
    { duration: '1m', target: 100 },   // Ramp up to 100 users over 1m
    { duration: '2m', target: 100 },   // Stay at 100 users for 2m
    { duration: '30s', target: 200 },  // Spike to 200 users
    { duration: '30s', target: 100 },  // Drop back to 100
    { duration: '1m', target: 0 },     // Ramp down to 0
  ],
  thresholds: {
    'ws_connection_errors': ['count<10'],
    'ws_message_errors': ['count<50'],
    'ws_message_latency': ['p(95)<500', 'p(99)<1000'],
    'connection_success_rate': ['rate>0.95'],
    'checks': ['rate>0.90'],
  },
};

// Generate random username
function getRandomUsername() {
  const adjectives = ['Happy', 'Clever', 'Swift', 'Brave', 'Calm', 'Bold', 'Wise', 'Noble'];
  const nouns = ['Tiger', 'Eagle', 'Wolf', 'Bear', 'Fox', 'Lion', 'Hawk', 'Dragon'];
  return `${adjectives[Math.floor(Math.random() * adjectives.length)]}_${nouns[Math.floor(Math.random() * nouns.length)]}_${__VU}_${__ITER}`;
}

// Generate random chat message
function getRandomMessage() {
  const messages = [
    'Hello everyone!',
    'How are you doing?',
    'This is a test message',
    'Great to be here!',
    'Testing the chat server',
    'Nice weather today!',
    'Anyone there?',
    'This is awesome!',
    'Load testing in progress',
    'Chat server rocks!',
  ];
  return messages[Math.floor(Math.random() * messages.length)];
}

export default function() {
  const username = getRandomUsername();
  const url = `ws://localhost:9001/?username=${username}`;

  const params = {
    tags: { username: username },
    headers: {
      'User-Agent': 'k6-load-test',
    },
  };

  const res = ws.connect(url, params, function(socket) {
    let messageCount = 0;
    let welcomeReceived = false;
    const sentMessageTimestamps = new Map();

    socket.on('open', function() {
      console.log(`[${username}] Connected to chat server`);
    });

    socket.on('message', function(data) {
      messagesReceived.add(1);

      try {
        const message = JSON.parse(data);

        // Check message structure
        const validMessage = check(message, {
          'has type field': (m) => m.type !== undefined,
          'has content field': (m) => m.content !== undefined,
          'has sender field': (m) => m.sender !== undefined,
          'has timestamp field': (m) => m.timestamp !== undefined,
        });

        if (!validMessage) {
          wsMessageErrors.add(1);
        }

        // Track welcome message
        if (message.type === 'system' && message.content.includes('Welcome')) {
          welcomeReceived = true;
        }

        // Track rate limiting
        if (message.type === 'system' && message.content.includes('Rate limit exceeded')) {
          rateLimitHit.add(1);
        }

        // Calculate latency for own chat messages
        if (message.type === 'chat' && message.sender === username) {
          const messageKey = message.content;
          if (sentMessageTimestamps.has(messageKey)) {
            const latency = Date.now() - sentMessageTimestamps.get(messageKey);
            wsMessageLatency.add(latency);
            sentMessageTimestamps.delete(messageKey);
          }
        }

        messageCount++;
      } catch (e) {
        wsMessageErrors.add(1);
        console.error(`[${username}] Error parsing message:`, e.message);
      }
    });

    socket.on('error', function(e) {
      wsConnectionErrors.add(1);
      console.error(`[${username}] WebSocket error:`, e);
    });

    socket.on('close', function() {
      console.log(`[${username}] Disconnected. Received ${messageCount} messages`);
    });

    // Send messages using setTimeout to allow event loop to process messages
    const messagesToSend = Math.floor(Math.random() * 3) + 2; // 2-4 messages
    let delay = 300; // Start after 300ms

    for (let i = 0; i < messagesToSend; i++) {
      socket.setTimeout(function() {
        const messageContent = `${getRandomMessage()} (msg ${i + 1})`;
        const chatMessage = {
          type: 'chat',
          content: messageContent,
          sender: username,
        };

        sentMessageTimestamps.set(messageContent, Date.now());
        socket.send(JSON.stringify(chatMessage));
        messagesSent.add(1);
      }, delay);

      delay += 200 + Math.random() * 300; // 200-500ms between messages
    }

    // Occasionally send typing indicator
    if (Math.random() > 0.7) {
      socket.setTimeout(function() {
        const typingMessage = {
          type: 'typing',
          content: 'typing...',
          sender: username,
        };
        socket.send(JSON.stringify(typingMessage));
        messagesSent.add(1);
      }, delay);
      delay += 200;
    }

    // 20% of users test rate limiting by sending messages rapidly
    if (Math.random() > 0.8) {
      console.log(`[${username}] Testing rate limiting...`);
      socket.setTimeout(function() {
        for (let i = 0; i < 15; i++) {
          socket.setTimeout(function() {
            const msg = {
              type: 'chat',
              content: `Rate limit test ${i}`,
              sender: username,
            };
            socket.send(JSON.stringify(msg));
            messagesSent.add(1);
          }, Math.max(1, i * 30)); // 30ms between rapid messages, minimum 1ms
        }
      }, delay);
      delay += 500;
    }

    // Validate and close after allowing time for messages
    socket.setTimeout(function() {
      const validationResults = check(messageCount, {
        'received at least one message': (count) => count >= 1,
        'received welcome message': () => welcomeReceived,
      });

      if (!validationResults) {
        console.error(`[${username}] Validation failed: messageCount=${messageCount}, welcomeReceived=${welcomeReceived}`);
      }

      socket.close();
    }, Math.max(delay + 2000, 4000)); // At least 4 seconds, or 2s after last message
  });

  // Check connection success
  const connected = check(res, {
    'connected successfully': (r) => r && r.status === 101,
  });

  connectionSuccessRate.add(connected);

  if (!res || res.status !== 101) {
    wsConnectionErrors.add(1);
    console.error(`[${username}] Failed to connect. Status: ${res ? res.status : 'undefined'}`);
  }

  sleep(5); // Wait for WebSocket session to complete
}

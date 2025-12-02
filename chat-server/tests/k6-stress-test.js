import ws from 'k6/ws';
import { check, sleep } from 'k6';
import { Counter, Trend, Rate } from 'k6/metrics';

const connectionErrors = new Counter('connection_errors');
const messageLatency = new Trend('message_latency');
const connectionSuccessRate = new Rate('connection_success_rate');
const messagesSent = new Counter('messages_sent');

// Stress test - gradually increase load to find breaking point
export const options = {
  stages: [
    { duration: '1m', target: 100 },
    { duration: '2m', target: 200 },
    { duration: '2m', target: 300 },
    { duration: '2m', target: 400 },
    { duration: '2m', target: 500 },
    { duration: '1m', target: 0 },
  ],
  thresholds: {
    'connection_errors': ['count<100'],
    'message_latency': ['p(95)<1000'],
    'connection_success_rate': ['rate>0.70'],
  },
};

function getRandomMessage() {
  const messages = [
    'Stress test message',
    'Testing server limits',
    'How much can it handle?',
    'Load test in progress',
  ];
  return messages[Math.floor(Math.random() * messages.length)];
}

export default function() {
  const username = `Stress_${__VU}_${__ITER}`;
  const url = `ws://localhost:9001/?username=${username}`;

  const res = ws.connect(url, function(socket) {
    const sentTimes = new Map();

    socket.on('open', function() {
      console.log(`[${username}] Connected for stress test (VU: ${__VU})`);
    });

    socket.on('message', function(data) {
      try {
        const message = JSON.parse(data);

        if (message.type === 'chat' && message.sender === username) {
          const key = message.content;
          if (sentTimes.has(key)) {
            const latency = Date.now() - sentTimes.get(key);
            messageLatency.add(latency);
            sentTimes.delete(key);
          }
        }
      } catch (e) {
        console.error(`[${username}] Parse error`);
      }
    });

    socket.on('error', function(e) {
      connectionErrors.add(1);
      console.error(`[${username}] Error:`, e);
    });

    // Send multiple messages using setTimeout
    const msgCount = Math.floor(Math.random() * 3) + 2; // 2-4 messages
    let delay = 300;

    for (let i = 0; i < msgCount; i++) {
      socket.setTimeout(function() {
        const content = `${getRandomMessage()} (${i})`;
        const msg = {
          type: 'chat',
          content: content,
          sender: username,
        };

        sentTimes.set(content, Date.now());
        socket.send(JSON.stringify(msg));
        messagesSent.add(1);
      }, delay);

      delay += 200 + Math.random() * 300; // 0.2-0.5s between messages
    }

    // Close after messages are sent and received
    const closeDelay = delay + 2000 + Math.random() * 3000; // 2-5s after last message
    socket.setTimeout(function() {
      socket.close();
    }, closeDelay);
  });

  const connected = check(res, {
    'connected': (r) => r && r.status === 101,
  });

  connectionSuccessRate.add(connected);

  if (!connected) {
    connectionErrors.add(1);
  }

  sleep(8); // Wait for WebSocket session to complete (up to 7s max + buffer)
}

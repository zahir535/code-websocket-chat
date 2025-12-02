import ws from 'k6/ws';
import { check, sleep } from 'k6';
import { Counter, Rate } from 'k6/metrics';

const connectionErrors = new Counter('connection_errors');
const connectionSuccessRate = new Rate('connection_success_rate');

// Spike test - sudden increase in load
export const options = {
  stages: [
    { duration: '10s', target: 50 },    // Normal load
    { duration: '10s', target: 500 },   // Sudden spike!
    { duration: '30s', target: 500 },   // Sustain spike
    { duration: '10s', target: 50 },    // Drop back
    { duration: '10s', target: 0 },     // Cool down
  ],
  thresholds: {
    'connection_errors': ['count<50'],
    'connection_success_rate': ['rate>0.80'],
  },
};

function getRandomMessage() {
  const messages = ['Hello!', 'Test message', 'Spike test!', 'How are you?'];
  return messages[Math.floor(Math.random() * messages.length)];
}

export default function() {
  const username = `Spike_${__VU}_${__ITER}`;
  const url = `ws://localhost:9001/?username=${username}`;

  const res = ws.connect(url, function(socket) {
    socket.on('open', function() {
      console.log(`[${username}] Connected during spike test`);
    });

    socket.on('message', function(data) {
      try {
        JSON.parse(data);
      } catch (e) {
        console.error(`[${username}] Parse error`);
      }
    });

    socket.on('error', function(e) {
      connectionErrors.add(1);
    });

    // Send message after short delay
    socket.setTimeout(function() {
      const msg = {
        type: 'chat',
        content: getRandomMessage(),
        sender: username,
      };
      socket.send(JSON.stringify(msg));
    }, 300);

    // Close after 3-5 seconds
    const closeDelay = 3000 + Math.random() * 2000; // 3-5s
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

  sleep(6); // Wait for WebSocket session to complete (up to 5s + buffer)
}

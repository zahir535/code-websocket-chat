import ws from 'k6/ws';
import { check, sleep } from 'k6';

// Simple smoke test - can be run with: npm run test:load:simple
export const options = {
  vus: 10,
  duration: '30s',
};

function getRandomMessage() {
  const messages = [
    'Hello everyone!',
    'How are you doing?',
    'This is a test message',
    'Great to be here!',
  ];
  return messages[Math.floor(Math.random() * messages.length)];
}

export default function() {
  const username = `TestUser_${__VU}_${__ITER}`;
  const url = `ws://localhost:9001/?username=${username}`;

  const res = ws.connect(url, function(socket) {
    socket.on('open', function() {
      console.log(`[${username}] Connected`);
    });

    socket.on('message', function(data) {
      const message = JSON.parse(data);
      console.log(`[${username}] Received: ${message.type} - ${message.content}`);
    });

    socket.on('error', function(e) {
      console.error(`[${username}] Error:`, e);
    });

    socket.on('close', function() {
      console.log(`[${username}] Disconnected`);
    });

    // Wait for connection
    sleep(0.5);

    // Send a few messages
    for (let i = 0; i < 3; i++) {
      const chatMessage = {
        type: 'chat',
        content: getRandomMessage(),
        sender: username,
      };
      socket.send(JSON.stringify(chatMessage));
      sleep(1);
    }

    socket.close();
  });

  check(res, {
    'connected successfully': (r) => r && r.status === 101,
  });

  sleep(1);
}

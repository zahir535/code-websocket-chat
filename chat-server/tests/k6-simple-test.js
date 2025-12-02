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
    let messageCount = 0;

    socket.on('open', function() {
      console.log(`[${username}] Connected`);
    });

    socket.on('message', function(data) {
      const message = JSON.parse(data);
      messageCount++;
      console.log(`[${username}] Received (${messageCount}): ${message.type}`);
    });

    socket.on('error', function(e) {
      console.error(`[${username}] Error:`, e);
    });

    socket.on('close', function() {
      console.log(`[${username}] Disconnected. Total messages: ${messageCount}`);
    });

    // Send messages using setTimeout to allow event loop to process
    socket.setTimeout(function() {
      const chatMessage = {
        type: 'chat',
        content: getRandomMessage(),
        sender: username,
      };
      socket.send(JSON.stringify(chatMessage));
    }, 500);

    socket.setTimeout(function() {
      const chatMessage = {
        type: 'chat',
        content: getRandomMessage(),
        sender: username,
      };
      socket.send(JSON.stringify(chatMessage));
    }, 1500);

    socket.setTimeout(function() {
      const chatMessage = {
        type: 'chat',
        content: getRandomMessage(),
        sender: username,
      };
      socket.send(JSON.stringify(chatMessage));
    }, 2500);

    // Close after 5 seconds to allow messages to be received
    socket.setTimeout(function() {
      socket.close();
    }, 5000);
  });

  check(res, {
    'connected successfully': (r) => r && r.status === 101,
  });

  sleep(6); // Wait for WebSocket session to complete
}

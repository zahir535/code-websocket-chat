# Load Testing with k6

This directory contains k6 load testing scripts for the WebSocket chat server.

## Prerequisites

Install k6 on your system:

### macOS
```bash
brew install k6
```

### Linux
```bash
sudo gpg -k
sudo gpg --no-default-keyring --keyring /usr/share/keyrings/k6-archive-keyring.gpg --keyserver hkp://keyserver.ubuntu.com:80 --recv-keys C5AD17C747E3415A3642D57D77C6C491D6AC1D69
echo "deb [signed-by=/usr/share/keyrings/k6-archive-keyring.gpg] https://dl.k6.io/deb stable main" | sudo tee /etc/apt/sources.list.d/k6.list
sudo apt-get update
sudo apt-get install k6
```

### Windows
```powershell
choco install k6
```

Or download from: https://k6.io/docs/get-started/installation/

## Test Scripts

### 1. Simple Test (`k6-simple-test.js`)
Quick smoke test with minimal load.

**Purpose**: Verify basic functionality
**Load**: 10 virtual users for 30 seconds
**Usage**:
```bash
npm run test:load:simple
```

### 2. Load Test (`k6-load-test.js`)
Comprehensive load test with gradual ramp-up and spike.

**Purpose**: Test server under realistic load conditions
**Stages**:
- Ramp up to 50 users over 30s
- Ramp up to 100 users over 1m
- Sustain 100 users for 2m
- Spike to 200 users for 30s
- Drop to 100 users for 30s
- Ramp down to 0 over 1m

**Usage**:
```bash
npm run test:load
```

**Metrics tracked**:
- Connection success rate
- Message latency (p95, p99)
- Connection errors
- Message errors
- Rate limit hits
- Messages sent/received

**Thresholds**:
- Connection errors < 10
- Message errors < 50
- 95th percentile latency < 500ms
- 99th percentile latency < 1000ms
- Connection success rate > 95%
- Check pass rate > 90%

### 3. Spike Test (`k6-spike-test.js`)
Tests server resilience under sudden traffic spikes.

**Purpose**: Verify server handles sudden load increases
**Stages**:
- Normal: 50 users for 10s
- Spike: Jump to 500 users in 10s
- Sustain: 500 users for 30s
- Recovery: Drop to 50 users in 10s
- Cool down: 0 users in 10s

**Usage**:
```bash
npm run test:spike
```

**Thresholds**:
- Connection errors < 50
- Connection success rate > 80%

### 4. Stress Test (`k6-stress-test.js`)
Gradually increases load to find breaking point.

**Purpose**: Identify maximum capacity and performance degradation
**Stages**:
- 100 users for 1m
- 200 users for 2m
- 300 users for 2m
- 400 users for 2m
- 500 users for 2m
- Ramp down to 0 in 1m

**Usage**:
```bash
npm run test:stress
```

**Thresholds**:
- Connection errors < 100
- 95th percentile latency < 1000ms
- Connection success rate > 70%

## Running Tests

### Before Testing

1. **Start the WebSocket server**:
```bash
npm start
```

2. **Verify server is running**:
```bash
curl http://localhost:9001/health
```

### Running Individual Tests

```bash
# Simple smoke test
npm run test:load:simple

# Full load test
npm run test:load

# Spike test
npm run test:spike

# Stress test
npm run test:stress
```

### Running with Custom Options

You can also run k6 directly with custom parameters:

```bash
# Custom VUs and duration
k6 run --vus 50 --duration 1m tests/k6-simple-test.js

# With summary output
k6 run --summary-export=summary.json tests/k6-load-test.js

# With different output format
k6 run --out json=test-results.json tests/k6-load-test.js
```

## Understanding Results

### Key Metrics

**Connection Success Rate**: Percentage of successful WebSocket connections
- Target: > 95%

**Message Latency**: Time between sending a message and receiving it back
- p95 < 500ms: 95% of messages processed within 500ms
- p99 < 1000ms: 99% of messages processed within 1 second

**Rate Limit Hits**: Number of times users hit the rate limit
- Expected: Some hits during rapid message tests (this is intentional)

**Checks**: Validation checks for message structure, welcome messages, etc.
- Target: > 90% pass rate

### Sample Output

```
✓ connected successfully
✓ has type field
✓ has content field
✓ received at least one message

checks.........................: 96.50% ✓ 3860  ✗ 140
connection_success_rate........: 98.20% ✓ 982   ✗ 18
ws_connection_errors...........: 5      5/s
ws_message_errors..............: 12     12/s
ws_message_latency.............: avg=156ms min=23ms med=142ms max=890ms p(95)=312ms p(99)=567ms
ws_messages_received...........: 45823  763.71/s
ws_messages_sent...............: 8932   148.86/s
rate_limit_hit.................: 87     1.45/s
```

## Interpreting Results

### Successful Test
- All thresholds pass ✓
- Connection success rate > 95%
- Low latency (p95 < 500ms)
- Minimal errors

### Performance Issues
- High message latency (p95 > 500ms)
- Connection errors increasing
- Check failures

### Capacity Issues
- Low connection success rate (< 95%)
- Many connection errors
- Rate limit frequently hit by normal users

## Troubleshooting

### "Cannot connect to localhost:9001"
- Ensure the WebSocket server is running: `npm start`
- Check the server logs for errors
- Verify port 9001 is not in use: `lsof -i :9001`

### High Error Rates
- Check server logs for errors
- Monitor system resources (CPU, memory)
- Reduce load or increase server capacity

### Rate Limiting Triggered Too Often
- Adjust rate limit settings in `src/index.ts`:
  ```typescript
  const RATE_LIMIT_MAX_MESSAGES = 10;    // Increase this
  const RATE_LIMIT_WINDOW_MS = 60000;    // Or increase this
  ```

## Advanced Usage

### Environment Variables

```bash
# Run against different server
K6_HOST=ws://production-server:9001 k6 run tests/k6-load-test.js
```

### HTML Report

```bash
k6 run --out json=results.json tests/k6-load-test.js
# Then use k6 HTML reporter to visualize
```

### Distributed Testing

For very high load, use k6 Cloud or run distributed tests:

```bash
k6 cloud tests/k6-load-test.js
```

## Best Practices

1. **Start small**: Run simple test first to verify basic functionality
2. **Monitor resources**: Watch CPU, memory, network during tests
3. **Baseline first**: Establish baseline performance before optimization
4. **Gradual increase**: Use load test stages to identify when issues start
5. **Server monitoring**: Keep an eye on server logs and metrics during tests

## CI/CD Integration

Example GitHub Actions workflow:

```yaml
- name: Run load tests
  run: |
    npm start &
    sleep 5
    npm run test:load:simple
```

## Test Scenarios

The tests simulate real user behavior:
- Connecting with usernames
- Sending chat messages
- Sending typing indicators
- Testing rate limiting (20% of users)
- Random message intervals (0.5s - 2s)
- Session duration (3-7 messages)

## Custom Test Development

To create a new test:

1. Copy an existing test file
2. Modify the `options.stages` for your scenario
3. Adjust thresholds as needed
4. Add custom metrics if required
5. Add script to `package.json`

Example:
```javascript
export const options = {
  stages: [
    { duration: '30s', target: 20 },
  ],
};
```

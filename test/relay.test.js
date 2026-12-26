import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createSocket } from 'node:dgram';
import { once } from 'node:events';
import { createServer, request } from 'node:http';
import { test } from 'node:test';

const HOME = 'https://spiele.example.org';

/** Opens a WebSocket by hand, because the origin has to be chosen freely. */
function connect(port, origin) {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, headers: { Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': 'AAAAAAAAAAAAAAAAAAAAAA==', ...(origin && { Origin: origin }) } });
    req.on('response', (res) => {
      res.resume();
      resolve({ status: res.statusCode });
    });
    req.on('upgrade', (res, socket, head) => resolve({ status: 101, socket, head }));
    req.on('error', reject);
    req.end();
  });
}

/** One masked binary message, as a browser sends it. */
function frame(payload) {
  const mask = Buffer.from([1, 2, 3, 4]);
  const size = payload.length < 126 ? Buffer.from([0x82, 0x80 | payload.length]) : Buffer.from([0x82, 0x80 | 126, payload.length >> 8, payload.length & 255]);
  return Buffer.concat([size, mask, Buffer.from(payload.map((value, i) => value ^ mask[i & 3]))]);
}

test('relay: colors reach a WLED lamp over UDP, but only from the game', async (t) => {
  const lamp = createSocket('udp4');
  lamp.bind(0, '127.0.0.1');
  await once(lamp, 'listening');
  const packets = [];
  lamp.on('message', (packet) => packets.push(packet));
  const web = createServer((req, res) => res.end(JSON.stringify({ name: 'Regal', udpport: lamp.address().port, leds: { count: 1000 } })));
  web.listen(0, '127.0.0.1');
  await once(web, 'listening');
  const port = 21000 + Math.floor(Math.random() * 300);
  const relay = spawn(process.execPath, ['tools/wled-relay.mjs', `${HOME}/platten`, `127.0.0.1:${web.address().port}`], { cwd: new URL('..', import.meta.url), env: { ...process.env, RELAY_PORT: String(port) } });
  t.after(() => {
    relay.kill();
    lamp.close();
    web.close();
  });
  let output = '';
  relay.stderr.on('data', (chunk) => {
    output += chunk;
  });
  for await (const chunk of relay.stdout.iterator({ destroyOnReturn: false })) {
    output += chunk;
    if (output.includes('Bereit')) {
      break;
    }
  }
  relay.stdout.resume();
  assert.match(output, /Regal .*1000 LEDs/);

  for (const origin of ['https://evil.example', 'http://spiele.example.org', 'null', '']) {
    assert.equal((await connect(port, origin)).status, 403, origin);
  }
  const { status, socket, head } = await connect(port, HOME);
  assert.equal(status, 101);
  const hello = head.length ? head : (await once(socket, 'data'))[0];
  assert.deepEqual(JSON.parse(hello.subarray(2).toString()), { count: 600, names: 'Regal' });

  // Red on the left, blue on the right, in two pieces to test cut messages.
  const colors = Buffer.alloc(600 * 3);
  for (let i = 0; i < 600; i++) {
    colors[i * 3 + (i < 300 ? 0 : 2)] = 200;
  }
  const message = frame(colors);
  socket.write(message.subarray(0, 700));
  await new Promise((resolve) => {
    setTimeout(resolve, 30);
  });
  socket.write(message.subarray(700));
  for (let i = 0; i < 100 && packets.length < 3; i++) {
    await new Promise((resolve) => {
      setTimeout(resolve, 20);
    });
  }
  packets.sort((a, b) => a.readUInt16BE(2) - b.readUInt16BE(2));
  assert.deepEqual(packets.map((packet) => [packet[0], packet[1], packet.readUInt16BE(2), (packet.length - 4) / 3]), [[4, 2, 0, 489], [4, 2, 489, 489], [4, 2, 978, 22]]);
  const strip = Buffer.concat(packets.map((packet) => packet.subarray(4)));
  assert.deepEqual([0, 499, 500, 999].map((i) => [...strip.subarray(i * 3, i * 3 + 3)]), [[200, 0, 0], [200, 0, 0], [0, 0, 200], [0, 0, 200]]);

  // Nonsense ends the connection, not the helper.
  socket.on('error', () => {});
  socket.write(Buffer.from([0x82, 0x05, 1, 2, 3, 4, 5]));
  await once(socket, 'close');
  const again = await connect(port, HOME);
  assert.equal(again.status, 101);
  again.socket.destroy();
});

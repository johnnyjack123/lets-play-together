/**
 * Helper for the light show of PLATTENBAU: takes colors from the browser on this computer and passes them on to WLED
 * lamps in the home network over UDP, which browsers cannot do. Needs Node.js 20 or newer and nothing else.
 *
 *   node wled-relay.mjs <address of the game> <address of a WLED lamp> [more lamps]
 *   node wled-relay.mjs https://spiele.example.org 192.168.1.50
 *
 * It only listens on this computer and only accepts the page of the game.
 */
import { createHash } from 'node:crypto';
import { createSocket } from 'node:dgram';
import { createServer } from 'node:http';

const PORT = Number(process.env.RELAY_PORT) || 21325;
/** WLED goes back to its own effects this many seconds after the last packet. */
const TIMEOUT = 2;
/** Lamps per packet in the DNRGB format. */
const PER_PACKET = 489;
/** The browser never calculates more colors than this; longer strips are stretched. */
const MOST = 600;

const [game, ...hosts] = process.argv.slice(2);
if (!URL.canParse(game ?? '') || !/^https?:$/.test(new URL(game).protocol) || hosts.length === 0) {
  console.error('Aufruf: node wled-relay.mjs <Adresse des Spiels> <Adresse der WLED-Lampe> [weitere Lampen]');
  console.error('Beispiel: node wled-relay.mjs https://spiele.example.org 192.168.1.50');
  process.exit(1);
}
const allowed = new URL(game).origin;

/** Asks a lamp how many LEDs it has and on which port it listens. */
async function find(host) {
  for (;;) {
    try {
      const response = await fetch(`http://${host}/json/info`, { signal: AbortSignal.timeout(4000) });
      const { leds, udpport, name } = await response.json();
      if (Number.isInteger(leds?.count) && leds.count > 0) {
        console.log(`Gefunden: ${name ?? 'WLED'} (${host}) mit ${leds.count} LEDs`);
        return { host: new URL(`http://${host}`).hostname, count: leds.count, port: Number.isInteger(udpport) ? udpport : 21324, name: String(name ?? 'WLED') };
      }
      console.log(`${host} antwortet, aber nicht wie WLED. Neuer Versuch in 5 Sekunden.`);
    } catch {
      console.log(`${host} ist nicht erreichbar. Neuer Versuch in 5 Sekunden.`);
    }
    await new Promise((resolve) => {
      setTimeout(resolve, 5000);
    });
  }
}

const udp = createSocket('udp4');
udp.on('error', (error) => console.error(`UDP: ${error.message}`));

/** Stretches the colors to the length of a lamp and sends them. */
function show(lamp, colors) {
  const given = Math.floor(colors.length / 3);
  for (let start = 0; start < lamp.count; start += PER_PACKET) {
    const size = Math.min(PER_PACKET, lamp.count - start);
    const packet = Buffer.alloc(4 + size * 3);
    packet.set([4, TIMEOUT, start >> 8, start & 255]);
    for (let i = 0; i < size; i++) {
      const from = lamp.count === 1 ? 0 : Math.round(((start + i) * (given - 1)) / (lamp.count - 1));
      colors.copy(packet, 4 + i * 3, from * 3, from * 3 + 3);
    }
    udp.send(packet, lamp.port, lamp.host, () => {});
  }
}

const lamps = await Promise.all(hosts.map(find));
const count = Math.min(MOST, Math.max(...lamps.map((lamp) => lamp.count)));

const server = createServer((req, res) => {
  res.writeHead(404).end();
});
server.on('upgrade', (req, socket) => {
  socket.on('error', () => socket.destroy());
  const key = req.headers['sec-websocket-key'];
  if (!key || req.headers.origin !== allowed) {
    console.log(`Abgelehnt: ${String(req.headers.origin).replace(/[^\x20-\x7e]/g, '').slice(0, 80)}. Erlaubt ist nur ${allowed}.`);
    socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    return;
  }
  const accept = createHash('sha1').update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  socket.setNoDelay(true);
  const hello = Buffer.from(JSON.stringify({ count, names: lamps.map(({ name }) => name).join(', ').slice(0, 80) }));
  socket.write(Buffer.concat([hello.length < 126 ? Buffer.from([0x81, hello.length]) : Buffer.from([0x81, 126, hello.length >> 8, hello.length & 255]), hello]));
  console.log('Das Spiel ist verbunden.');

  let buffer = Buffer.alloc(0);
  socket.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    let newest = null;
    while (buffer.length >= 2) {
      let size = buffer[1] & 0x7f;
      let offset = 2;
      if (size === 126) {
        if (buffer.length < 4) {
          break;
        }
        size = buffer.readUInt16BE(2);
        offset = 4;
      }
      // Browsers always mask, and the page never sends more than this.
      if (!(buffer[0] & 0x80) || !(buffer[1] & 0x80) || size > MOST * 3) {
        socket.destroy();
        return;
      }
      if (buffer.length < offset + 4 + size) {
        break;
      }
      const opcode = buffer[0] & 0x0f;
      const mask = buffer.subarray(offset, offset + 4);
      const payload = Buffer.from(buffer.subarray(offset + 4, offset + 4 + size));
      for (let i = 0; i < size; i++) {
        payload[i] ^= mask[i & 3];
      }
      buffer = buffer.subarray(offset + 4 + size);
      if (opcode === 8) {
        socket.end();
        return;
      }
      if (opcode === 2 && size >= 3) {
        newest = payload;
      }
    }
    if (newest) {
      lamps.forEach((lamp) => show(lamp, newest));
    }
  });
  socket.on('close', () => console.log('Das Spiel hat sich abgemeldet.'));
});
server.on('error', (error) => {
  console.error(error.code === 'EADDRINUSE' ? 'Das Hilfsprogramm läuft schon.' : error.message);
  process.exit(1);
});
server.listen(PORT, '127.0.0.1', () => console.log(`Bereit für ${allowed}. Im Spiel unter „Controller“ auf „WLED verbinden“ klicken. Beenden mit Strg+C.`));

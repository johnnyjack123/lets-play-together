import { createHash } from 'node:crypto';

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_PAYLOAD = 4096;
const MAX_BACKLOG = 256 * 1024;

/**
 * Builds a single unmasked server-to-client WebSocket frame.
 *
 * @param {number} opcode - WebSocket opcode (1 = text, 8 = close, 9 = ping, 10 = pong).
 * @param {Buffer} payload - Frame payload.
 * @returns {Buffer} The encoded frame.
 */
function encodeFrame(opcode, payload) {
  const size = payload.length;
  let header;
  if (size < 126) {
    header = Buffer.from([0x80 | opcode, size]);
  } else if (size < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(size, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(size), 2);
  }
  return Buffer.concat([header, payload]);
}

/**
 * Completes a WebSocket handshake and wires up a minimal text-message connection.
 * Invalid or cross-origin requests are rejected and the socket is destroyed.
 *
 * @param {import('node:http').IncomingMessage} req - The HTTP upgrade request.
 * @param {import('node:net').Socket} socket - The raw socket of the request.
 * @param {Buffer} head - Bytes already received after the handshake.
 * @param {{onMessage: (text: string) => void, onClose: () => void}} handlers - Connection callbacks; `onClose` fires exactly once.
 * @returns {{send: (text: string, droppable?: boolean) => boolean, ping: () => void, close: () => void, terminate: () => void, lastSeen: number, rtt: number} | null}
 *   The connection (`send` returns `false` if a droppable message was skipped), or `null` if the handshake was rejected.
 */
export function acceptWebSocket(req, socket, head, handlers) {
  socket.on('error', () => socket.destroy());
  const key = req.headers['sec-websocket-key'];
  const origin = req.headers.origin;
  let sameOrigin = true;
  if (origin) {
    try {
      sameOrigin = new URL(origin).host === req.headers.host;
    } catch {
      sameOrigin = false;
    }
  }
  if (!key || !sameOrigin) {
    socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
    return null;
  }
  const accept = createHash('sha1').update(key + WS_GUID).digest('base64');
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${accept}\r\n\r\n`,
  );
  socket.setNoDelay(true);
  socket.setTimeout(0);

  let buffer = Buffer.alloc(0);
  const write = (opcode, payload) => {
    if (socket.writable) {
      socket.write(encodeFrame(opcode, payload));
    }
  };
  const connection = {
    lastSeen: Date.now(),
    /** Pure network round trip in milliseconds; browsers answer pings without involving the page. */
    rtt: -1,
    send(text, droppable = false) {
      // Slow clients skip snapshots instead of piling up stale ones.
      if (droppable && socket.writableLength > MAX_BACKLOG) {
        return false;
      }
      write(1, Buffer.from(text));
      return true;
    },
    ping() {
      const now = Buffer.alloc(8);
      now.writeDoubleBE(performance.now());
      write(9, now);
    },
    close() {
      write(8, Buffer.alloc(0));
      socket.end();
    },
    terminate() {
      socket.destroy();
    },
  };

  const receive = (chunk) => {
    connection.lastSeen = Date.now();
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length >= 2) {
      const fin = (buffer[0] & 0x80) !== 0;
      const opcode = buffer[0] & 0x0f;
      const masked = (buffer[1] & 0x80) !== 0;
      let size = buffer[1] & 0x7f;
      let offset = 2;
      if (size === 126) {
        if (buffer.length < 4) {
          return;
        }
        size = buffer.readUInt16BE(2);
        offset = 4;
      }
      // Browsers always mask and never fragment messages this small.
      if (!fin || !masked || size > MAX_PAYLOAD) {
        socket.destroy();
        return;
      }
      if (buffer.length < offset + 4 + size) {
        return;
      }
      const mask = buffer.subarray(offset, offset + 4);
      const payload = Buffer.from(buffer.subarray(offset + 4, offset + 4 + size));
      for (let i = 0; i < size; i++) {
        payload[i] ^= mask[i & 3];
      }
      buffer = buffer.subarray(offset + 4 + size);
      if (opcode === 1) {
        handlers.onMessage(payload.toString('utf8'));
      } else if (opcode === 8) {
        connection.close();
        return;
      } else if (opcode === 9) {
        write(10, payload);
      } else if (opcode === 10 && size === 8) {
        const sample = performance.now() - payload.readDoubleBE();
        connection.rtt = connection.rtt < 0 ? sample : connection.rtt + (sample - connection.rtt) * 0.3;
      }
    }
  };
  socket.on('data', receive);
  socket.on('close', () => handlers.onClose());
  if (head.length > 0) {
    receive(head);
  }
  return connection;
}

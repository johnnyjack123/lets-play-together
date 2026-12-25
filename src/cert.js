import { generateKeyPairSync, randomBytes, sign } from 'node:crypto';

const der = (tag, ...parts) => {
  const body = Buffer.concat(parts);
  if (body.length < 128) {
    return Buffer.concat([Buffer.from([tag, body.length]), body]);
  }
  const size = body.length < 256 ? [0x81, body.length] : [0x82, body.length >> 8, body.length & 255];
  return Buffer.concat([Buffer.from([tag, ...size]), body]);
};
const sequence = (...parts) => der(0x30, ...parts);
const oid = (hex) => der(0x06, Buffer.from(hex, 'hex'));
const time = (date) => der(0x17, Buffer.from(date.toISOString().replace(/^..|[-:T]|\.\d+/g, '')));

/**
 * Creates a self-signed certificate in memory. Phones expose their motion sensors only on
 * HTTPS pages, and no public authority issues certificates for private network addresses.
 *
 * @param {string[]} addresses - IPv4 addresses the certificate is valid for.
 * @returns {{key: string, cert: string}} PEM encoded private key and certificate, valid for 90 days.
 */
export function createCertificate(addresses) {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const algorithm = sequence(oid('2a8648ce3d040302'));
  const name = sequence(der(0x31, sequence(oid('550403'), der(0x0c, Buffer.from('LetsPlayTogether')))));
  const names = [
    der(0x82, Buffer.from('localhost')),
    ...['127.0.0.1', ...addresses].map((ip) => der(0x87, Buffer.from(ip.split('.').map(Number)))),
  ];
  const extensions = [
    sequence(oid('551d11'), der(0x04, sequence(...names))),
    sequence(oid('551d25'), der(0x04, sequence(oid('2b06010505070301')))),
  ];
  const serial = randomBytes(12);
  // DER integers must be positive and minimal.
  serial[0] = (serial[0] & 0x3f) | 0x40;
  const day = 86400000;
  const body = sequence(
    der(0xa0, der(0x02, Buffer.from([2]))),
    der(0x02, serial),
    algorithm,
    name,
    sequence(time(new Date(Date.now() - day)), time(new Date(Date.now() + 90 * day))),
    name,
    publicKey.export({ type: 'spki', format: 'der' }),
    der(0xa3, sequence(...extensions)),
  );
  const signature = sign('sha256', body, privateKey);
  const certificate = sequence(body, algorithm, der(0x03, Buffer.from([0]), signature));
  const lines = certificate.toString('base64').match(/.{1,64}/g).join('\n');
  return {
    key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
    cert: `-----BEGIN CERTIFICATE-----\n${lines}\n-----END CERTIFICATE-----\n`,
  };
}

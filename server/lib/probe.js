import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';

// Addresses that must never be called
const blocked = new net.BlockList();
[
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
].forEach(([ip, bits]) => blocked.addSubnet(ip, bits, 'ipv4'));
[['2001::', 32], ['2001:db8::', 32], ['2002::', 16]]
  .forEach(([ip, bits]) => blocked.addSubnet(ip, bits, 'ipv6'));

const publicV6 = new net.BlockList();
publicV6.addSubnet('2000::', 3, 'ipv6');

const isPublic = ip => {
  const version = net.isIP(ip);
  if (version === 4) return !blocked.check(ip, 'ipv4');
  if (version === 6) return publicV6.check(ip, 'ipv6') && !blocked.check(ip, 'ipv6');
  return false;
};

const refuse = () => Object.assign(new Error('Private address'), { code: 'EPRIVATE' });

// Accepts only normal public web addresses
export function parseTarget(value) {
  let url;
  try { url = new URL(String(value).trim()); } catch { return null; }
  if (!['http:', 'https:'].includes(url.protocol) || url.port || url.username || url.password) return null;
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host) && !isPublic(host)) return null;
  url.hash = '';
  return url;
}

// Checks the address at the moment of connecting, so DNS tricks cannot get around it
function safeLookup(host, options, done) {
  dns.lookup(host, { all: true }, (error, list) => {
    if (error) return done(error);
    if (!list.length || list.some(a => !isPublic(a.address))) return done(refuse());
    if (options.all) return done(null, list);
    done(null, list[0].address, list[0].family);
  });
}

const reasons = {
  ENOTFOUND: 'Domain not found',
  ECONNREFUSED: 'Connection refused',
  ECONNRESET: 'Connection was reset',
  EPRIVATE: 'Private addresses are not allowed',
  ABORT_ERR: 'No answer within 8 seconds',
  CERT_HAS_EXPIRED: 'SSL certificate has expired',
};

// Requests the page once. Redirects are not followed.
export function probe(address) {
  const url = parseTarget(address);
  if (!url) return Promise.resolve({ ok: false, status: 0, ms: 0, error: 'Address not allowed' });

  return new Promise(resolve => {
    const start = Date.now();
    const finish = (status, error = '') =>
      resolve({ ok: status > 0 && status < 400, status, ms: Date.now() - start, error });
    const fail = e => finish(0, reasons[e.code] || 'Could not connect');

    try {
      const client = url.protocol === 'https:' ? https : http;
      const req = client.get(url, {
        lookup: safeLookup,
        agent: false,
        signal: AbortSignal.timeout(8000),
        headers: { 'User-Agent': 'CloudHarbor-Monitor' },
      }, res => {
        finish(res.statusCode);
        res.destroy(); // the body is not needed
      });
      req.on('error', fail);
    } catch (e) {
      fail(e);
    }
  });
}
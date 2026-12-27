'use strict';

const dns = require('node:dns');
const net = require('node:net');

/**
 * SSRF guard for the crawler. Refuses URLs that resolve to private, loopback,
 * link-local (cloud metadata 169.254.169.254), multicast or reserved ranges,
 * unless explicitly allowed (local development / tests).
 *
 * The check runs twice: once up front for a clear error, and again inside the
 * socket's own DNS lookup (`guardedLookup`), so a hostname cannot pass the
 * check and then resolve to a private address (DNS rebinding).
 */
const blocked = new net.BlockList();
for (const [base, bits] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
]) {
  blocked.addSubnet(base, bits, 'ipv4');
}
for (const [base, bits] of [
  ['::', 96], // unspecified, loopback and IPv4-compatible
  ['64:ff9b::', 96], // NAT64 can embed a private IPv4 address
  ['64:ff9b:1::', 48],
  ['2001:db8::', 32],
  ['2002::', 16], // 6to4 can embed a private IPv4 address
  ['fc00::', 7],
  ['fe80::', 10],
  ['fec0::', 10],
  ['ff00::', 8],
]) {
  blocked.addSubnet(base, bits, 'ipv6');
}

/** IPv4 address inside an IPv4-mapped IPv6 address (::ffff:7f00:1), or null. */
function mappedIPv4(ip) {
  // The URL parser gives one canonical spelling for every way to write it.
  let canonical;
  try {
    canonical = new URL(`http://[${ip}]/`).hostname.slice(1, -1);
  } catch {
    return null;
  }
  const m = canonical.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (!m) return null;
  const hi = parseInt(m[1], 16);
  const lo = parseInt(m[2], 16);
  return [hi >> 8, hi & 255, lo >> 8, lo & 255].join('.');
}

function isPrivateIP(ip) {
  if (net.isIPv4(ip)) return blocked.check(ip, 'ipv4');
  if (net.isIPv6(ip)) {
    const v4 = mappedIPv4(ip.replace(/%.*$/, ''));
    return v4 ? blocked.check(v4, 'ipv4') : blocked.check(ip.replace(/%.*$/, ''), 'ipv6');
  }
  return true;
}

class SSRFError extends Error {}

/** Throws SSRFError when the URL must not be fetched. */
async function assertPublicUrl(rawUrl, { allowPrivate = false } = {}) {
  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new SSRFError(`Invalid URL: ${rawUrl}`);
  }
  if (!['http:', 'https:'].includes(url.protocol)) throw new SSRFError(`Blocked protocol: ${url.protocol}`);
  if (url.username || url.password) throw new SSRFError('URLs with credentials are not allowed');
  if (allowPrivate) return url;

  const host = url.hostname.replace(/^\[|\]$/g, '');
  const addresses = net.isIP(host) ? [{ address: host }] : await dns.promises.lookup(host, { all: true, verbatim: true });
  for (const { address } of addresses) {
    if (isPrivateIP(address)) throw new SSRFError(`Blocked private address for ${url.hostname}: ${address}`);
  }
  return url;
}

/** Drop-in `lookup` for http.request that refuses private addresses. */
function guardedLookup(hostname, options, callback) {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err);
    const bad = addresses.find((a) => isPrivateIP(a.address));
    if (bad) return callback(new SSRFError(`Blocked private address for ${hostname}: ${bad.address}`));
    if (options.all) return callback(null, addresses);
    return callback(null, addresses[0].address, addresses[0].family);
  });
}

module.exports = { assertPublicUrl, guardedLookup, isPrivateIP, SSRFError };

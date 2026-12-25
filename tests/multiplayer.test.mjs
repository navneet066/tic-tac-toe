import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildConnectPacket,
  buildPublishPacket,
  buildSubscribePacket,
  decodeRemainingLength,
  encodeRemainingLength,
  parseMqttPackets,
} from '../js/mqtt-lite.js';
import {
  OnlineRoomClient,
  buildShareUrl,
  generateRoomCode,
  normalizeRoomCode,
} from '../js/multiplayer.js';
import { TicTacPopEngine } from '../js/engine.js';

test('MQTT remaining length encodes and decodes multi-byte values accurately', () => {
  for (const n of [0, 12, 127, 128, 300, 16383, 16384, 65000]) {
    const encoded = encodeRemainingLength(n);
    const buf = new Uint8Array([0x30, ...encoded]);
    const decoded = decodeRemainingLength(buf, 1);
    assert.equal(decoded.length, n);
    assert.equal(decoded.headerBytes, 1 + encoded.length);
  }
});

test('MQTT packet builder & parser round-trip UTF-8 JSON with emojis and >127 byte payloads', () => {
  const topic = 'tictacpop/v1/room/K7M9P2';
  const payload = JSON.stringify({
    v: 1,
    id: 'h_123:1',
    type: 'welcome',
    hostName: 'Navneet 🔥',
    padding: 'x'.repeat(220),
  });

  const pubBytes = buildPublishPacket(topic, payload);
  const connackBytes = new Uint8Array([0x20, 0x02, 0x00, 0x00]);
  const combined = new Uint8Array(connackBytes.length + pubBytes.length);
  combined.set(connackBytes, 0);
  combined.set(pubBytes, connackBytes.length);

  // Feed in 2 split chunks to test stream reassembly
  const splitAt = Math.floor(combined.length / 2);
  const first = parseMqttPackets(combined.subarray(0, splitAt));
  assert.equal(first.packets.length, 1);
  assert.equal(first.packets[0].type, 'connack');
  assert.equal(first.packets[0].returnCode, 0);

  const restCombined = new Uint8Array(first.rest.length + (combined.length - splitAt));
  restCombined.set(first.rest, 0);
  restCombined.set(combined.subarray(splitAt), first.rest.length);

  const second = parseMqttPackets(restCombined);
  assert.equal(second.packets.length, 1);
  assert.equal(second.packets[0].type, 'publish');
  assert.equal(second.packets[0].topic, topic);
  assert.deepEqual(JSON.parse(second.packets[0].payload), JSON.parse(payload));
  assert.equal(second.rest.length, 0);
});

test('MQTT CONNECT and SUBSCRIBE packets have valid fixed headers', () => {
  const conn = buildConnectPacket('ttp_abc123', 25);
  assert.equal(conn[0], 0x10);
  const sub = buildSubscribePacket(7, 'tictacpop/v1/room/TEST99');
  assert.equal(sub[0], 0x82);
});

test('Room code generator, normalizer, and share URL builder handle raw codes and full URLs', () => {
  const code = generateRoomCode(6);
  assert.equal(code.length, 6);
  assert.match(code, /^[A-HJ-NP-Z2-9]{6}$/);

  assert.equal(normalizeRoomCode(' k7m-9p2 '), 'K7M9P2');
  assert.equal(
    normalizeRoomCode('https://navneet066.github.io/tic-tac-toe/?room=ab34cd'),
    'AB34CD'
  );
  assert.equal(
    buildShareUrl('k7m9p2', { href: 'https://navneet066.github.io/tic-tac-toe/' }),
    'https://navneet066.github.io/tic-tac-toe/?room=K7M9P2'
  );
});

test('Engine exportSnapshot and importSnapshot preserve Infinity queues, shields, power-ups, and 4x4 state', () => {
  const host = new TicTacPopEngine({ mode: 'infinity', powerUpsEnabled: true });
  host.placeMark(0); // X
  host.placeMark(4); // O
  host.useShield(0); // X shields 0 (bonus action)
  host.placeMark(1); // X
  host.placeMark(8); // O

  const snap = host.exportSnapshot();
  const guest = new TicTacPopEngine({ mode: 'mega', powerUpsEnabled: false });
  assert.equal(guest.importSnapshot(snap), true);

  assert.equal(guest.mode, 'infinity');
  assert.equal(guest.size, 3);
  assert.deepEqual(guest.board, host.board);
  assert.deepEqual(guest.queues, host.queues);
  assert.equal(guest.isShielded(0), true);
  assert.equal(guest.powerUps.X.shield, 0);
  assert.equal(guest.currentPlayer, host.currentPlayer);
});

test('OnlineRoomClient deduplicates messages across transports and syncs full Host<->Guest match', () => {
  const hostReceived = [];
  const guestReceived = [];

  const hostClient = new OnlineRoomClient({
    roomCode: 'K7M9P2',
    role: 'host',
    playerName: 'Navneet',
    brokers: [],
    onMessage: (m) => hostReceived.push(m),
  });
  const guestClient = new OnlineRoomClient({
    roomCode: 'K7M9P2',
    role: 'guest',
    playerName: 'Alex',
    brokers: [],
    onMessage: (m) => guestReceived.push(m),
  });

  // Simulate dual-broker delivery where every sent packet arrives twice (EMQX + HiveMQ)
  const wireDeliver = (sender, receiver, payloadStr) => {
    receiver._handleRaw(payloadStr);
    receiver._handleRaw(payloadStr); // duplicate from 2nd broker must be dropped
    sender._handleRaw(payloadStr);   // self-echo must be ignored
  };

  // Monkey-patch publish delivery to simulate both brokers delivering
  const origHostSend = hostClient.send.bind(hostClient);
  hostClient.send = (type, data) => {
    const id = origHostSend(type, data);
    const pkt = JSON.stringify({ v: 1, id, from: hostClient.peerId, role: 'host', type, ...data });
    wireDeliver(hostClient, guestClient, pkt);
    return id;
  };
  const origGuestSend = guestClient.send.bind(guestClient);
  guestClient.send = (type, data) => {
    const id = origGuestSend(type, data);
    const pkt = JSON.stringify({ v: 1, id, from: guestClient.peerId, role: 'guest', type, ...data });
    wireDeliver(guestClient, hostClient, pkt);
    return id;
  };

  guestClient.send('join', { name: 'Alex' });
  assert.equal(hostReceived.length, 1);
  assert.equal(hostReceived[0].type, 'join');
  assert.equal(hostReceived[0].name, 'Alex');

  const hostEngine = new TicTacPopEngine({ mode: 'classic', powerUpsEnabled: true });
  const guestEngine = new TicTacPopEngine({ mode: 'classic', powerUpsEnabled: true });

  hostClient.send('welcome', { hostName: 'Navneet', snapshot: hostEngine.exportSnapshot() });
  assert.equal(guestReceived.length, 1);
  assert.equal(guestReceived[0].type, 'welcome');

  // Play a full synced game: X(4), O(0), X(1), O(2), X(7) -> X wins [1, 4, 7]
  const moves = [
    ['host', 4],
    ['guest', 0],
    ['host', 1],
    ['guest', 2],
    ['host', 7],
  ];
  for (const [who, idx] of moves) {
    if (who === 'host') {
      assert.equal(hostEngine.placeMark(idx).ok, true);
      hostClient.send('action', { action: 'place', index: idx, snapshot: hostEngine.exportSnapshot() });
      const msg = guestReceived.at(-1);
      assert.equal(guestEngine.placeMark(msg.index).ok, true);
    } else {
      assert.equal(guestEngine.placeMark(idx).ok, true);
      guestClient.send('action', { action: 'place', index: idx, snapshot: guestEngine.exportSnapshot() });
      const msg = hostReceived.at(-1);
      assert.equal(hostEngine.placeMark(msg.index).ok, true);
    }
  }

  assert.equal(hostEngine.winner, 'X');
  assert.equal(guestEngine.winner, 'X');
  assert.deepEqual(hostEngine.winLine, [1, 4, 7]);
  assert.deepEqual(guestEngine.winLine, [1, 4, 7]);

  hostClient.close();
  guestClient.close();
});


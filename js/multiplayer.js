/**
 * Tic-Tac-Pop! Online Multiplayer Room Client
 * Multi-transport real-time room sync:
 *  - Dual public WSS MQTT brokers (EMQX + HiveMQ) for cross-network mobile 4G/5G/Wi-Fi reliability
 *  - BroadcastChannel for instant same-browser tab sync & offline local testing
 *  - Deduplicated message delivery, automatic reconnect on mobile app-switch, and clean host/guest handshake.
 */

import { MqttLiteClient } from './mqtt-lite.js';

// Unambiguous uppercase alphabet (excludes 0/O and 1/I)
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

// Public TLS WebSocket MQTT brokers (redundant pair for maximum uptime across regions & mobile carriers)
export const BROKER_URLS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
];

export function generateRoomCode(length = 6) {
  let code = '';
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const bytes = new Uint8Array(length);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < length; i++) {
      code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
    }
  } else {
    for (let i = 0; i < length; i++) {
      code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
  }
  return code;
}

/**
 * Extracts a clean 4-10 char alphanumeric room code from raw input or a full shareable URL.
 */
export function normalizeRoomCode(rawInput) {
  if (!rawInput || typeof rawInput !== 'string') return '';
  const trimmed = rawInput.trim();

  // If user pasted a full shareable URL, pull the ?room= query param
  try {
    if (/^https?:\/\//i.test(trimmed) || trimmed.includes('?room=')) {
      const urlObj = new URL(trimmed.startsWith('http') ? trimmed : `https://example.com/${trimmed}`);
      const param = urlObj.searchParams.get('room');
      if (param) {
        return param.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
      }
    }
  } catch {
    // Fall through to raw sanitization
  }

  return trimmed.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
}

export function buildShareUrl(roomCode, locationObj = typeof window !== 'undefined' ? window.location : null) {
  const clean = normalizeRoomCode(roomCode);
  if (!locationObj) return `?room=${clean}`;
  const url = new URL(locationObj.href);
  url.searchParams.set('room', clean);
  url.hash = '';
  return url.toString();
}

export class OnlineRoomClient {
  constructor({
    roomCode,
    role, // 'host' (X) | 'guest' (O)
    playerName = 'Player',
    brokers = BROKER_URLS,
    onTransportState,
    onMessage,
  }) {
    this.roomCode = normalizeRoomCode(roomCode);
    this.role = role;
    this.myMark = role === 'host' ? 'X' : 'O';
    this.playerName = (playerName || 'Player').trim().slice(0, 16) || 'Player';
    this.topic = `tictacpop/v1/room/${this.roomCode}`;
    this.peerId = `${role[0]}_${Math.random().toString(36).slice(2, 10)}`;
    this.brokers = brokers;

    this.onTransportState = onTransportState || (() => {});
    this.onMessage = onMessage || (() => {});

    this.seq = 0;
    this.seenIds = new Set();
    this.mqttClients = [];
    this.broadcastChannel = null;
    this.closed = false;
    this.onlineBrokerCount = 0;

    this._onVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        this.reconnectIfNeeded();
      }
    };
  }

  connect() {
    if (this.closed) return;

    // 1. Local BroadcastChannel (instant same-browser multi-tab sync)
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.broadcastChannel = new BroadcastChannel(`tictacpop-room-${this.roomCode}`);
        this.broadcastChannel.onmessage = (e) => {
          if (typeof e.data === 'string') this._handleRaw(e.data);
        };
      } catch {
        this.broadcastChannel = null;
      }
    }

    // 2. Redundant public WSS MQTT brokers
    this.brokers.forEach((url, idx) => {
      const client = new MqttLiteClient(url, {
        clientId: `ttp${idx}_${this.peerId}`,
        topic: this.topic,
        onConnect: () => {
          this._recomputeTransportState();
        },
        onMessage: (_topic, payload) => {
          this._handleRaw(payload);
        },
        onClose: () => {
          this._recomputeTransportState();
        },
      });
      this.mqttClients.push(client);
      client.connect();
    });

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this._onVisibilityChange);
    }

    this._recomputeTransportState();
  }

  _recomputeTransportState() {
    const connectedCount = this.mqttClients.filter((c) => c.connected).length;
    this.onlineBrokerCount = connectedCount;
    this.onTransportState({
      connected: connectedCount > 0 || Boolean(this.broadcastChannel),
      cloudConnected: connectedCount > 0,
      brokerCount: connectedCount,
    });
  }

  reconnectIfNeeded() {
    if (this.closed) return;
    for (const c of this.mqttClients) {
      c.ensureAlive();
    }
  }

  send(type, data = {}) {
    if (this.closed) return null;
    this.seq += 1;
    const msgId = `${this.peerId}:${this.seq}`;
    const envelope = {
      v: 1,
      id: msgId,
      from: this.peerId,
      role: this.role,
      type,
      ts: Date.now(),
      ...data,
    };
    const serialized = JSON.stringify(envelope);

    // Send over every live MQTT broker
    for (const c of this.mqttClients) {
      c.publish(serialized);
    }

    // Mirror over local BroadcastChannel for instant local tab delivery
    if (this.broadcastChannel) {
      try {
        this.broadcastChannel.postMessage(serialized);
      } catch {
        // ignore
      }
    }

    return msgId;
  }

  _handleRaw(payloadStr) {
    if (this.closed) return;
    let msg;
    try {
      msg = JSON.parse(payloadStr);
    } catch {
      return;
    }

    if (!msg || !msg.id || !msg.from || msg.from === this.peerId) return;
    if (this.seenIds.has(msg.id)) return;

    this.seenIds.add(msg.id);
    // Keep deduplication cache bounded
    if (this.seenIds.size > 400) {
      const first = this.seenIds.values().next().value;
      this.seenIds.delete(first);
    }

    this.onMessage(msg);
  }

  close() {
    if (this.closed) return;
    try {
      this.send('leave', { name: this.playerName });
    } catch {
      // ignore
    }
    this.closed = true;

    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this._onVisibilityChange);
    }

    for (const c of this.mqttClients) {
      c.disconnect();
    }
    this.mqttClients = [];

    if (this.broadcastChannel) {
      try {
        this.broadcastChannel.close();
      } catch {
        // ignore
      }
      this.broadcastChannel = null;
    }
  }
}

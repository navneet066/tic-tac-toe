/**
 * Minimal, zero-dependency RFC/OASIS MQTT 3.1.1 over WebSocket client.
 * Works natively in mobile Safari, Android Chrome, desktop browsers, and Node.js.
 */

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export function encodeRemainingLength(length) {
  const bytes = [];
  let x = length;
  do {
    let encodedByte = x % 128;
    x = Math.floor(x / 128);
    if (x > 0) encodedByte |= 128;
    bytes.push(encodedByte);
  } while (x > 0);
  return bytes;
}

export function decodeRemainingLength(buffer, offset = 1) {
  let multiplier = 1;
  let value = 0;
  let idx = offset;
  let byte = 0;
  do {
    if (idx >= buffer.length) return null; // incomplete header
    byte = buffer[idx++];
    value += (byte & 127) * multiplier;
    multiplier *= 128;
    if (multiplier > 128 * 128 * 128 * 128) {
      throw new Error('Malformed MQTT remaining length');
    }
  } while ((byte & 128) !== 0);
  return { length: value, headerBytes: idx - offset + 1 };
}

function encodeUtf8String(str) {
  const bytes = textEncoder.encode(str);
  const out = new Uint8Array(2 + bytes.length);
  out[0] = (bytes.length >> 8) & 0xff;
  out[1] = bytes.length & 0xff;
  out.set(bytes, 2);
  return out;
}

function concatBytes(parts) {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const p of parts) {
    out.set(p, pos);
    pos += p.length;
  }
  return out;
}

export function buildConnectPacket(clientId, keepAliveSec = 25) {
  const protocolName = encodeUtf8String('MQTT');
  const protocolLevel = new Uint8Array([0x04]); // MQTT 3.1.1
  const connectFlags = new Uint8Array([0x02]); // Clean Session
  const keepAlive = new Uint8Array([(keepAliveSec >> 8) & 0xff, keepAliveSec & 0xff]);
  const clientIdBytes = encodeUtf8String(clientId);

  const body = concatBytes([protocolName, protocolLevel, connectFlags, keepAlive, clientIdBytes]);
  const remLen = new Uint8Array(encodeRemainingLength(body.length));
  return concatBytes([new Uint8Array([0x10]), remLen, body]);
}

export function buildSubscribePacket(packetId, topic) {
  const idBytes = new Uint8Array([(packetId >> 8) & 0xff, packetId & 0xff]);
  const topicBytes = encodeUtf8String(topic);
  const qosByte = new Uint8Array([0x00]); // QoS 0
  const body = concatBytes([idBytes, topicBytes, qosByte]);
  const remLen = new Uint8Array(encodeRemainingLength(body.length));
  return concatBytes([new Uint8Array([0x82]), remLen, body]);
}

export function buildPublishPacket(topic, payloadStr) {
  const topicBytes = encodeUtf8String(topic);
  const payloadBytes = textEncoder.encode(payloadStr);
  const body = concatBytes([topicBytes, payloadBytes]);
  const remLen = new Uint8Array(encodeRemainingLength(body.length));
  return concatBytes([new Uint8Array([0x30]), remLen, body]);
}

export function buildPubAckPacket(packetId) {
  return new Uint8Array([0x40, 0x02, (packetId >> 8) & 0xff, packetId & 0xff]);
}

export function buildPingReqPacket() {
  return new Uint8Array([0xc0, 0x00]);
}

export function buildDisconnectPacket() {
  return new Uint8Array([0xe0, 0x00]);
}

/**
 * Parse zero or more complete MQTT packets from an incoming byte buffer.
 * Returns { packets, rest }.
 */
export function parseMqttPackets(buffer) {
  const packets = [];
  let offset = 0;

  while (offset < buffer.length) {
    if (buffer.length - offset < 2) break;
    const firstByte = buffer[offset];
    const packetType = firstByte >> 4;
    const rem = decodeRemainingLength(buffer, offset + 1);
    if (!rem) break;

    const totalLen = rem.headerBytes + rem.length;
    if (buffer.length - offset < totalLen) break; // wait for more bytes

    const payloadStart = offset + rem.headerBytes;
    const packetEnd = offset + totalLen;

    if (packetType === 2) {
      // CONNACK
      const returnCode = buffer[payloadStart + 1];
      packets.push({ type: 'connack', returnCode });
    } else if (packetType === 3) {
      // PUBLISH
      const qos = (firstByte >> 1) & 0x03;
      const topicLen = (buffer[payloadStart] << 8) | buffer[payloadStart + 1];
      const topicStart = payloadStart + 2;
      const topicEnd = topicStart + topicLen;
      const topic = textDecoder.decode(buffer.subarray(topicStart, topicEnd));
      let msgStart = topicEnd;
      let packetId = null;
      if (qos > 0) {
        packetId = (buffer[msgStart] << 8) | buffer[msgStart + 1];
        msgStart += 2;
      }
      const payload = textDecoder.decode(buffer.subarray(msgStart, packetEnd));
      packets.push({ type: 'publish', topic, payload, qos, packetId });
    } else if (packetType === 9) {
      packets.push({ type: 'suback' });
    } else if (packetType === 13) {
      packets.push({ type: 'pingresp' });
    }

    offset = packetEnd;
  }

  return {
    packets,
    rest: offset === 0 ? buffer : buffer.slice(offset),
  };
}

export class MqttLiteClient {
  constructor(url, { clientId, topic, onConnect, onMessage, onClose } = {}) {
    this.url = url;
    this.clientId = clientId || `ttp_${Math.random().toString(36).slice(2, 12)}`;
    this.topic = topic;
    this.onConnect = onConnect;
    this.onMessage = onMessage;
    this.onClose = onClose;

    this.ws = null;
    this.connected = false;
    this.closedByUser = false;
    this.recvBuffer = new Uint8Array(0);
    this.pingTimer = null;
    this.reconnectTimer = null;
    this.reconnectAttempts = 0;
    this.packetId = 1;
  }

  connect() {
    if (this.closedByUser) return;
    if (typeof WebSocket === 'undefined') return;

    this._cleanupSocket();

    try {
      const ws = new WebSocket(this.url, ['mqtt']);
      ws.binaryType = 'arraybuffer';
      this.ws = ws;

      ws.onopen = () => {
        if (this.ws !== ws || this.closedByUser) return;
        this.recvBuffer = new Uint8Array(0);
        ws.send(buildConnectPacket(this.clientId, 25));
      };

      ws.onmessage = (event) => {
        if (this.ws !== ws || this.closedByUser) return;
        const incoming = new Uint8Array(event.data);
        const combined = concatBytes([this.recvBuffer, incoming]);
        let parsed;
        try {
          parsed = parseMqttPackets(combined);
        } catch {
          ws.close();
          return;
        }
        this.recvBuffer = parsed.rest;

        for (const pkt of parsed.packets) {
          if (pkt.type === 'connack' && pkt.returnCode === 0) {
            this.connected = true;
            this.reconnectAttempts = 0;
            if (this.topic) {
              this.packetId = (this.packetId % 65000) + 1;
              ws.send(buildSubscribePacket(this.packetId, this.topic));
            }
            this._startPing();
            if (this.onConnect) this.onConnect();
          } else if (pkt.type === 'publish') {
            if (pkt.qos === 1 && pkt.packetId !== null) {
              ws.send(buildPubAckPacket(pkt.packetId));
            }
            if (this.onMessage) this.onMessage(pkt.topic, pkt.payload);
          }
        }
      };

      ws.onerror = () => {
        // onclose handles reconnect
      };

      ws.onclose = () => {
        if (this.ws !== ws) return;
        const wasConnected = this.connected;
        this.connected = false;
        this._stopPing();
        if (wasConnected && this.onClose) this.onClose();
        if (!this.closedByUser) this._scheduleReconnect();
      };
    } catch {
      this._scheduleReconnect();
    }
  }

  publish(payloadStr) {
    if (!this.connected || !this.ws || this.ws.readyState !== 1) return false;
    try {
      this.ws.send(buildPublishPacket(this.topic, payloadStr));
      return true;
    } catch {
      return false;
    }
  }

  ensureAlive() {
    if (this.closedByUser) return;
    if (!this.ws || this.ws.readyState > 1) {
      clearTimeout(this.reconnectTimer);
      this.reconnectAttempts = 0;
      this.connect();
    } else if (this.connected) {
      try {
        this.ws.send(buildPingReqPacket());
      } catch {
        this.connect();
      }
    }
  }

  disconnect() {
    this.closedByUser = true;
    clearTimeout(this.reconnectTimer);
    this._stopPing();
    if (this.ws) {
      try {
        if (this.ws.readyState === 1) {
          this.ws.send(buildDisconnectPacket());
        }
        this.ws.close();
      } catch {
        // ignore
      }
    }
    this.ws = null;
    this.connected = false;
  }

  _startPing() {
    this._stopPing();
    this.pingTimer = setInterval(() => {
      if (this.connected && this.ws && this.ws.readyState === 1) {
        try {
          this.ws.send(buildPingReqPacket());
        } catch {
          // reconnect on close
        }
      }
    }, 18000);
  }

  _stopPing() {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  _scheduleReconnect() {
    clearTimeout(this.reconnectTimer);
    const delay = Math.min(12000, 1200 * Math.pow(1.6, this.reconnectAttempts));
    this.reconnectAttempts += 1;
    this.reconnectTimer = setTimeout(() => this.connect(), delay);
  }

  _cleanupSocket() {
    this._stopPing();
    if (this.ws) {
      try {
        this.ws.onopen = null;
        this.ws.onmessage = null;
        this.ws.onerror = null;
        this.ws.onclose = null;
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.connected = false;
  }
}

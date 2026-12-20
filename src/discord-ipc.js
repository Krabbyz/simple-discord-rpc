const { createConnection } = require('node:net');
const { join } = require('node:path');

const HANDSHAKE = 0;
const FRAME = 1;
const CLOSE = 2;
const PING = 3;
const PONG = 4;
const HEADER_SIZE = 8;
const MAX_PAYLOAD_SIZE = 8 * 1024 * 1024;
const MISSING_PIPE_ERRORS = new Set(['ENOENT', 'ECONNREFUSED', 'EBUSY', 'ENXIO']);

function* ipcPaths() {
  const { XDG_RUNTIME_DIR, TMPDIR, TMP, TEMP } = process.env;
  const directories = process.platform === 'win32'
    ? ['\\\\?\\pipe\\']
    : new Set([XDG_RUNTIME_DIR, TMPDIR, TMP, TEMP, '/tmp'].filter(Boolean));

  for (const directory of directories) {
    for (let index = 0; index < 10; index++) {
      const name = `discord-ipc-${index}`;
      yield process.platform === 'win32' ? directory + name : join(directory, name);
    }
  }
}

class DiscordIpc {
  #socket;
  #buffer = Buffer.alloc(0);
  #pending = new Map();
  #nonce = 0;

  constructor(path, signal) {
    this.#socket = createConnection({ path, signal });
    this.#socket.on('data', (chunk) => this.#receive(chunk));
    this.#socket.on('error', (error) => this.#disconnect(error));
    this.closed = new Promise((resolve) => {
      this.#socket.once('close', () => {
        this.#disconnect(new Error('Discord IPC disconnected.'));
        resolve();
      });
    });
  }

  static async connect(applicationId, signal) {
    for (const path of ipcPaths()) {
      signal.throwIfAborted();
      const rpc = new DiscordIpc(path, signal);
      try {
        await rpc.#exchange('ready', HANDSHAKE, { v: 1, client_id: applicationId }, 3000);
        return rpc;
      } catch (error) {
        rpc.close();
        if (!MISSING_PIPE_ERRORS.has(error.code)) throw error;
      }
    }
    throw new Error('Waiting for the Discord desktop client.');
  }

  get connected() {
    return !this.#socket.destroyed;
  }

  request(cmd, args, timeout = 4000) {
    const nonce = String(++this.#nonce);
    return this.#exchange(nonce, FRAME, { cmd, args, nonce }, timeout);
  }

  close() {
    this.#disconnect(new Error('Discord IPC disconnected.'));
  }

  #exchange(key, opcode, message, timeout) {
    if (!this.connected) return Promise.reject(new Error('Discord IPC disconnected.'));

    return new Promise((resolve, reject) => {
      const command = message.cmd ?? 'Handshake';
      const timer = setTimeout(() => finish(new Error(`${command} timed out.`)), timeout);
      const finish = (error, data) => {
        clearTimeout(timer);
        this.#pending.delete(key);
        if (error) reject(error);
        else resolve(data);
      };
      this.#pending.set(key, finish);
      this.#write(opcode, Buffer.from(JSON.stringify(message)));
    });
  }

  #write(opcode, payload) {
    const header = Buffer.alloc(HEADER_SIZE);
    header.writeUInt32LE(opcode, 0);
    header.writeUInt32LE(payload.length, 4);
    this.#socket.write(Buffer.concat([header, payload]));
  }

  #receive(chunk) {
    this.#buffer = Buffer.concat([this.#buffer, chunk]);
    while (this.connected && this.#buffer.length >= HEADER_SIZE) {
      const opcode = this.#buffer.readUInt32LE(0);
      const size = this.#buffer.readUInt32LE(4);
      const end = HEADER_SIZE + size;
      if (size > MAX_PAYLOAD_SIZE) {
        this.#disconnect(new Error('Discord IPC frame exceeded the size limit.'));
        return;
      }
      if (this.#buffer.length < end) return;

      const payload = this.#buffer.subarray(HEADER_SIZE, end);
      this.#buffer = this.#buffer.subarray(end);
      if (opcode === PING) this.#write(PONG, payload);
      if (opcode === FRAME || opcode === CLOSE) this.#handleResponse(opcode, payload);
    }
  }

  #handleResponse(opcode, payload) {
    let message;
    try {
      message = JSON.parse(payload.toString('utf8'));
      if (!message || typeof message !== 'object') throw new Error();
    } catch {
      this.#disconnect(new Error('Discord returned an invalid IPC response.'));
      return;
    }

    if (opcode === CLOSE) {
      this.#disconnect(new Error(`Discord closed the IPC connection (code ${Number(message.code) || 'unknown'}).`));
      return;
    }
    const key = message.nonce ?? (message.evt === 'READY' ? 'ready' : undefined);
    const finish = this.#pending.get(key);
    if (!finish) return;

    if (message.evt === 'ERROR') {
      finish(new Error(`Discord rejected the RPC request (code ${Number(message.data?.code) || 'unknown'}).`));
    } else {
      finish(null, message.data);
    }
  }

  #disconnect(error) {
    this.#socket.destroy();
    for (const finish of this.#pending.values()) finish(error);
    this.#buffer = Buffer.alloc(0);
  }
}

module.exports = { DiscordIpc };

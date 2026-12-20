const { DiscordIpc } = require('./discord-ipc');

const ACTIVITY = { name: 'Visual Studio Code', type: 0 };
const RECONNECT_INTERVAL = 10000;

class Presence {
  #applicationId;
  #report;
  #controller = new AbortController();
  #rpc;
  #timer;
  #shutdown;
  #stopping = false;

  constructor({ applicationId, report }) {
    this.#applicationId = applicationId;
    this.#report = report;
    void this.#publishActivity();
  }

  stop() {
    this.#shutdown ??= this.#clearActivity();
    return this.#shutdown;
  }

  async #publishActivity() {
    try {
      this.#rpc = await DiscordIpc.connect(this.#applicationId, this.#controller.signal);
      if (this.#stopping) return;
      await this.#rpc.request('SET_ACTIVITY', { pid: process.pid, activity: ACTIVITY });
      if (!this.#stopping) this.#report('Connected to Discord.');
      await this.#rpc.closed;
    } catch (error) {
      if (!this.#stopping) this.#report(error.message);
    } finally {
      this.#rpc?.close();
      this.#rpc = undefined;
      if (!this.#stopping) {
        this.#timer = setTimeout(() => void this.#publishActivity(), RECONNECT_INTERVAL);
      }
    }
  }

  async #clearActivity() {
    this.#stopping = true;
    clearTimeout(this.#timer);
    try {
      if (this.#rpc?.connected) {
        await this.#rpc.request('SET_ACTIVITY', { pid: process.pid, activity: null }, 750);
      }
    } catch {
      // The client may have disconnected during shutdown.
    } finally {
      this.#controller.abort();
      this.#rpc?.close();
    }
  }
}

module.exports = { Presence };

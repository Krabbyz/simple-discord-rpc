const vscode = require('vscode');
const { Presence } = require('./presence');

const SECTION = 'simpleDiscordRpc';
const APPLICATION_ID = /^\d{17,20}$/;
let shutdown;

function activate(context) {
  const output = vscode.window.createOutputChannel('Simple Discord RPC');
  let presence;
  let configurationVersion = 0;
  let previousMessage;

  function report(message) {
    if (message === previousMessage) return;
    output.appendLine(message);
    previousMessage = message;
  }

  async function restart() {
    const version = ++configurationVersion;
    await presence?.stop();
    if (version !== configurationVersion) return;
    presence = undefined;

    const applicationId = vscode.workspace.getConfiguration(SECTION).get('applicationId', '').trim();
    if (!APPLICATION_ID.test(applicationId)) {
      report('Set simpleDiscordRpc.applicationId to your Discord Application ID.');
      return;
    }

    presence = new Presence({ applicationId, report });
  }

  shutdown = async () => {
    configurationVersion++;
    await presence?.stop();
  };

  context.subscriptions.push(
    output,
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration(`${SECTION}.applicationId`)) void restart();
    })
  );
  void restart();
}

function deactivate() {
  return shutdown?.();
}

module.exports = { activate, deactivate };

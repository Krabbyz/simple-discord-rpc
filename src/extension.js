const vscode = require('vscode');
const { Presence } = require('./presence');

const APPLICATION_ID = '1584262765843849320';
let presence;

function activate(context) {
  const output = vscode.window.createOutputChannel('Simple Discord RPC');
  context.subscriptions.push(output);
  let previousMessage;

  function report(message) {
    if (message === previousMessage) return;
    output.appendLine(message);
    previousMessage = message;
  }

  presence = new Presence({ applicationId: APPLICATION_ID, report });
}

function deactivate() {
  return presence?.stop();
}

module.exports = { activate, deactivate };

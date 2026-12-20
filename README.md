# Simple Discord RPC

Show **Playing Visual Studio Code** on your Discord profile while VS Code is open.

## Setup

1. Create an application named **Visual Studio Code** in the [Discord Developer Portal](https://discord.com/developers/applications). Copy its **Application ID** from **General Information**.
2. In desktop VS Code, search Settings for `simpleDiscordRpc.applicationId` and paste the ID into your user settings.
3. Run the Discord desktop app and enable [activity sharing](https://support.discord.com/hc/en-us/articles/7931156448919-Activity-Sharing-on-Discord-FAQ).

To run from source, open this folder in desktop VS Code and press **F5**. Setup applies in the Extension Development Host window. To install a packaged build, run **Extensions: Install from VSIX...** in the Command Palette and select the `.vsix` file.

If the activity is missing, open **View → Output** and select **Simple Discord RPC**. The extension reconnects when the Discord desktop client becomes available.
# simple-discord-rpc

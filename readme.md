node version v22.19.0
Step to run mock camara stream
1. Goto vms-app/mediamtx 
2. Run mediamtx
3. set mock camera rtsp stream rtspUrl vms-app/server/config/cameras.json
4. Goto vms-app/tools/mock-camera
5. run ./run-mock.sh
6. npm run server


Run in debug mode:
npm run start:debug
Created the launch file at .vscode/launch.json in your project root (vms-app/.vscode/launch.json).
How to use it
Attach (recommended)
In a terminal: npm run start:debug
In Cursor/VS Code: Run and Debug (Ctrl+Shift+D / Cmd+Shift+D) → choose "Attach to Electron" → Start Debugging (F5).
Electron: Debug
Starts Electron with the debugger from the Run and Debug panel (no need to run npm run start:debug first). Pick "Electron: Debug" and press F5.
The Attach to Electron config is the one that goes with your start:debug script (port 5858).
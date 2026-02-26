const statusEl = document.getElementById("status");

api.onServerStatus((status) => {
  if (status === "started") statusEl.textContent = "Server is started";
  if (status === "stopping") statusEl.textContent = "Server is stop";
});

const ws = new WebSocket("ws://localhost:8000");

function start() {
  const rtsp = document.getElementById("rtsp").value;
  console.log(rtsp);
  ws.send(JSON.stringify({ type: "start", rtsp }));
}

// Zero-dependency WebSocket subscriber for Scintila
const WS_URL = process.argv[2] || "ws://localhost:8080/intgr8/subscriptions";

console.log(`Connecting to ${WS_URL}...`);
const ws = new WebSocket(WS_URL, "graphql-transport-ws");

ws.onopen = () => {
  console.log(" Connected to Scintila Proxy!");
  ws.send(JSON.stringify({ type: "connection_init", payload: {} }));
  ws.send(
    JSON.stringify({
      id: "1",
      type: "subscribe",
      payload: {
        query: "subscription { listenAllNotifyEvent { eventType data } }",
      },
    })
  );
  console.log(" Subscribed to listenAllNotifyEvent. Waiting for incoming mail frames...\n");
};

ws.onmessage = (event) => {
  console.log(" [INCOMING FRAME]:", event.data);
};

ws.onerror = (err) => {
  console.error(" WebSocket error:", err.message || err);
};

ws.onclose = (event) => {
  console.log(` Connection closed (code: ${event.code}, reason: ${event.reason || "none"})`);
  process.exit(0);
};

process.on("SIGINT", () => {
  console.log("\nClosing subscription...");
  ws.close(1000, "Client exited");
  process.exit(0);
});

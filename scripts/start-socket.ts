import { createSubscriber } from "@/infrastructure/redis";
import { loadEnvironment, onShutdown } from "./runtime";
import { createServer } from "http";
import { Server } from "socket.io";
loadEnvironment();
const redis = createSubscriber();
const server = createServer();
const io = new Server(server, { cors: { origin: "*" } });

redis.on("message", (channel, orderId) => {
  if (channel === "order_paid") {
    // 通知客户端
    io.to(orderId).emit("paid", "订单支付成功");
  }
});

// 处理与客户端建立连接
io.on("connection", (socket) => {
  socket.on("join", (orderId) => {
    void socket.join(orderId);
  });
});

onShutdown(async () => {
  redis.disconnect();
  await io.close();
});
void redis
  .subscribe("order_paid")
  .then(() => {
    server.listen(3001, () => {
      console.log("🚀 IO Socket 启动完成...");
    });
  })
  .catch((error) => {
    console.error("订单通知订阅失败", error);
    redis.disconnect();
    process.exitCode = 1;
  });

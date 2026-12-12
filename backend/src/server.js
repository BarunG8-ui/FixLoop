
require("dotenv").config();

const http = require("http");
const mongoose = require("mongoose");

const app = require("./app");
const connectDB = require("./config/db");
const { initializeSocket } = require("./config/socket");
const { ensureDefaultCategories, getSlaPolicy } = require("./services/complaintConfiguration.service");
const { runComplaintSlaSweep } = require("./services/complaintSla.service");
const { validateAuthPolicyEnvironment } = require("./config/authPolicy");

const PORT = process.env.PORT || 5001;

const startServer = async () => {
  try {
    validateAuthPolicyEnvironment();
    if (!process.env.MONGODB_URI) {
      throw new Error("MONGODB_URI is missing in .env");
    }

    if (!process.env.JWT_SECRET) {
      throw new Error("JWT_SECRET is missing in .env");
    }

    await connectDB();
    await ensureDefaultCategories();
    await getSlaPolicy();

    const server = http.createServer(app);

    // Initialize Socket.IO
    const io = initializeSocket(server);
    const slaTimer = setInterval(() => {
      runComplaintSlaSweep().catch((error) => console.error("[COMPLAINT SLA] Sweep failed:", error.message));
    }, 60 * 60 * 1000);
    slaTimer.unref();
    runComplaintSlaSweep().catch((error) => console.error("[COMPLAINT SLA] Initial sweep failed:", error.message));

    server.listen(PORT, () => {
      console.log("--------------------------------");
      console.log("FixLoop Backend Started");
      console.log(`Port: ${PORT}`);
      console.log(`URL: http://localhost:${PORT}`);
      console.log(`Health: http://localhost:${PORT}/api/health`);
      console.log("Socket.IO: Enabled");
      console.log("--------------------------------");
    });

    let shuttingDown = false;

    const shutdown = async (signal) => {
      if (shuttingDown) return;
      shuttingDown = true;
      clearInterval(slaTimer);

      console.log(`${signal} received. Shutting down...`);

      io.close(async () => {
        try {
          await mongoose.disconnect();
          console.log("MongoDB disconnected");
          process.exit(0);
        } catch (error) {
          console.error("Shutdown error:", error);
          process.exit(1);
        }
      });
    };

    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);

  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
};

startServer();

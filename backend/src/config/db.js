
const mongoose = require("mongoose");

const classifyConnectionError = (error) => {
  const code = error?.code;
  const codeName = error?.codeName;
  const name = error?.name;
  const message = typeof error?.message === "string" ? error.message : "";

  if (code === 18 || codeName === "AuthenticationFailed" || /bad auth|authentication failed/i.test(message)) {
    return "authentication";
  }

  if (
    name === "MongooseServerSelectionError" ||
    name === "MongoNetworkError" ||
    name === "MongoServerSelectionError" ||
    ["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "ENOTFOUND", "EAI_AGAIN"].includes(code)
  ) {
    return "network";
  }

  return "configuration_or_driver";
};

const connectDB = async () => {
  try {
    // Check MongoDB connection string
    const mongoUri = process.env.MONGODB_URI?.trim();

    if (!mongoUri) {
      throw new Error(
        "MONGODB_URI is missing. Please configure it in Render Environment Variables."
      );
    }

    // Connect to MongoDB Atlas
    const connection = await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 15000,
      connectTimeoutMS: 15000,
      socketTimeoutMS: 45000,
      maxPoolSize: 10,
      minPoolSize: 0,
      retryWrites: true,
    });

    // Successful connection
    console.log("--------------------------------------");
    console.log("       FIXLOOP DATABASE CONNECTED");
    console.log("--------------------------------------");
    console.log(`MongoDB Host: ${connection.connection.host}`);
    console.log(`Database: ${connection.connection.name}`);
    console.log(`Connection State: ${connection.connection.readyState}`);
    console.log("--------------------------------------");

    return connection;

  } catch (error) {
    const category = classifyConnectionError(error);
    console.error("--------------------------------------");
    console.error("       MONGODB CONNECTION FAILED");
    console.error("--------------------------------------");
    console.error(`Failure type: ${category}`);
    if (category === "authentication") {
      console.error("Atlas rejected the database credentials. Check the Render MONGODB_URI value, encoded username/password, and Atlas database user's password and role.");
    } else if (category === "network") {
      console.error("MongoDB could not be reached. Check the Atlas cluster status, DNS/network access list, and outbound connectivity.");
    } else {
      console.error("Check the MongoDB URI format and driver configuration.");
    }
    console.error("--------------------------------------");

    // Log the original driver error safely for deployment diagnostics.
    const safeMessage = String(error?.message || "Unknown error")
      .replace(/mongodb(?:\+srv)?:\/\/[^\s"'`]+/gi, "[REDACTED_MONGODB_URI]")
      .replace(/(password|passwd|pwd)=([^&\s]+)/gi, "$1=[REDACTED]");

    console.error(`Original error name: ${error?.name || "Unknown"}`);
    console.error(`Original error code: ${error?.code ?? "None"}`);
    console.error(`Original error message: ${safeMessage}`);

    const safeError = new Error(`MongoDB ${category} failure`);
    safeError.code = error?.code;
    safeError.name = error?.name || "MongoConnectionError";
    throw safeError;
  }
};

module.exports = connectDB;

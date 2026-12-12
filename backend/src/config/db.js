
const mongoose = require("mongoose");

const connectDB = async () => {
  try {
    // Check MongoDB connection string
    const mongoUri = process.env.MONGODB_URI;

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
    console.error("--------------------------------------");
    console.error("       MONGODB CONNECTION FAILED");
    console.error("--------------------------------------");
    console.error("Error:", error.message);
    console.error("--------------------------------------");

    throw error;
  }
};

module.exports = connectDB;

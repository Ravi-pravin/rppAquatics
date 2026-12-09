import mongoose from 'mongoose';
import env from './env.js';
import { redactSensitiveData } from '../utils/redact.js';

const CONNECTION_OPTIONS = {
  serverSelectionTimeoutMS: 10000,
  connectTimeoutMS: 10000,
  socketTimeoutMS: 45000,
  maxPoolSize: 10,
};

let connectionPromise = null;
let listenersRegistered = false;

const logConnectionError = (error) => {
  const message = redactSensitiveData(error?.message || 'Unknown MongoDB error', [env.mongodbUri]);
  console.error(`MongoDB connection error: ${message}`);
};

const registerConnectionListeners = () => {
  if (listenersRegistered) {
    return;
  }

  listenersRegistered = true;

  mongoose.connection.on('error', logConnectionError);
  mongoose.connection.on('disconnected', () => {
    connectionPromise = null;
    console.error('MongoDB disconnected.');
  });
  mongoose.connection.on('reconnected', () => {
    console.log('MongoDB reconnected.');
  });
};

export const connectToDatabase = async () => {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (connectionPromise) {
    return connectionPromise;
  }

  registerConnectionListeners();

  connectionPromise = mongoose
    .connect(env.mongodbUri, CONNECTION_OPTIONS)
    .then(() => {
      console.log('MongoDB connected successfully.');
      return mongoose.connection;
    })
    .catch((error) => {
      connectionPromise = null;
      throw error;
    });

  return connectionPromise;
};

export const disconnectFromDatabase = async () => {
  connectionPromise = null;

  if (mongoose.connection.readyState === 0) {
    return;
  }

  await mongoose.disconnect();
  console.log('MongoDB connection closed.');
};

export const isDatabaseConnected = () => mongoose.connection.readyState === 1;

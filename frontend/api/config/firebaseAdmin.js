const { cert, getApps, initializeApp } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');
//require('dotenv').config();

function parseServiceAccount(raw) {
  if (!raw) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON is missing');
  }

  // Handle both inline JSON and JSON with literal newlines.
  const attempts = [
    raw,
    raw.replace(/\n/g, '\\n'), // when the key was pasted with real newlines
  ];

  for (const candidate of attempts) {
    try {
      return JSON.parse(candidate);
    } catch {
      // cooked
    }
  }

  throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON could not be parsed');
}

// Initialize Firebase Admin if not already initialized
if (getApps().length === 0) {
  const serviceAccount = parseServiceAccount(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);

  initializeApp({
    credential: cert(serviceAccount),
    projectId: process.env.FIREBASE_PROJECT_ID,
    databaseURL: `https://${process.env.FIREBASE_PROJECT_ID}.firebaseio.com`,
  });

  console.log('Firebase Admin initialized');
}

const db = getFirestore();
const auth = getAuth();

async function isEmailRegistered(email) {
  try {
    await auth.getUserByEmail(email);
    return true;
  } catch (error) {
    if (error.code === 'auth/user-not-found') return false;
    throw error;
  }
}

module.exports = { db, auth, FieldValue, isEmailRegistered };

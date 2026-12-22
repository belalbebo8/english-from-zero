/* Firebase web config — project english-from-zero-app (Spark plan, free).
 *
 * These six values are public identifiers, not secrets: they name the project and the
 * web app. What protects a learner's data is the Firestore rule in firestore.rules,
 * which only lets a signed-in user read their own document.
 */
window.EFZ_FIREBASE = {
  apiKey: 'AIzaSyDnL5kih-BRaZMXZ8Ee4rR5KUWMpjAkvS4',
  authDomain: 'english-from-zero-app.firebaseapp.com',
  projectId: 'english-from-zero-app',
  storageBucket: 'english-from-zero-app.firebasestorage.app',
  messagingSenderId: '567524881686',
  appId: '1:567524881686:web:c9ff3482eb9d2084230c37'
};

/* one flag the app checks, so nothing has to look at the values above */
window.EFZ_FIREBASE_READY = !/PASTE_/.test(JSON.stringify(window.EFZ_FIREBASE));

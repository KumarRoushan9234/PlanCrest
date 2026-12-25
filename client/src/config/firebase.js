let ready;

/**
 * Firebase is large and only Google sign-in needs it. It downloads when the button appears, not on
 * the click: browsers block a popup that opens after a long download.
 */
export const loadFirebaseAuth = (settings) => {
  ready ??= Promise.all([import("firebase/app"), import("firebase/auth")]).then(([{ initializeApp }, auth]) => ({
    ...auth,
    client: auth.getAuth(initializeApp(settings)),
  }));
  return ready;
};

/** Opens Google's popup and returns a token for the server to verify. The server's cookie is the session, not Firebase's. */
export const getGoogleIdToken = async (settings) => {
  const { client, signInWithPopup, signOut, GoogleAuthProvider } = await loadFirebaseAuth(settings);
  const { user } = await signInWithPopup(client, new GoogleAuthProvider());
  const token = await user.getIdToken();
  await signOut(client);
  return token;
};

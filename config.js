// ===== Réglages de connexion =====
// "firebase" : la configuration du projet Firebase (pas un secret : la sécurité vient des règles Firestore).
// "people" : l'empreinte SHA-256 de chaque adresse Gmail autorisée (minuscules), pour ne pas
// publier les adresses elles-mêmes sur GitHub. Les adresses en clair ne sont que dans les règles Firestore.
window.BF_CONFIG = {
  firebase: {
    apiKey: "AIzaSyDbNN2n-LHFdquqiSvLWi9PAt5CEQyReJU",
    authDomain: "budget-familial-36736.firebaseapp.com",
    projectId: "budget-familial-36736",
    storageBucket: "budget-familial-36736.firebasestorage.app",
    messagingSenderId: "33218034164",
    appId: "1:33218034164:web:2ce412a2cd9f3a7881e1a1"
  },
  people: {
    r: "c440c4b425d8a6fd72eaaf2804c1bebbf8cebb51f054f699c0422fd8a418c83a",   // Razik
    k: "2caf95636f3d61a1dafc4937fa22e2f32dd3864374479eb9b7a721468be870f6"    // Kahina
  }
};

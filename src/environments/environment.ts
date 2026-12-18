export const environment = {
    production: true,
    apiUrl: 'https://wanderlust-backend-8qn5.onrender.com/api',
    // Google Maps JavaScript key for the website: it only draws maps. Place
    // searches go through our server (PlaceLookupService). Restricted in Google
    // Cloud to the site's domains (and localhost) and to Maps JavaScript, so
    // it's safe to ship in the page (it's visible there anyway).
    googleMapsApiKey: 'AIzaSyCwhKwjQOuchmv6Be0kCf8QXlSLadKIEKA',
    firebase: {
        apiKey: 'AIzaSyASmRKKGVmkcV91-EM2yvosFKq1C1kgX-w',
        // Sign-in runs on our own address (Render proxies /__/auth and /__/firebase
        // to wanderlust-35cd9.firebaseapp.com), so Google shows wayraa.com and
        // iPhone sign-in (redirect) keeps its result.
        authDomain: 'wayraa.com',
        projectId: 'wanderlust-35cd9',
        storageBucket: 'wanderlust-35cd9.firebasestorage.app',
        messagingSenderId: '379966737355',
        appId: '1:379966737355:web:ac5ec8dbe0474db1a8c44e'
    }
};

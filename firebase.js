/* Same Firebase project as the public Nexoshxana website. */
const firebaseConfig = {
  apiKey: "AIzaSyDt1gQE-em7WUWvYMebk3hCkXiQi87vegA",
  authDomain: "nexoshxana.firebaseapp.com",
  databaseURL: "https://nexoshxana-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "nexoshxana",
  storageBucket: "nexoshxana.firebasestorage.app",
  messagingSenderId: "838303023775",
  appId: "1:838303023775:web:410e177ddbfd6d985858aa",
  measurementId: "G-72RVXKBDW1"
};
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const rtdb = firebase.database();
const db = firebase.firestore();

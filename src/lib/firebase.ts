import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";

// ここにFirebase画面の「const firebaseConfig = {」から「};」までを貼る

const firebaseConfig = {
  apiKey: "AIzaSyCAKFFFCmkJ8roIl2AeuG1sOImlS6Yu6rw",
  authDomain: "uttc-c10-aika-okemoto-2ebc45.firebaseapp.com",
  projectId: "uttc-c10-aika-okemoto-2ebc45",
  storageBucket: "uttc-c10-aika-okemoto-2ebc45.firebasestorage.app",
  messagingSenderId: "837697756080",
  appId: "1:837697756080:web:eb9b49ea97e919f17bd475",
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

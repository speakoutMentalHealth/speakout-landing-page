import {auth} from './firebase-config.js';
import {onAuthStateChanged,signOut} from 'https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js';
import {clearAccountHints} from './account-session.js?v=20261223-course6';

export const observeAccount=(listener,onError)=>onAuthStateChanged(auth,listener,onError);
export const leaveAccount=()=>{clearAccountHints();return signOut(auth);};

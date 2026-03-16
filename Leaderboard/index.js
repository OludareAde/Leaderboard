const userInfo = document.getElementById("userInfo");
const loginPrompt = document.getElementById("loginprompt");
const userDisplayName = document.getElementById("userDisplayName");

let currentUser = null;
let authToken = null;
let userStr = null;

function initializeAuth() {
	authToken = localStorage.getItem("authToken");
	userStr = localStorage.getItem("currentUser");
	if (authToken && userStr) {
		currentUser = JSON.parse(userStr);
		showUserInfo();
	
	} else {
		showLoginPrompt();
	}
}

function showUserInfo() {
	userDisplayName.textContent = currentUser.displayName;
	userInfo.style.display = "flex";
	loginPrompt.style.display = "none";
	const signInbutton = document.getElementById("sign")
	signInbutton.textContent = 'sign out';
	
}
function showLoginPrompt() {
	userInfo.style.display = "none";
	loginPrompt.style.display = "block";
}



function logout() {
	localStorage.removeItem("authToken");
	localStorage.removeItem("currentUser");
	window.location.reload();
}

function init() {
	document.addEventListener("DOMContentLoaded", () => {
		initializeAuth();
	});
}


init()

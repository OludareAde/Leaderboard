const API_BASE_URL = "http://localhost:9100";

const token = localStorage.getItem("authToken");
if (token) {
	fetch(`${API_BASE_URL}/api/auth/verify`, {
		headers: {
			Authorization: `Bearer ${token}`,
		},
	}).then((response) => {
		if (response.ok) {
			window.location.href = "/index2.html";
			return;
		}
		localStorage.removeItem("authToken");
		localStorage.removeItem("currentUser");
	});
}
function getListofUsers() {
	fetch(`${API_BASE_URL}/api/users`)
		.then((response) => response.json())
		.then((users) => {
			const userList = document.getElementById("userList");
			console.log(users);
			userList.innerHTML = users
				.map(
					(user) =>
						`<div class="user-item">
                        <div class="user-info">
                            <span>${user.displayName} (@${user.username})</span>
                        </div>
                        <span class="password-hint">${user.password}</span>
                    </div>`,
				)
				.join("");
		});
}
getListofUsers();

function showError(message) {
	const errorElement = document.getElementById("errorMessage");
	errorElement.textContent = message;
	errorElement.style.display = "block";
}

function hideError() {
	const errorElement = document.getElementById("errorMessage");
	errorElement.style.display = "none";
}

function login() {
	document.getElementById("loginForm").addEventListener("submit", async (e) => {
		e.preventDefault();
		hideError();

		const loginBtn = document.getElementById("loginbtn");
		const username = document.getElementById("username").value.trim();
		const password = document.getElementById("password").value;

		if (!username || !password) {
			showError("Please enter both username and password");
			return;
		}

		loginBtn.disabled = true;
		loginBtn.textContent = "Signing in ...";

		try {
			const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
				method: "POST",
				headers: {
					"Content-type": "application/json",
				},
				body: JSON.stringify({ username, password }),
			});

			const data = await response.json();
			console.log(data);

			if (response.ok) {
				localStorage.setItem("authToken", data.token);
				localStorage.setItem("currentUser", JSON.stringify(data.user));
				window.location.href = `${API_BASE_URL}/index2.html`;
			} else {
				showError(data.error || "Login Failed");
			}
		} catch (err) {
			console.error("Login error", err);
			showError("Network error. Please try again");
		} finally {
			loginBtn.disabled = false;
			loginBtn.textContent = "Sign In";
		}
	});
}

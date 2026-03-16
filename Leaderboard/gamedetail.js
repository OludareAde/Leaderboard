let currentUser = null;
let authToken = null;
let gameId = null;

function initializeAuth() {
	authToken = localStorage.getItem("authToken");
	const userStr = localStorage.getItem("currentUser");

	if (authToken && userStr) {
		currentUser = JSON.parse(userStr);
		showUserinfo();
	} else {
		showAuthRequired();
	}
}

function showUserinfo() {
	const userInfo = document.getElementById("userinfo");
	const userDisplayName = document.getElementById("userDisplayName");

	userDisplayName.textContent = currentUser.displayName;
	userInfo.style.display = "flex";
}

function logout() {
	localStorage.removeItem("authToken");
	localStorage.removeItem("currentUser");
	window.location.href = "./login.html";
}

function showAuthRequired() {
	const chatContent = document.getElementById("chatContent");
	chatContent.innerHTML = ` <div class="auth-required">
                    <p>Log in to chat about this game.</p>
                    <a href="./login.html" class="login-prompt">Sign In</a>
                </div>
            `;
}

function initializeChat() {
	gameId = getGameIdFromUrl();
	if (!gameId) return;

	loadChatHistory();
	setupChatInterface();
}

async function loadChatHistory() {
	try {
		const response = await fetch(`/api/game/${gameId}/chat`, {
			headers: {
				Authorization: `Bearer ${authToken}`,
			},
		});

		if (response.ok) {
			const messages = await response.json();
			displayChatMessages(messages);
		}
	} catch (error) {
		console.error("Error loading chat history:", error);
	}
}

function setupChatInterface() {
	const chatContent = document.getElementById("chatContent");
	chatContent.innerHTML = `
                <div class="chat-messages" id="chatMessages">
                    <!-- Messages will appear here -->
                </div>
                <div class="chat-input">
                    <form class="chat-input-form" id="chatForm">
                        <textarea 
                            class="chat-input-field" 
                            id="chatInput" 
                            placeholder="Type a message..." 
                            rows="1"
                        ></textarea>
                        <button type="submit" class="chat-send-btn" id="sendBtn">Send</button>
                    </form>
                </div>
            `;

	const chatForm = document.getElementById("chatForm");
	const chatInput = document.getElementById("chatInput");

	chatInput.addEventListener("input", function () {
		this.style.height = "auto";
		this.style.height = Math.min(this.scrollHeight, 100) + "px";
	});

	chatInput.addEventListener("keypress", function (e) {
		if (e.key === "Enter" && !e.shiftKey) {
			e.preventDefault();
			chatForm.dispatchEvent(new Event("submit"));
		}
	});

	chatForm.addEventListener("submit", sendMessage);
}

async function sendMessage(e) {
	e.preventDefault();
	const chatInput = document.getElementById("chatInput");
	const sendBtn = document.getElementById("sendBtn");
	const message = chatInput.value.trim();

	if (!message) return;

	sendBtn.disabled = true;
	try {
		const gameDetailPage = window.gameDetailPageInstance;
		const hasWebSocket =
			gameDetailPage &&
			gameDetailPage.ws &&
			gameDetailPage.ws.readyState === WebSocket.OPEN;

		if (hasWebSocket) {
			gameDetailPage.ws.send(
				JSON.stringify({
					type: "chatMessage",
					gameId: gameId,
					text: message,
				}),
			);

			const tempMessage = {
				userId: currentUser.id,
				displayName: currentUser.displayName,
				message: message,
				timestamp: new Date().toISOString(),
			};

			displayChatMessages(tempMessage);
		} else {
			const response = await fetch(`/api/game/${gameId}/chat`, {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					Authorization: `Bearer ${authToken}`,
				},
				body: JSON.stringify({ message }),
			});
			if (response.ok) {
				const chatMessage = await response.json();
				displayChatMessages(chatMessage);
			} else {
				throw new Error("HTTP request failed");
			}
		}
		chatInput.value = "";
		chatInput.style.height = "auto";
	} catch (error) {
		console.error("Error sending message:", error);
	} finally {
		sendBtn.disabled = false;
	}
}

function displayChatMessages(messages) {
	const chatMessages = document.getElementById("chatMessages");
	if (!chatMessages) return;

	chatMessages.innerHTML = messages.map((msg) =>
		createMessageHTML(msg).join(""),
	);
	scrollToBottom();
}

function displayChatMessage(message) {
	const chatMessages = document.getElementById("chatMessages");
	if (!chatMessages) return;

	const messageElement = document.createElement("div");
	messageElement.innerHTML = createMessageHTML(message);
	chatMessages.appendChild(messageElement.firstElementChild);
	scrollToBottom();
}

function createMessageHTML(message) {
	return ` 
    <div class='chat-message'>
    <strong>${escapeHtml(message.displayName)}: </strong> ${escapeHtml(message.message)}
    <div>`;
}

function scrollToBottom() {
	const chatMessages = document.getElementById("chatMessages");
	if (chatMessages) {
		chatMessages.scrollTop = chatMessages.scrollHeight;
	}
}

function escapeHtml(text) {
	const div = document.createElement("div");
	div.textContent = text;
	return div.innerHTML;
}

function getGameIdFromUrl() {
	const urlParams = new URLSearchParams(window.location.search);
	return parseInt(urlParams.get("id"));
}

window.handleChatMessage = function (data) {
	if (data.type === "chatMessage" && data.gameId === gameId) {
		const isOwnMessage = currentUser && data.message.userId === currentUser.id;

		if (isOwnMessage) {
			return;
		}

		displayChatMessage(data.message);
	} else if (data.type === "authenticated") {
		console.log("WebSocket authenticated successfully");
	} else if (data.type === "authError") {
		console.error("WebSocket authenticated failed");
		logout();
	}

	document.addEventListener("DOMContentLoaded", () => {
		initializeAuth();
	});
};

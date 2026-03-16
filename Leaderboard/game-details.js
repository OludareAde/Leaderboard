const getQuarterDisplay = (quarter) => {
	const quarterMap = {
		Q1: "1st Quarter",
		Q2: "2nd Quarter",
		Q3: "3rd Quarter",
		Q4: "4th Quarter",
		HALF: "Halftime",
		OT: "Overtime",
		FINAL: "Final",
	};

	return quarterMap[quarter] || quarter;
};
const getLastActionHtml = (game) => {
	if (!game.lastAction || !game.showAction) {
		return `<div class="large-last-action">Game in Progress....</div>`;
	}

	return `<div class="large-last-action">${game.lastAction}</div>`;
};

const createGameDetailView = (game, wsConnected) => {
	const statusClass =
		game.quarter === "FINAL"
			? "final"
			: game.quarter === "HALF"
				? "halftime"
				: "";

	return `
      <div class="game-detail-card">
          <div class="game-detail-header">
              <div class="game-status ${statusClass}">${game.quarter}</div>
              <div class="game-clock">${game.clock}</div>
          </div>
          
          <div class="team-scores">
              <div class="team">
                  <div class="team-name">${game.team1.name}</div>
                  <div class="team-score">${game.team1.score}</div>
              </div>
              
              <div class="vs">vs</div>
              
              <div class="team">
                  <div class="team-name">${game.team2.name}</div>
                  <div class="team-score">${game.team2.score}</div>
              </div>
          </div>
          
          
          <div class="game-time">
             <div class="clock">${game.clock}</div>
             <div class="quarter">${getQuarterDisplay(game.quarter)}</div>
          </div>
          ${getLastActionHtml(game)}
  
        </div>
  `;
};

const createGameDetailPage = () => {
	let lastUpdate = null;
	let ws = null;
	let pollingInterval = null;
	let game = null;
	let gameId = null;

	let isAuthenticated = false;
	const apiBaseUrl = "http://localhost:9100/api";
	const wsUrl = "ws://localhost:9100";

	const updateConnectionStatus = (status, className = "") => {
		const statusEl = document.getElementById("connectionStatus");
		const dotEl = document.getElementById("connectionDot");
		const headerEl = document.querySelector("header");

		statusEl.textContent = status;
		statusEl.className = className;

		if (className === "connected") {
			dotEl.textContent = "🟢";
			dotEl.className = "connected";
			headerEl.className = "";
			document.body.className = "";
		} else if (className === "disconnected") {
			dotEl.textContent = "🔴";
			dotEl.className = "disconnected";
			headerEl.className = "disconnected";
			document.body.className = "disconnected";
		} else {
			dotEl.textContent = "🟡";
			dotEl.className = "";
			headerEl.className = "";
			document.body.className = "";
		}
	};

	const updateLastUpdateTime = () => {
		lastUpdate = new Date();
		const lastUpdateEl = document.getElementById("lastUpdate");
		lastUpdateEl.textContent = `Last updated: ${lastUpdate.toLocaleTimeString()}`;
	};

	const showLoading = () => {
		const gameDetails = document.getElementById("gameDetails");
		gameDetails.innerHTML = '<div class="loading">Loading game...</div>';
	};

	const showError = (message) => {
		const gameDetails = document.getElementById("gameDetails");
		gameDetails.innerHTML = `<div class="error">${message}</div>`;
	};

	const updateGame = (gameData, updateSource = "unknown") => {
		const actionChanged = !game || game.lastAction !== gameData.lastAction;

		gameData.lastUpdateSource = updateSource;
		gameData.lastUpdateTime = Date.now();
		gameData.isNewAction = actionChanged && gameData.showAction;
		game = gameData;

		const gameTitle = document.getElementById("gameTitle");
		gameTitle.textContent = `${game.team1.name} vs ${game.team2.name}`;
	};

	const renderGameDetail = () => {
		const gameDetails = document.getElementById("gameDetails");

		if (!game) {
			showLoading();
			return;
		}

		const wsConnected = ws?.readyState === WebSocket.OPEN;
		gameDetails.innerHTML = createGameDetailView(game, wsConnected);
	};

	const handleWebSocketMessage = (data) => {
		if (data.type === "gameUpdate" && data.game.id === gameId) {
			updateGame(data.game, "websocket");
			updateLastUpdateTime();
			renderGameDetail();
		} else if (data.type === "gamesReset") {
			fetchGame();
		} else if (
			data.type === "chatMessage" ||
			data.type === "authenticated" ||
			data.type === "authError"
		) {
			if (window.handleChatMessage) {
				window.handleChatMessage(data);
			}
		}
	};

	const connectWebSocket = () => {
		try {
			ws = new WebSocket(wsUrl);

			ws.onopen = () => {
				console.log("WebSocket connected");
				updateConnectionStatus("Connected", "connected");

				const authToken = localStorage.getItem("authToken");
				if (authToken) {
					ws.send(
						JSON.stringify({
							type: "authenticate",
							token: authToken,
						}),
					);
				}

				fetchGame();
			};

			ws.onmessage = (event) => {
				try {
					const data = JSON.parse(event.data);
					handleWebSocketMessage(data);
				} catch (error) {
					console.error("Error parsing WebSocket message:", error);
				}
			};

			ws.onclose = () => {
				console.log("WebSocket disconnected");
				updateConnectionStatus("Disconnected", "disconnected");
				isAuthenticated = false;
				setTimeout(connectWebSocket, 3000);
			};

			ws.onerror = (error) => {
				console.error("WebSocket error:", error);
				updateConnectionStatus("Error", "disconnected");
			};
		} catch (error) {
			console.error("Failed to create WebSocket:", error);
			updateConnectionStatus("Failed to connect", "disconnected");
		}
	};

	const startPolling = () => {
		pollingInterval = setInterval(() => {
			if (ws?.readyState !== WebSocket.OPEN) {
				fetchGame("polling");
			}
		}, 5000);
	};

	const fetchGame = async (updateSource = "fetch") => {
		try {
			const response = await fetch(`${apiBaseUrl}/game/${gameId}`);
			if (!response.ok) throw new Error(`HTTP ${response.status}`);

			const gameData = await response.json();
			updateGame(gameData, updateSource);
			updateLastUpdateTime();
			renderGameDetail();
		} catch (error) {
			console.error(`Error fetching game ${gameId}:`, error);
			showError("Failed to fetch game data");
		}
	};

	const getGameIdFromUrl = () => {
		const urlParams = new URLSearchParams(window.location.search);
		return parseInt(urlParams.get("id"));
	};

	const initializeUI = () => {
		updateConnectionStatus("Connecting...");
		showLoading();
	};

	const destroy = () => {
		if (ws) {
			ws.close();
		}
		if (pollingInterval) {
			clearInterval(pollingInterval);
		}
	};
	const initialize = () => {
		gameId = getGameIdFromUrl();

		if (!gameId || gameId < 1 || gameId > 10) {
			showError("Invalid game ID");
			return;
		}

		initializeUI();
		connectWebSocket();
		startPolling();
	};
	return {
		initialize,
		destroy,
		ws: () => ws,
		gameId: () => gameId,
	};
};

document.addEventListener("DOMContentLoaded", () => {
	const gameDetailPage = createGameDetailPage();
	window.gameDetailPageInstance = gameDetailPage;
	gameDetailPage.initialize();
});

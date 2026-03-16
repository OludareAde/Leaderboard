const  webSocket= require("ws");

const createGame = (id) => ({
	id,
	team1: {
		name: `Team ${id * 2 - 1}`,
		score: 0,
	},
	team2: {
		name: `Team ${id * 2}`,
		score: 0,
	},
	quarter: "Q1",
	clock: "15:00",
	gameTimeSeconds: 3600,
	lastScoreTime: 0,
	scoringFrequency: getRandomScoringFrequency(),
	clockRunning: true,
	nextClockStop: Math.random() * 30 + 10,
	lastClockUpdate: Date.now(),
	clockSpeed: 0.8 + Math.random() * 0.4,
});

const getRandomScoringFrequency = () => {
	const gameType = Math.random();
	if (gameType < 0.3) {
		return Math.random() * 15 + 5;
	} else if (gameType < 0.6) {
		return Math.random() * 25 + 15;
	} else {
		return Math.random() * 60 + 15;
	}
};

const getRandomScoringPlay = () => {
	const random = Math.random();
	if (random < 0.5) {
		return {
			points: 3,
			action: "Field goal",
		};
	} else {
		const extraPointGood = Math.random() < 0.8;
		return {
			points: extraPointGood ? 7 : 6,
			action: extraPointGood ? "touchdown" : "touchdown (missed extra point)",
		};
	}
};

const formatClock = (minutes) => {
	const mins = Math.floor(minutes);
	const secs = Math.floor((minutes - mins) * 60);
	return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
};

const updateGameTime = (game, elapsed) => {
	const now = Date.now();
	const timeSinceLastUpdate = (now - game.lastClockUpdate) / 1000;

	if (
		game.clockRunning &&
		game.quarter !== "FINAL" &&
		game.quarter !== "HALF"
	) {
		const clockDecrement = timeSinceLastUpdate * game.clockSpeed;
		game.gameTimeSeconds = Math.max(0, game.gameTimeSeconds - clockDecrement);

		if (elapsed > game.nextClockStop && Math.random() < 0.3) {
			game.clockRunning = false;
			game.nextClockStop = elapsed + Math.random() * 15 + 5;
			console.log(`Game ${game.id}: clock stopped`);
		}
	} else if (!game.clockRunning && elapsed > game.nextClockStop) {
		game.clockRunning = true;
		game.nextClockStop = elapsed + Math.random() * 30 + 10;
		console.log(`Game ${game.id}: Clock Started`);
	}

	game.lastClockUpdate = now;

	const quarterLength = 900;
	const totalGameTime = quarterLength * 4;
	const timeElapsed = totalGameTime - game.gameTimeSeconds;
	const currentQuarter = Math.floor(timeElapsed / quarterLength);
	const timeInCurrentQuarter = quarterLength - (timeElapsed % quarterLength);

	if (game.gameTimeSeconds <= 0) {
		game.quarter = "FINAL";
		game.clock = "00.00";
	} else if (currentQuarter === 0) {
		game.quarter = "Q1";
		game.clock = formatClock(timeInCurrentQuarter / 60);
	} else if (currentQuarter === 1) {
		game.quarter = "Q2";
		game.clock = formatClock(timeInCurrentQuarter / 60);
	} else if (currentQuarter === 2) {
		if (Math.random() < 0.1 && game.quarter !== "HALF") {
			game.quarter = "HALF";
			game.clock = "20:00";
		} else {
			game.quarter = "Q3";
			game.clock = formatClock(timeInCurrentQuarter / 60);
		}
	} else if (currentQuarter === 3) {
		game.quarter = "Q4";
		game.clock = formatClock(timeInCurrentQuarter / 60);
	} else {
		if (
			Math.abs(game.team1.score - game.team2.score) <= 3 &&
			Math.random() < 0.3
		) {
			game.quarter = " OT";
			game.clock = formatClock(Math.max(0, timeInCurrentQuarter / 60));
		} else {
			game.quarter = "FINAL";
			game.clock = "00:00";
		}
	}

	return game;
};

const updateGameScore = (game, elapsed) => {
	if (game.quarter === "FINAL" || game.quarter === "HALF") return game;

	if (elapsed - game.lastScoreTime > game.scoringFrequency) {
		const scoringTeam = Math.random() < 0.5 ? "team1" : "team2";
		const scoringResult = getRandomScoringPlay();
		game[scoringTeam].score += scoringResult.points;
		game.lastAction = `${game[scoringTeam].name} ${scoringResult.action}`;
		game.showAction = true;
		game.actionStartTime = elapsed;
		game.lastScoreTime = elapsed;
		game.scoringFrequency = getRandomScoringFrequency();

		console.log(
			`Game ${game.id}: ${game.lastAction} (${scoringResult.points} points)`,
		);
	}

	return game;
};

const updateActionDisplay = (game, elapsed) => {
	if (game.showAction && elapsed - game.actionStartTime > 10) {
		game.showAction = false;
		game.lastAction = null;
	}

	return game;
};

const createGameSimulator = () => {
	let games = new Map();
	let startTime = null;
	let simulationInterval = null;
	let webSocketServer = null;
	let disconnectionInterval = null;

	const initializeGames = () => {
		games.clear();

		for (let i = 1; i <= 10; i++) {
			games.set(i, createGame(i));
		}
		startTime = Date.now();
		console.log("Games initialized with 10 games");
	};

	const broadcastGameUpdate = (game) => {
		if (!webSocketServer) return;

		const message = JSON.stringify({
			type: "gameUpdate",
			game: game,
		});

		webSocketServer.clients.forEach((client) => {
			if (client.readyState === webSocket.OPEN) {
				client.send(message);
			}
		});
	};
	const broadcastChatMessage = (gameId, chatMessage) => {
		if (!webSocketServer) return;

		const message = JSON.stringify({
			type: "chatMessage",
			gameId: gameId,
			message: chatMessage,
		});

		webSocketServer.clients.forEach((client) => {
			if (client.readyState === WebSocket.OPEN) {
				client.send(message);
			}
		});
	};

	const broadcastGamesReset = () => {
		if (!WebSocketServer) return;

		const message = JSON.stringify({
			type: "gamesReset",
		});
		webSocketServer.clients.forEach((client) => {
			if (client.readyState === WebSocket.OPEN) {
				client.send(message);
			}
		});
	};

	const updateGames = () => {
		const elapsed = (Date.now() - startTime) / 1000;
		const tenMinutes = 600;

		if (elapsed >= tenMinutes) {
			finalizeAllGames();
			return;
		}

		games.forEach((game, gameId) => {
			if (game.quarter === "FINAL") return;

			updateGameTime(game, elapsed);
			updateGameScore(game, elapsed);
			updateActionDisplay(game, elapsed);
			broadcastGameUpdate(game);
		});
	};

	const finalizeAllGames = () => {
		games.forEach((game) => {
			if (game.quarter !== "FINAL") {
				game.quarter = "FINAL";
				game.clock = "00:00";
				broadcastGameUpdate(game);
			}
		});
		stopSimulation();
	};
	const simulateRandomDisconnections = () => {
		setInterval(() => {
			if (webSocketServer && webSocketServer.clients.size > 0) {
				console.log("Simulating WebSocket disconnection for all clients...");
				webSocketServer.clients.forEach((client) => {
					if (client.readyState === WebSocket.OPEN) {
						client.terminate();
					}
				});
			}
		}, 60000);
	};

	const startSimulation = () => {
		if (simulationInterval) {
			clearInterval(simulationInterval);
		}

		simulationInterval = setInterval(updateGames, 5000);
		console.log("Game simulation started");

		if (process.env.SIMULATE_DISCONNECTS === "true") {
			simulateRandomDisconnections();
			console.log("WebSocket disconnection simulation enabled");
		}
	};

	const stopSimulation = () => {
		if (simulationInterval) {
			clearInterval(simulationInterval);
			simulationInterval = null;
		}
		console.log("Game simulation stopped");
	};

	const resetSimulation = () => {
		stopSimulation();
		initializeGames();
		startSimulation();
		broadcastGamesReset();
	};

	const setWebSocketServer = (wss) => {
		webSocketServer = wss;
	};
	const getGame = (gameId) => {
		return games.get(parseInt(gameId));
	};

	const getAllGames = () => {
		return Array.from(games.values());
	};

	initializeGames();

	return {
		startSimulation,
		stopSimulation,
		resetSimulation,
		setWebSocketServer,
		getGame,
		getAllGames,
		broadcastChatMessage,
	};
};

module.exports = { createGameSimulator };

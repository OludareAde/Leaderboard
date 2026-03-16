const WebSocket = require("ws");
const http = require("http");
const express = require("express");
const cors = require("cors");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const path = require("path");
const port = 9100;
const { createGameSimulator } = require('./game-simulator');
const JWT_SECRET = "your-super-secret-jwt-key-change-in-production";

const users = new Map([
	[
		"user-a",
		{
			id: "user-a",
			username: "user-a",
			password: "$2b$10$KDWh43oYr7Sg3isDs6T6Ru7JAOVrKTGEoeGVnkR9dEdRk1Loz3x0G",
			displayName: "User A",
		},
	],
	[
		"user-b",
		{
			id: "user-b",
			username: "user-b",
			password: "$2b$10$KDWh43oYr7Sg3isDs6T6Ru7JAOVrKTGEoeGVnkR9dEdRk1Loz3x0G",
			displayName: "User B",
		},
	],
	[
		"user-c",
		{
			id: "user-c",
			username: "user-c",
			password: "$2b$10$KDWh43oYr7Sg3isDs6T6Ru7JAOVrKTGEoeGVnkR9dEdRk1Loz3x0G",
			displayName: "User C",
		},
	],
]);
const gameChats = new Map();
const authenticatedClients = new Map();

const authenticateToken = (req, res, next) => {
	const authHeader = req.headers["authorization"];
	const token = authHeader && authHeader.split(" ")[1];

	if (!token) {
		return res.status(401).json({ error: "Access token required" });
	}

	jwt.verify(token, JWT_SECRET, (err, user) => {
		if (err) {
			return res.status(403).json({ error: "Invalid or expired token" });
		}

		req.user = user;
		next();
	});
};

const getGameChat = (gameId) => {
	if (!gameChats.has(gameId)) {
		gameChats.set(gameId, []);
	}

	return gameChats.get(gameId);
};

const createChatMessage = (user, message, gameId) => ({
	id: Date.now() + Math.random(),
	userId: user.id,
	username: user.username,
	displayName: user.displayName,
	message: message.trim(),
	gameId: parseInt(gameId),
	timestamp: new Date().toISOString(),
	createdAt: Date.now(),
});

const addChatMessage = (gameId, chatMessage) => {
	const chat = getGameChat(gameId);
	chat.push(chatMessage);

	if (chat.length > 100) {
		chat.splice(0, chat.length - 100);
	}

	return chatMessage;
};

const verifyWebSocketToken = (token) => {
	try {
		return jwt.verify(token, JWT_SECRET);
	} catch (err) {
		return null;
	}
};

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

const gameSimulator = createGameSimulator();
gameSimulator.setWebSocketServer(wss);

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname)));

app.post("/api/auth/login", async (req, res) => {
	const { username, password } = req.body;
	if (!username || !password) {
		return res.status(400).json({ error: "Username and password required" });
	}

	const user = users.get(username.toLowerCase());

	if (!user) {
		return res.status(401).json({ error: "Invalid Credentials" });
	}

	try {
		const isValidPassword = await bcrypt.compare(password, user.password);
		console.log(isValidPassword);

		if (!isValidPassword) {
			return res.status(401).json({ error: "Invalid credentials" });
		}

		const token = jwt.sign(
			{
				id: user.id,
				username: user.username,
				displayName: user.displayName,
			},
			JWT_SECRET,
			{ expiresIn: "24h" },
		);

		res.json({
			token,
			user: {
				id: user.id,
				username: user.username,
				displayName: user.displayName,
			},
		});
	} catch (error) {
		console.error(`Error during password verification: `, error);
		return res.status(500).json({ error: "Internal server error" });
	}
});

app.get("/api/auth/verify", authenticateToken, (req, res) => {
	res.json({ user: req.user });
});

app.get("/api/users", (req, res) => {
	const userList = Array.from(users.values()).map((user) => ({
		id: user.id,
		username: user.username,
		displayName: user.displayName,
		password: user.password,
	}));

	res.json(userList);
});
app.get("/api/game/:id/chat", authenticateToken, (req, res) => {
	const gameId = parseInt(req.params.id);
	const chat = getGameChat(gameId);
	res.json(chat);
});

app.post("/api/game/:id/chat", authenticateToken, (req, res) => {
	const gameId = parseInt(req.params.id);
	const { message } = req.body;

	if (!message || message.trim().length === 0) {
		return res.status(400).json({ error: "Message cannot be empty" });
	}

	if (message.trim().length > 500) {
		return res
			.status(400)
			.json({ error: "Message too long (max 500 characters)" });
	}

	const chatMessage = createChatMessage(req.user, message, gameId);
	addChatMessage(gameId, chatMessage);
	gameSimulator.broadcastChatMessage(gameId, chatMessage);

	res.json(chatMessage);
});
wss.on("connection", (ws, req) => {
	console.log("Client connected via WebSocket");
	ws.send(
		JSON.stringify({
			type: "connection",
			message: "Connected to scoreboard server",
		}),
	);

	ws.on("message", (data) => {
		try {
			const message = JSON.parse(data.toString());
			if (message.type === "authenticate") {
				const user = verifyWebSocketToken(message.token);
				if (user) {
					authenticatedClients.set(ws, user);
					ws.send(
						JSON.stringify({
							type: "authenticated",
							user: user,
						}),
					);
					console.log(`User ${user.username} authenticated via websocket`);
				} else {
					ws.send(
						JSON.stringify({
							type: "authError",
							message: "Invalid token",
						}),
					);
				}
			} else if (message.type === "chatMessage") {
				const user = authenticatedClients.get(ws);
				if (!user) {
					ws.send(
						JSON.stringify({
							type: "error",
							message: "Not authenticated",
						}),
					);
				}
				return;
			}

			const { gameId, text } = message;
			if (!text || text.trim().length === 0) return;
			if (text.trim().length > 500) return;

			const chatMessage = createChatMessage(user, text, gameId);
			addChatMessage(gameId, chatMessage);

			gameSimulator.broadcastChatMessage(gameId, chatMessage);
		} catch (error) {
			console.error("Error processing WebSocket message:", error);
		}
	});
	ws.on("close", () => {
		const user = authenticatedClients.get(ws);
		if (user) {
			console.log(`User ${user.username} disconnected from WebSocket`);
			authenticatedClients.delete(ws);
		} else {
			console.log("Client disconnected from WebSocket");
		}
	});
});

app.get("/api/games", (req, res) => {
	const games = gameSimulator.getAllGames();
	res.json(games);
});
app.get("/api/game/:id", (req, res) => {
	const gameId = parseInt(req.params.id);
	const game = gameSimulator.getGame(gameId);

	if (!game) {
		return res.status(404).json({ error: "Game not found" });
	}

	res.json(game);
});
app.get("/api/game/:id/team/:teamNum/score", (req, res) => {
	const gameId = parseInt(req.params.id);
	const teamNum = parseInt(req.params.teamNum);
	const game = gameSimulator.getGame(gameId);

	if (!game) {
		return res.status(404).json({ error: "Game not found" });
	}

	if (teamNum !== 1 && teamNum !== 2) {
		return res.status(400).json({ error: "Team number must be 1 or 2" });
	}

	const team = teamNum === 1 ? game.team1 : game.team2;
	res.json({
		teamName: team.name,
		score: team.score,
	});
});
app.post("/api/reset", (req, res) => {
	gameSimulator.resetSimulation();
	res.json({ message: "Games reset successfully" });
});
app.get("/api/status", (req, res) => {
	const elapsed = (Date.now() - gameSimulator.startTime) / 1000;
	const remaining = Math.max(0, 600 - elapsed);

	res.json({
		elapsed: Math.floor(elapsed),
		remaining: Math.floor(remaining),
		totalGames: gameSimulator.games.size,
		activeGames: Array.from(gameSimulator.games.values()).filter(
			(g) => g.quarter !== "FINAL",
		).length,
	});
});

app.get("/", (req, res) => {
	res.sendFile(path.join(__dirname, "login.html"));
});

server.listen(port, () => {
	console.log(`Football Scoreboard Server running on port ${port}`);
	console.log(`Webscocket server availiable at ws://localhost:${port}`);
	console.log(`API availiable at http://localhost:${port}/api`);
	console.log(`Frontend availiable at http://localhost:${port}`);
	 users.forEach(user => {
    console.log(`  ${user.username} / password123 (${user.displayName})`);
  });
  
  gameSimulator.startSimulation();
});



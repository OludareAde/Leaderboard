const getQuarterDisplay = (quarter) => {
  const quarterMap = {
    'Q1': '1st Quarter',
    'Q2': '2nd Quarter',
    'Q3': '3rd Quarter',
    'Q4': '4th Quarter',
    'HALF': 'Halftime',
    'OT': 'Overtime',
    'FINAL': 'Final'
  };
  return quarterMap[quarter] || quarter;
};

const getLastActionHtml = (game) => {
  if (!game.lastAction || !game.showAction) {
    return '<div class="last-action">Game in progress...</div>';
  }
  
  return `<div class="last-action recent">${game.lastAction}</div>`;
};

const createGameCard = (game, wsConnected) => {
  const statusClass = game.quarter === 'FINAL' ? 'final' :   game.quarter === 'HALF' ? 'halftime' : '';
  
  return `
        <div class="game-card" data-game-id="${game.id}" onclick="window.location.href='game-detail.html?id=${game.id}'" style="cursor: pointer;">
            <div class="game-header">
                <div class="game-status ${statusClass}">${game.quarter}</div>
            </div>
        
            <div class="teams">
                <div class="team">
                    <div class="team-name">${game.team1.name}</div>
                    <div class="team-score">${game.team1.score}</div>
                </div>
                <div class="vs">VS</div>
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

const createFootballScoreboard = () => {
  let ws = null;
  let pollingInterval = null;
  let games = new Map();
  let lastUpdate = null;
  
  const apiBaseUrl = 'http://localhost:9100/api';
  const wsUrl = 'ws://localhost:9100';
  
  const updateConnectionStatus = (status, className = '') => {
    const statusEl = document.getElementById('connectionStatus');
    const dotEl = document.getElementById('connectionDot');
    const headerEl = document.querySelector('header');
    
    statusEl.textContent = status;
    statusEl.className = className;
    
    if (className === 'connected') {
      dotEl.textContent = '🟢';
      dotEl.className = 'connected';
      headerEl.className = '';
      document.body.className = '';
    } else if (className === 'disconnected') {
      dotEl.textContent = '🔴';
      dotEl.className = 'disconnected';
      headerEl.className = 'disconnected';
      document.body.className = 'disconnected';
    } else {
      dotEl.textContent = '🟡';
      dotEl.className = '';
      headerEl.className = '';
      document.body.className = '';
    }
  };
  
  const updateLastUpdateTime = () => {
    lastUpdate = new Date();
    const lastUpdateEl = document.getElementById('lastUpdate');
    lastUpdateEl.textContent = `Last updated: ${lastUpdate.toLocaleTimeString()}`;
  };
  
  const showLoading = () => {
    const scoreboard = document.getElementById('scoreboard');
    scoreboard.innerHTML = '<div class="loading">Loading games...</div>';
  };
  
  const showError = (message) => {
    const scoreboard = document.getElementById('scoreboard');
    scoreboard.innerHTML = `<div class="error">${message}</div>`;
  };
  
  const updateGame = (game, updateSource = 'unknown') => {
    const existingGame = games.get(game.id);
    const actionChanged = !existingGame || existingGame.lastAction !== game.lastAction;
    
    game.lastUpdateSource = updateSource;
    game.lastUpdateTime = Date.now();
    game.isNewAction = actionChanged && game.showAction;
    
    games.set(game.id, game);
  };
  
  const renderScoreboard = () => {
    const scoreboard = document.getElementById('scoreboard');
    
    if (games.size === 0) {
      showLoading();
      return;
    }
    
    const wsConnected = ws?.readyState === WebSocket.OPEN;
    const gameCards = Array.from(games.values())
    .sort((a, b) => a.id - b.id)
    .map(game => createGameCard(game, wsConnected))
    .join('');
    
    scoreboard.innerHTML = gameCards;        
  };
  
  const handleWebSocketMessage = (data) => {
    if (data.type === 'gameUpdate') {
      updateGame(data.game, 'websocket');
      updateLastUpdateTime();
      renderScoreboard();
    } else if (data.type === 'gamesReset') {
      games.clear();
      fetchAllGames();
    }
  };
  
  const connectWebSocket = () => {
    try {
      ws = new WebSocket(wsUrl);
      
      ws.onopen = () => {
        console.log('WebSocket connected');
        updateConnectionStatus('Connected', 'connected');
        fetchAllGames();
      };
      
      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          handleWebSocketMessage(data);
        } catch (error) {
          console.error('Error parsing WebSocket message:', error);
        }
      };
      
      ws.onclose = () => {
        console.log('WebSocket disconnected');
        updateConnectionStatus('Disconnected', 'disconnected');
        setTimeout(connectWebSocket, 25000);
      };
      
      ws.onerror = (error) => {
        console.error('WebSocket error:', error);
        updateConnectionStatus('Error', 'disconnected');
      };
    } catch (error) {
      console.error('Failed to create WebSocket:', error);
      updateConnectionStatus('Failed to connect', 'disconnected');
    }
  };
  
  const startPolling = () => {
    pollingInterval = null;
  };
  
  const fetchAllGames = async (updateSource = 'fetch') => {
    try {
      const response = await fetch(`${apiBaseUrl}/games`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      
      const gameData = await response.json();
      gameData.forEach(game => updateGame(game, updateSource));
      updateLastUpdateTime();
      renderScoreboard();
    } catch (error) {
      console.error('Error fetching games:', error);
      showError('Failed to fetch game data');
    }
  };
  
  const fetchGame = async (gameId) => {
    try {
      const response = await fetch(`${apiBaseUrl}/game/${gameId}`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      
      const game = await response.json();
      updateGame(game, 'manual');
      updateLastUpdateTime();
      renderScoreboard();
    } catch (error) {
      console.error(`Error fetching game ${gameId}:`, error);
    }
  };
  
  const resetGames = async () => {
    try {
      const response = await fetch(`${apiBaseUrl}/reset`, { method: 'POST' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      
      games.clear();
      fetchAllGames();
    } catch (error) {
      console.error('Error resetting games:', error);
      showError('Failed to reset games');
    }
  };
  
  const initializeUI = () => {
    const resetBtn = document.getElementById('resetBtn');
    resetBtn.addEventListener('click', resetGames);
    
    updateConnectionStatus('Connecting...');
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
    initializeUI();
    connectWebSocket();
    startPolling();
  };
  
  return {
    initialize,
    destroy
  };
};

document.addEventListener('DOMContentLoaded', () => {
  const scoreboard = createFootballScoreboard();
  scoreboard.initialize();
  
  window.addEventListener('beforeunload', () => {
    scoreboard.destroy();
  });
});
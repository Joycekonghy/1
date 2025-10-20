// Enhanced game state
let gameState = {
    score: 0,
    totalPredictions: 0,
    correctPredictions: 0,
    currentStreak: 0,
    bestStreak: 0,
    currentPrice: 0,
    previousPrice: 0,
    activePredictions: [],
    selectedTimeframe: 1
};

// Initialize
document.addEventListener('DOMContentLoaded', function() {
    updatePrices();
    initGame();
    loadLeaderboard();
    
    setInterval(updatePrices, 30 * 1000); // Update every 30 seconds
    setInterval(checkPredictions, 10 * 1000); // Check predictions every 10 seconds
    setInterval(updateActivePredictions, 1000); // Update countdown every second
});

async function updatePrices() {
    try {
        const [priceResponse, statsResponse] = await Promise.all([
            fetch('https://api.binance.com/api/v3/ticker/price?symbol=BTCUSDT'),
            fetch('https://api.binance.com/api/v3/ticker/24hr?symbol=BTCUSDT')
        ]);
        
        const priceData = await priceResponse.json();
        const statsData = await statsResponse.json();
        
        const price = parseFloat(priceData.price);
        const change24h = parseFloat(statsData.priceChangePercent);
        
        gameState.previousPrice = gameState.currentPrice || price;
        gameState.currentPrice = price;
        
        document.getElementById('price-binance').innerHTML = `BTC: $${price.toLocaleString()}`;
        document.getElementById('current-btc').innerHTML = `$${price.toLocaleString()}`;
        
        const changeElement = document.getElementById('price-change');
        changeElement.innerHTML = `24h: ${change24h > 0 ? '+' : ''}${change24h.toFixed(2)}%`;
        changeElement.style.color = change24h > 0 ? '#27ae60' : '#e74c3c';
        
    } catch (error) {
        console.error('Error updating prices:', error);
    }
}

function initGame() {
    // Load saved state
    const saved = localStorage.getItem('cryptoGameState');
    if (saved) {
        const savedState = JSON.parse(saved);
        Object.assign(gameState, savedState);
        updateGameDisplay();
    }
    
    // Load saved player name
    const savedName = localStorage.getItem('playerName');
    if (savedName) {
        document.getElementById('player-name').value = savedName;
    }
    
    // Save name button
    document.getElementById('save-name').addEventListener('click', () => {
        const name = document.getElementById('player-name').value.trim();
        if (name) {
            localStorage.setItem('playerName', name);
        }
    });
    
    // Timeframe selection
    document.querySelectorAll('.timeframe-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            document.querySelector('.timeframe-btn.active').classList.remove('active');
            e.target.classList.add('active');
            gameState.selectedTimeframe = parseInt(e.target.dataset.time);
        });
    });
    
    // Quick predictions
    document.querySelectorAll('.quick-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const direction = e.target.dataset.direction;
            const percent = parseFloat(e.target.dataset.percent);
            const prediction = direction === 'up' ? percent : -percent;
            makePrediction(prediction);
        });
    });
    
    // Custom prediction
    document.getElementById('make-prediction').addEventListener('click', () => {
        const input = document.getElementById('percentage-input');
        const prediction = parseFloat(input.value);
        if (!isNaN(prediction)) {
            makePrediction(prediction);
            input.value = '';
        }
    });
    
    // Help modal
    const modal = document.getElementById('help-modal');
    document.getElementById('help-btn').addEventListener('click', () => {
        modal.style.display = 'block';
    });
    
    document.querySelector('.close-btn').addEventListener('click', () => {
        modal.style.display = 'none';
    });
    
    window.addEventListener('click', (e) => {
        if (e.target === modal) {
            modal.style.display = 'none';
        }
    });
}

function makePrediction(percentageChange) {
    if (!gameState.currentPrice) return;
    
    const prediction = {
        id: Date.now(),
        startPrice: gameState.currentPrice,
        targetChange: percentageChange,
        timeframe: gameState.selectedTimeframe,
        startTime: Date.now(),
        endTime: Date.now() + (gameState.selectedTimeframe * 60 * 1000)
    };
    
    gameState.activePredictions.push(prediction);
    updateActivePredictions();
    saveGameState();
}

function checkPredictions() {
    const now = Date.now();
    const completedPredictions = [];
    
    gameState.activePredictions = gameState.activePredictions.filter(prediction => {
        if (now >= prediction.endTime) {
            completedPredictions.push(prediction);
            return false;
        }
        return true;
    });
    
    completedPredictions.forEach(prediction => {
        const actualChange = ((gameState.currentPrice - prediction.startPrice) / prediction.startPrice) * 100;
        const targetChange = prediction.targetChange;
        
        // Calculate accuracy based on how close the prediction was
        const accuracy = Math.max(0, 100 - Math.abs(actualChange - targetChange) * 10);
        const isCorrect = accuracy > 50;
        
        if (isCorrect) {
            const points = Math.round(accuracy / 10);
            gameState.score += points;
            gameState.correctPredictions++;
            gameState.currentStreak++;
            gameState.bestStreak = Math.max(gameState.bestStreak, gameState.currentStreak);
            
            showResult('win', `🎉 Great prediction! ${actualChange.toFixed(2)}% vs ${targetChange.toFixed(2)}% (+${points} pts)`);
        } else {
            gameState.currentStreak = 0;
            showResult('lose', `❌ Off target: ${actualChange.toFixed(2)}% vs ${targetChange.toFixed(2)}%`);
        }
        
        gameState.totalPredictions++;
    });
    
    if (completedPredictions.length > 0) {
        updateGameDisplay();
        updateActivePredictions();
        saveGameState();
        updateLeaderboard();
    }
}

function updateActivePredictions() {
    const container = document.getElementById('active-predictions');
    container.innerHTML = '';
    
    gameState.activePredictions.forEach(prediction => {
        const timeLeft = Math.max(0, prediction.endTime - Date.now());
        const minutes = Math.floor(timeLeft / 60000);
        const seconds = Math.floor((timeLeft % 60000) / 1000);
        
        const item = document.createElement('div');
        item.className = 'prediction-item';
        item.innerHTML = `
            <span>${prediction.targetChange > 0 ? '📈' : '📉'} ${prediction.targetChange.toFixed(1)}% in ${prediction.timeframe}min</span>
            <span class="prediction-countdown">${minutes}:${seconds.toString().padStart(2, '0')}</span>
        `;
        container.appendChild(item);
    });
}

function updateGameDisplay() {
    document.getElementById('score').textContent = gameState.score;
    const accuracy = gameState.totalPredictions > 0 ? 
        Math.round((gameState.correctPredictions / gameState.totalPredictions) * 100) : 0;
    document.getElementById('accuracy').textContent = `${accuracy}%`;
    document.getElementById('best-streak').textContent = gameState.bestStreak;
}

function showResult(type, message) {
    const resultDiv = document.getElementById('game-result');
    resultDiv.className = `game-result ${type}`;
    resultDiv.innerHTML = message;
    setTimeout(() => resultDiv.innerHTML = '', 5000);
}

function saveGameState() {
    localStorage.setItem('cryptoGameState', JSON.stringify({
        score: gameState.score,
        totalPredictions: gameState.totalPredictions,
        correctPredictions: gameState.correctPredictions,
        bestStreak: gameState.bestStreak
    }));
}

function updateLeaderboard() {
    const savedName = localStorage.getItem('playerName');
    const playerName = savedName || `Player${Math.random().toString(36).substr(2, 4)}`;
    
    const leaderboard = JSON.parse(localStorage.getItem('leaderboard') || '[]');
    
    // Remove existing entry for this player
    const filteredLeaderboard = leaderboard.filter(p => p.name !== playerName);
    
    // Add current player if they have a score
    if (gameState.score > 0) {
        filteredLeaderboard.push({ 
            name: playerName, 
            score: gameState.score, 
            accuracy: Math.round((gameState.correctPredictions / Math.max(gameState.totalPredictions, 1)) * 100) 
        });
    }
    
    // Sort and keep top 5
    filteredLeaderboard.sort((a, b) => b.score - a.score);
    const top5 = filteredLeaderboard.slice(0, 5);
    
    localStorage.setItem('leaderboard', JSON.stringify(top5));
    loadLeaderboard();
}

function loadLeaderboard() {
    const leaderboard = JSON.parse(localStorage.getItem('leaderboard') || '[]');
    const container = document.getElementById('leaderboard-list');
    
    if (leaderboard.length === 0) {
        container.innerHTML = '<div>No players yet. Be the first!</div>';
        return;
    }
    
    container.innerHTML = leaderboard.map((player, index) => `
        <div class="leaderboard-item">
            <span class="leaderboard-rank">#${index + 1} ${player.name}</span>
            <span>${player.score} pts (${player.accuracy}%)</span>
        </div>
    `).join('');
}

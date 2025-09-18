const express = require('express');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = 3000;

// Middleware
app.use(express.static('public'));

// To this:
app.use(express.static('.'));

// And change this route:
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// To this:
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});
app.use(express.json());

// Data storage files
const USERS_FILE = 'users.json';
const STOCKS_FILE = 'stocks.json';

// Initialize data files
function initializeData() {
    if (!fs.existsSync(USERS_FILE)) {
        fs.writeFileSync(USERS_FILE, JSON.stringify({}));
    }
    if (!fs.existsSync(STOCKS_FILE)) {
        const initialStocks = {
            BRENDCORP: { price: 100, history: [100], name: 'BrendCorp' },
            BUCKTECH: { price: 50, history: [50], name: 'Buck Technologies' },
            MONEYCO: { price: 75, history: [75], name: 'Money & Co.' },
            GAMBLEX: { price: 25, history: [25], name: 'InvestX Inc.' }
        };
        fs.writeFileSync(STOCKS_FILE, JSON.stringify(initialStocks));
    }
}

// Load data
function loadUsers() {
    try {
        return JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
    } catch (error) {
        console.error('Error loading users:', error);
        return {};
    }
}

function saveUsers(users) {
    try {
        fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
    } catch (error) {
        console.error('Error saving users:', error);
    }
}

function loadStocks() {
    try {
        return JSON.parse(fs.readFileSync(STOCKS_FILE, 'utf8'));
    } catch (error) {
        console.error('Error loading stocks:', error);
        return {};
    }
}

function saveStocks(stocks) {
    try {
        fs.writeFileSync(STOCKS_FILE, JSON.stringify(stocks, null, 2));
    } catch (error) {
        console.error('Error saving stocks:', error);
    }
}

// Update stock prices every 10 seconds
function updateStockPrices() {
    const stocks = loadStocks();
    
    Object.keys(stocks).forEach(symbol => {
        const stock = stocks[symbol];
        const change = (Math.random() - 0.5) * 8; // Random change between -4 and +4
        stock.price = Math.max(1, stock.price + change);
        stock.history.push(stock.price);
        
        // Keep only last 50 price points
        if (stock.history.length > 50) {
            stock.history.shift();
        }
    });
    
    saveStocks(stocks);
}

// Check daily login bonus
function checkDailyBonus(user) {
    const today = new Date().toDateString();
    if (user.lastLogin !== today) {
        user.money += 20;
        user.lastLogin = today;
        return true;
    }
    return false;
}

initializeData();

// Start stock price updates
setInterval(updateStockPrices, 10000);

// Routes
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Combined login/register endpoint
app.post('/api/login', (req, res) => {
    const { username } = req.body;
    
    if (!username || username.trim().length === 0) {
        return res.json({ success: false, message: 'Invalid username' });
    }
    
    const users = loadUsers();
    
    // If user doesn't exist, create them
    if (!users[username]) {
        users[username] = {
            money: 100,
            stocks: {},
            lastLogin: new Date().toDateString(),
            joinDate: new Date().toISOString()
        };
        saveUsers(users);
        return res.json({ 
            success: true, 
            user: users[username], 
            dailyBonus: false,
            newUser: true 
        });
    }
    
    // Existing user login
    const dailyBonus = checkDailyBonus(users[username]);
    saveUsers(users);
    
    res.json({ 
        success: true, 
        user: users[username], 
        dailyBonus,
        newUser: false
    });
});

app.get('/api/leaderboard', (req, res) => {
    const users = loadUsers();
    const leaderboard = Object.entries(users)
        .map(([username, data]) => ({ 
            username, 
            money: data.money,
            totalValue: calculateTotalValue(data, loadStocks())
        }))
        .sort((a, b) => (b.money + b.totalValue) - (a.money + a.totalValue));
    
    res.json(leaderboard);
});

// Calculate total portfolio value
function calculateTotalValue(user, stocks) {
    let totalValue = 0;
    Object.entries(user.stocks).forEach(([symbol, shares]) => {
        if (stocks[symbol] && shares > 0) {
            totalValue += shares * stocks[symbol].price;
        }
    });
    return totalValue;
}

app.get('/api/stocks', (req, res) => {
    res.json(loadStocks());
});

app.post('/api/buy-stock', (req, res) => {
    const { username, symbol, shares } = req.body;
    
    if (!username || !symbol || !shares || shares < 1) {
        return res.json({ success: false, message: 'Invalid parameters' });
    }
    
    const users = loadUsers();
    const stocks = loadStocks();
    
    const user = users[username];
    const stock = stocks[symbol];
    
    if (!user) {
        return res.json({ success: false, message: 'User not found' });
    }
    
    if (!stock) {
        return res.json({ success: false, message: 'Stock not found' });
    }
    
    if (user.banned) {
        return res.json({ success: false, message: 'Account is banned' });
    }
    
    const totalCost = stock.price * shares;
    
    if (user.money < totalCost) {
        return res.json({ success: false, message: 'Insufficient funds' });
    }
    
    user.money -= totalCost;
    user.stocks[symbol] = (user.stocks[symbol] || 0) + shares;
    
    saveUsers(users);
    res.json({ success: true, user });
});

app.post('/api/sell-stock', (req, res) => {
    const { username, symbol, shares } = req.body;
    
    if (!username || !symbol || !shares || shares < 1) {
        return res.json({ success: false, message: 'Invalid parameters' });
    }
    
    const users = loadUsers();
    const stocks = loadStocks();
    
    const user = users[username];
    const stock = stocks[symbol];
    
    if (!user) {
        return res.json({ success: false, message: 'User not found' });
    }
    
    if (!stock) {
        return res.json({ success: false, message: 'Stock not found' });
    }
    
    if (user.banned) {
        return res.json({ success: false, message: 'Account is banned' });
    }
    
    if ((user.stocks[symbol] || 0) < shares) {
        return res.json({ success: false, message: 'Insufficient shares' });
    }
    
    const totalValue = stock.price * shares;
    user.money += totalValue;
    user.stocks[symbol] -= shares;
    
    if (user.stocks[symbol] === 0) {
        delete user.stocks[symbol];
    }
    
    saveUsers(users);
    res.json({ success: true, user });
});

app.post('/api/transfer', (req, res) => {
    const { from, to, amount } = req.body;
    
    if (!from || !to || !amount || amount <= 0) {
        return res.json({ success: false, message: 'Invalid parameters' });
    }
    
    const users = loadUsers();
    
    const fromUser = users[from];
    const toUser = users[to];
    
    if (!fromUser) {
        return res.json({ success: false, message: 'Sender not found' });
    }
    
    if (!toUser) {
        return res.json({ success: false, message: 'Recipient not found' });
    }
    
    if (fromUser.banned) {
        return res.json({ success: false, message: 'Sender account is banned' });
    }
    
    if (toUser.banned) {
        return res.json({ success: false, message: 'Recipient account is banned' });
    }
    
    if (fromUser.money < amount) {
        return res.json({ success: false, message: 'Insufficient funds' });
    }
    
    fromUser.money -= amount;
    toUser.money += amount;
    
    saveUsers(users);
    res.json({ success: true, user: fromUser });
});

// Error handling middleware
app.use((err, req, res, next) => {
    console.error('Server error:', err);
    res.status(500).json({ success: false, message: 'Internal server error' });
});

// 404 handler
app.use((req, res) => {
    res.status(404).json({ success: false, message: 'Endpoint not found' });
});

app.listen(PORT, () => {
    console.log(`Brendino Bucks server running on http://localhost:${PORT}`);
    console.log('Stock prices update every 10 seconds');
});
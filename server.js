// imports
const connectToDB = require('./config/db.js')
const express = require("express") //importing express package
const app = express() // creates a express application
const dotenv = require("dotenv").config() //this allows me to use my .env values in this file
const morgan = require('morgan')
const cors = require('cors')
const http = require('http')
const { Server } = require('socket.io')
const registerSocketHandlers = require('./socket')
const { startGameTimers } = require('./socket/gameTimers')

// Routes Import
const authRoutes = require('./routes/auth.routes')
const boardRoutes=require('./routes/board.routes.js')
const leaderBoard=require('./routes/leaderboard.js')
const matchHistory=require('./routes/match-history.route.js')
const profile=require('./routes/profile.route.js')
const GameRoomRoutes = require('./routes/gameRoom.routes.js')
const territoryRoutes = require('./routes/territory.routes.js')
const challengeRoutes = require('./routes/challenge.routes')
const adminRoutes = require("./routes/admin.routes.js");

// The sites allowed to call this server. CLIENT_URL can list several, separated by commas
// (e.g. localhost and a public VS Code tunnel)
const clientUrls = (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map((url) => url.trim().replace(/\/$/, ''))
    .filter(Boolean)

// Middleware
app.use(
    cors({
        origin: clientUrls,
    })
);
app.use(express.json())
app.use(morgan('dev'))



// Routes
app.use('/auth',authRoutes)
app.use('/dashboard',boardRoutes)
app.use('/leaderboard',leaderBoard)
app.use("/users", matchHistory)
app.use('/profile',profile)
app.use("/api/admin", adminRoutes)


app.use('/gameRoom', GameRoomRoutes)
app.use('/territories', territoryRoutes)
app.use('/challenges', challengeRoutes)


// Socket.IO shares the same HTTP server (and port) as Express
const server = http.createServer(app)
const io = new Server(server, {
    cors: { origin: clientUrls },
})
registerSocketHandlers(io)


// connect to database and listen on Port 3000
async function startServer() {
    const PORT = process.env.PORT || 3000;
    await connectToDB();
    startGameTimers(io);

    server.listen(PORT, () => {
        console.log(`App is running on port ${PORT}`);
    });
}
startServer();
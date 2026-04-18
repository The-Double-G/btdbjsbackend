const http = require("http")
const fs = require("fs")
const path = require("path")
const crypto = require("crypto")
const { WebSocketServer } = require("ws")

const PORT = process.env.PORT || 8080
const ROOT_DIR = __dirname
const rooms = new Map()

const MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".ico": "image/x-icon",
    ".svg": "image/svg+xml",
    ".txt": "text/plain; charset=utf-8",
    ".wav": "audio/wav",
    ".mp3": "audio/mpeg",
}

function sendMessage(socket, message) {
    if(socket && socket.readyState === 1) {
        socket.send(JSON.stringify(message))
    }
}

function generateRoomCode() {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    let roomCode = ""
    do {
        roomCode = ""
        for(let i = 0; i < 6; i++) {
            roomCode += alphabet[crypto.randomInt(0, alphabet.length)]
        }
    } while(rooms.has(roomCode))

    return roomCode
}

function cleanupRoom(roomCode) {
    const room = rooms.get(roomCode)
    if(!room) {
        return
    }

    if(!room.host && !room.guest) {
        rooms.delete(roomCode)
    }
}

function leaveRoom(socket) {
    if(!socket.roomCode) {
        return
    }

    const room = rooms.get(socket.roomCode)
    if(!room) {
        socket.roomCode = null
        socket.role = null
        return
    }

    if(socket.role === "host") {
        sendMessage(room.guest, { type: "host-disconnected" })
        if(room.guest) {
            room.guest.roomCode = null
            room.guest.role = null
        }
        rooms.delete(socket.roomCode)
    } else if(socket.role === "guest") {
        sendMessage(room.host, { type: "guest-disconnected" })
        room.guest = null
        cleanupRoom(socket.roomCode)
    }

    socket.roomCode = null
    socket.role = null
}

function serveStaticFile(request, response) {
    const requestPath = request.url === "/" ? "/index.html" : decodeURIComponent(request.url.split("?")[0])
    const safePath = path.normalize(path.join(ROOT_DIR, requestPath))

    if(!safePath.startsWith(ROOT_DIR)) {
        response.writeHead(403)
        response.end("Forbidden")
        return
    }

    fs.stat(safePath, function(error, stats) {
        if(error || !stats.isFile()) {
            response.writeHead(404)
            response.end("Not found")
            return
        }

        const extension = path.extname(safePath).toLowerCase()
        response.writeHead(200, {
            "Content-Type": MIME_TYPES[extension] || "application/octet-stream",
        })
        fs.createReadStream(safePath).pipe(response)
    })
}

const server = http.createServer(serveStaticFile)
const wss = new WebSocketServer({ server })

wss.on("connection", function(socket) {
    socket.roomCode = null
    socket.role = null

    socket.on("message", function(rawMessage) {
        let message
        try {
            message = JSON.parse(rawMessage.toString())
        } catch (error) {
            sendMessage(socket, { type: "error", message: "Invalid JSON message." })
            return
        }

        if(message.type === "create-room") {
            if(socket.roomCode) {
                sendMessage(socket, { type: "error", message: "Already in a room." })
                return
            }

            const roomCode = generateRoomCode()
            rooms.set(roomCode, { host: socket, guest: null })
            socket.roomCode = roomCode
            socket.role = "host"
            sendMessage(socket, { type: "room-created", roomCode: roomCode })
            return
        }

        if(message.type === "join-room") {
            const roomCode = String(message.roomCode || "").trim().toUpperCase()
            const room = rooms.get(roomCode)
            if(!room || !room.host) {
                sendMessage(socket, { type: "error", message: "Room not found." })
                return
            }
            if(room.guest) {
                sendMessage(socket, { type: "error", message: "Room already has two players." })
                return
            }

            room.guest = socket
            socket.roomCode = roomCode
            socket.role = "guest"
            sendMessage(socket, { type: "room-joined", roomCode: roomCode })
            sendMessage(room.host, { type: "guest-joined", roomCode: roomCode })
            return
        }

        if(!socket.roomCode) {
            sendMessage(socket, { type: "error", message: "Not connected to a room." })
            return
        }

        const room = rooms.get(socket.roomCode)
        if(!room) {
            sendMessage(socket, { type: "error", message: "Room no longer exists." })
            return
        }

        if(message.type === "remote-input" && socket.role === "guest") {
            sendMessage(room.host, {
                type: "remote-input",
                keyCode: message.keyCode,
                eventType: message.eventType,
            })
            return
        }

        if(message.type === "remote-click" && socket.role === "guest") {
            sendMessage(room.host, {
                type: "remote-click",
                x: message.x,
                y: message.y,
            })
            return
        }

        if(message.type === "snapshot" && socket.role === "host") {
            sendMessage(room.guest, {
                type: "snapshot",
                snapshot: message.snapshot,
            })
            return
        }
    })

    socket.on("close", function() {
        leaveRoom(socket)
    })

    socket.on("error", function() {
        leaveRoom(socket)
    })
})

server.listen(PORT, function() {
    console.log(`BTDB JS server running at http://0.0.0.0:${PORT}`)
})

// Lightweight guest client for online multiplayer.
// Receives authoritative snapshots from the host and renders them locally.

var networkLobby = document.getElementById("networkLobby")
var networkBanner = document.getElementById("networkBanner")
var networkLobbyStatus = document.getElementById("networkLobbyStatus")
var roomCodeInput = document.getElementById("roomCodeInput")
var joinOnlineButton = document.getElementById("joinOnlineButton")
var backHomeButton = document.getElementById("backHomeButton")

var guestSocket = null
var guestRoomCode = ""
var latestGuestSnapshot = null

var GUEST_KEY_CODES = {
    pause: 27,
    p2Up: 73,
    p2Left: 74,
    p2Down: 75,
    p2Right: 76,
    p2Select: 85,
    p2Decal: 54,
    p2Path1: 77,
    p2Path2: 188,
    p2Path3: 190,
    p2Sell: 79,
    p2Target: 56,
    p2Boost1: 54,
    p2Boost2: 55,
    p2BloonNext: 89,
    p2BloonPrev: 78,
    p2Send: 72,
    p2AutoEco: 48,
}

var guestAllowedKeyCodes = {}
for(var keyName in GUEST_KEY_CODES) {
    guestAllowedKeyCodes[GUEST_KEY_CODES[keyName]] = true
}

function setLobbyStatus(text) {
    networkLobbyStatus.textContent = text || ""
}

function setBanner(text) {
    if(text) {
        networkBanner.textContent = text
        networkBanner.classList.remove("hidden")
    } else {
        networkBanner.textContent = ""
        networkBanner.classList.add("hidden")
    }
}

function getWebSocketUrl() {
    if(window.BTDB_MULTIPLAYER_SERVER) {
        return window.BTDB_MULTIPLAYER_SERVER
    }

    return (location.protocol === "https:" ? "wss://" : "ws://") + location.host
}

function sendGuestMessage(type, payload) {
    if(guestSocket && guestSocket.readyState === WebSocket.OPEN) {
        guestSocket.send(JSON.stringify(Object.assign({ type: type }, payload || {})))
    }
}

function hydrateObject(data, prototype) {
    var copy = Object.assign({}, data)
    Object.setPrototypeOf(copy, prototype)
    return copy
}

function hydrateMoneyTextItem(data) {
    if(data.mode === "money") {
        return hydrateObject(data, MoneyText.prototype)
    }
    return hydrateObject(data, MiscText.prototype)
}

function applyGuestSnapshot(snapshot) {
    latestGuestSnapshot = snapshot
    gamePaused = snapshot.gamePaused
    gameOver = snapshot.gameOver
    gameStarted = snapshot.gameStarted
    round = snapshot.round
    mapNumber = snapshot.mapNumber
    practiceMode = snapshot.practiceMode
    nonPlayableSide = snapshot.nonPlayableSide
    bossMode = snapshot.bossMode
    p1money = snapshot.p1money
    p2money = snapshot.p2money
    p1eco = snapshot.p1eco
    p2eco = snapshot.p2eco
    p1lives = snapshot.p1lives
    p2lives = snapshot.p2lives
    p1decal = snapshot.p1decal
    p2decal = snapshot.p2decal
    p1AutoEco = snapshot.p1AutoEco
    p2AutoEco = snapshot.p2AutoEco
    p1SelectedBloon = snapshot.p1SelectedBloon
    p2SelectedBloon = snapshot.p2SelectedBloon
    p1BloonSendRound = snapshot.p1BloonSendRound
    p2BloonSendRound = snapshot.p2BloonSendRound
    p1BoostTypes = snapshot.p1BoostTypes || []
    p2BoostTypes = snapshot.p2BoostTypes || []
    p1Boost1Count = snapshot.p1Boost1Count
    p2Boost1Count = snapshot.p2Boost1Count
    p1Boost2Count = snapshot.p1Boost2Count
    p2Boost2Count = snapshot.p2Boost2Count
    p1Boost1Expires = snapshot.p1Boost1Expires
    p2Boost1Expires = snapshot.p2Boost1Expires
    p1Boost2Expires = snapshot.p1Boost2Expires
    p2Boost2Expires = snapshot.p2Boost2Expires
    p1TotalPopCount = snapshot.p1TotalPopCount
    p2TotalPopCount = snapshot.p2TotalPopCount
    p1TotalCashGenerated = snapshot.p1TotalCashGenerated
    p2TotalCashGenerated = snapshot.p2TotalCashGenerated
    p1CashGenWithEco = snapshot.p1CashGenWithEco
    p2CashGenWithEco = snapshot.p2CashGenWithEco
    timeGameStarted = snapshot.timeGameStarted
    gameTimeNow = snapshot.gameTimeNow

    UITowers = (snapshot.UITowers || []).map(function(item) {
        return hydrateObject(item, DisplayTowers.prototype)
    })
    UIBoosts = (snapshot.UIBoosts || []).map(function(item) {
        return hydrateObject(item, DisplayTowers.prototype)
    })
    displayBloons = (snapshot.displayBloons || []).map(function(item) {
        return hydrateObject(item, DisplayBloons.prototype)
    })
    p1BloonQueue = (snapshot.p1BloonQueue || []).map(function(item) {
        return hydrateObject(item, SentBloonQueue.prototype)
    })
    p2BloonQueue = (snapshot.p2BloonQueue || []).map(function(item) {
        return hydrateObject(item, SentBloonQueue.prototype)
    })
    images = (snapshot.images || []).map(function(item) {
        return hydrateObject(item, Images.prototype)
    })
    images2 = (snapshot.images2 || []).map(function(item) {
        return hydrateObject(item, Images.prototype)
    })
    moneyText = (snapshot.moneyText || []).map(hydrateMoneyTextItem)
    towers = (snapshot.towers || []).map(function(item) {
        return hydrateObject(item, Tower.prototype)
    })
    subtowers = (snapshot.subtowers || []).map(function(item) {
        return hydrateObject(item, Subtower.prototype)
    })
    projectiles = (snapshot.projectiles || []).map(function(item) {
        return hydrateObject(item, Projectile.prototype)
    })
    bananas = (snapshot.bananas || []).map(function(item) {
        return hydrateObject(item, Banana.prototype)
    })
    bloons = (snapshot.bloons || []).map(function(item) {
        if(item.isBoss) {
            return hydrateObject(item, Boss.prototype)
        }
        return hydrateObject(item, Bloon.prototype)
    })
    cursor = (snapshot.cursor || []).map(function(item) {
        return hydrateObject(item, Cursor.prototype)
    })
}

function drawBattlefieldBackground() {
    ctx.fillStyle = "green"
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    if(mapNumber == 0) {
        ctx.lineWidth = 25
        ctx.strokeStyle = "goldenrod"
        ctx.beginPath()
        ctx.moveTo(canvas.width/4 + canvas.width/16, 0)
        ctx.lineTo(canvas.width/4 + canvas.width/16, canvas.height/4)
        ctx.lineTo(canvas.width/8 + canvas.width/16, canvas.height/4)
        ctx.lineTo(canvas.width/8 + canvas.width/16, canvas.height/2)
        ctx.lineTo(3*canvas.width/8 + canvas.width/16, canvas.height/2)
        ctx.lineTo(3*canvas.width/8 + canvas.width/16, 3*canvas.height/4)
        ctx.lineTo(canvas.width/4 + canvas.width/16, 3*canvas.height/4)
        ctx.lineTo(canvas.width/4 + canvas.width/16, canvas.height)
        ctx.closePath()
        ctx.stroke()

        ctx.beginPath()
        ctx.moveTo(canvas.width/4 + 7*canvas.width/16, 0)
        ctx.lineTo(canvas.width/4 + 7*canvas.width/16, canvas.height/4)
        ctx.lineTo(canvas.width/8 + 7*canvas.width/16, canvas.height/4)
        ctx.lineTo(canvas.width/8 + 7*canvas.width/16, canvas.height/2)
        ctx.lineTo(3*canvas.width/8 + 7*canvas.width/16, canvas.height/2)
        ctx.lineTo(3*canvas.width/8 + 7*canvas.width/16, 3*canvas.height/4)
        ctx.lineTo(canvas.width/4 + 7*canvas.width/16, 3*canvas.height/4)
        ctx.lineTo(canvas.width/4 + 7*canvas.width/16, canvas.height)
        ctx.closePath()
        ctx.stroke()
    } else {
        ctx.lineWidth = 25
        ctx.strokeStyle = "yellowgreen"
        ctx.beginPath()
        ctx.moveTo(canvas.width/2*3/4 + canvas.width/8, canvas.height/2)
        ctx.lineTo(canvas.width*5/12*3/4 + canvas.width/8, canvas.height/8)
        ctx.lineTo(canvas.width/3*3/4 + canvas.width/8, canvas.height/4)
        ctx.lineTo(canvas.width*5/12*3/4 + canvas.width/8, canvas.height*11/16)
        ctx.lineTo(canvas.width/3*3/4 + canvas.width/8, canvas.height*7/8)
        ctx.lineTo(canvas.width/4*3/4 + canvas.width/8, canvas.height/2)
        ctx.lineTo(canvas.width/6*3/4 + canvas.width/8, canvas.height*7/8)
        ctx.lineTo(canvas.width/12*3/4 + canvas.width/8, canvas.height/2)
        ctx.lineTo(canvas.width/8, canvas.height/2)
        ctx.closePath()
        ctx.stroke()

        ctx.beginPath()
        ctx.moveTo(canvas.width-canvas.width/2*3/4-canvas.width/8, canvas.height/2)
        ctx.lineTo(canvas.width-canvas.width*5/12*3/4-canvas.width/8, canvas.height/8)
        ctx.lineTo(canvas.width-canvas.width/3*3/4-canvas.width/8, canvas.height/4)
        ctx.lineTo(canvas.width-canvas.width*5/12*3/4-canvas.width/8, canvas.height*11/16)
        ctx.lineTo(canvas.width-canvas.width/3*3/4-canvas.width/8, canvas.height*7/8)
        ctx.lineTo(canvas.width-canvas.width/4*3/4-canvas.width/8, canvas.height/2)
        ctx.lineTo(canvas.width-canvas.width/6*3/4-canvas.width/8, canvas.height*7/8)
        ctx.lineTo(canvas.width-canvas.width/12*3/4-canvas.width/8, canvas.height/2)
        ctx.lineTo(canvas.width-canvas.width/8, canvas.height/2)
        ctx.closePath()
        ctx.stroke()
    }

    ctx.lineWidth = 5
    ctx.strokeStyle = "black"
    ctx.beginPath()
    ctx.moveTo(canvas.width/2, 0)
    ctx.lineTo(canvas.width/2, canvas.height)
    ctx.closePath()
    ctx.stroke()
}

function drawPregameScreen() {
    ctx.fillStyle = "gray"
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    for(var i = 0; i < UITowers.length; i++) {
        UITowers[i].draw()
    }
    for(var j = 0; j < UIBoosts.length; j++) {
        UIBoosts[j].draw()
    }
    for(var k = 0; k < images.length; k++) {
        images[k].draw()
    }
    ctx.lineWidth = 7
    ctx.strokeStyle = "black"
    ctx.fillStyle = "white"
    ctx.font = "30px Luckiest Guy"
    ctx.textAlign = "center"
    ctx.strokeText("Select", canvas.width/16, canvas.height/8, canvas.width/2)
    ctx.strokeText("Powers", canvas.width/16, 3*canvas.height/16, canvas.width/2)
    ctx.fillText("Select", canvas.width/16, canvas.height/8, canvas.width/2)
    ctx.fillText("Powers", canvas.width/16, 3*canvas.height/16, canvas.width/2)
    ctx.strokeText("Select", 15*canvas.width/16, canvas.height/8, canvas.width/2)
    ctx.strokeText("Powers", 15*canvas.width/16, 3*canvas.height/16, canvas.width/2)
    ctx.fillText("Select", 15*canvas.width/16, canvas.height/8, canvas.width/2)
    ctx.fillText("Powers", 15*canvas.width/16, 3*canvas.height/16, canvas.width/2)

    ctx.strokeText(p1decal ? "Decal Enabled" : "Decal Disabled", canvas.width/4, canvas.height/8, canvas.width/2)
    ctx.strokeText("Press 1", canvas.width/4, 3*canvas.height/16, canvas.width/2)
    ctx.fillText(p1decal ? "Decal Enabled" : "Decal Disabled", canvas.width/4, canvas.height/8, canvas.width/2)
    ctx.fillText("Press 1", canvas.width/4, 3*canvas.height/16, canvas.width/2)
    ctx.strokeText(p2decal ? "Decal Enabled" : "Decal Disabled", 3*canvas.width/4, canvas.height/8, canvas.width/2)
    ctx.strokeText("Press 6", 3*canvas.width/4, 3*canvas.height/16, canvas.width/2)
    ctx.fillText(p2decal ? "Decal Enabled" : "Decal Disabled", 3*canvas.width/4, canvas.height/8, canvas.width/2)
    ctx.fillText("Press 6", 3*canvas.width/4, 3*canvas.height/16, canvas.width/2)

    ctx.strokeText("Selected Map", canvas.width/2, canvas.height/8, canvas.width/2)
    ctx.fillText("Selected Map", canvas.width/2, canvas.height/8, canvas.width/2)
    ctx.strokeText(mapNumber == 0 ? '"Classic Steps"' : '"Offside"', canvas.width/2, 3*canvas.height/16, canvas.width/2)
    ctx.fillText(mapNumber == 0 ? '"Classic Steps"' : '"Offside"', canvas.width/2, 3*canvas.height/16, canvas.width/2)
    ctx.strokeText("Toggle Practice Mode", canvas.width/2, 5*canvas.height/16, canvas.width/2)
    ctx.strokeText("Toggle Boss Mode", canvas.width/2, 13*canvas.height/16, canvas.width/2)
    ctx.fillText("Toggle Practice Mode", canvas.width/2, 5*canvas.height/16, canvas.width/2)
    ctx.fillText("Toggle Boss Mode", canvas.width/2, 13*canvas.height/16, canvas.width/2)
    if(practiceMode && nonPlayableSide == 1) {
        ctx.strokeText("Play as: Right", canvas.width/2, 7*canvas.height/16, canvas.width/2)
        ctx.fillText("Play as: Right", canvas.width/2, 7*canvas.height/16, canvas.width/2)
    } else if(practiceMode && nonPlayableSide == 2) {
        ctx.strokeText("Play as: Left", canvas.width/2, 7*canvas.height/16, canvas.width/2)
        ctx.fillText("Play as: Left", canvas.width/2, 7*canvas.height/16, canvas.width/2)
    }
    ctx.strokeText(bossMode ? "Enabled" : "Disabled", canvas.width/2, 15*canvas.height/16, canvas.width/2)
    ctx.fillText(bossMode ? "Enabled" : "Disabled", canvas.width/2, 15*canvas.height/16, canvas.width/2)

    if(practiceMode && nonPlayableSide == 1) {
        cursor[1].draw()
    } else if(practiceMode && nonPlayableSide == 2) {
        cursor[0].draw()
    } else if(practiceMode == false) {
        cursor[0].draw()
        cursor[1].draw()
    }
}

function drawBossBars() {
    if(bossMode != true) {
        return
    }

    var bossCountP1 = 0
    var bossCountP2 = 0
    for(var i = 0; i < bloons.length; i++) {
        if(bloons[i].isBoss && bloons[i].playerSide == 1) {
            bossCountP1++
        } else if(bloons[i].isBoss && bloons[i].playerSide == 2) {
            bossCountP2++
        }
    }

    if(bossCountP1 == 0) {
        ctx.fillStyle = "white"
        ctx.strokeStyle = "black"
        ctx.lineWidth = 5
        ctx.textAlign = "center"
        ctx.font = "30px Luckiest Guy"
        if(round <= 40) {
            ctx.strokeText("Next boss in: " + String((40 - round)/2).toLocaleString(), canvas.width*9/32, 37.5, canvas.width*3/8)
            ctx.fillText("Next boss in: " + String((40 - round)/2).toLocaleString(), canvas.width*9/32, 37.5, canvas.width*3/8)
        } else {
            ctx.strokeText("Next boss in: " + String((20 - round%20)/2).toLocaleString(), canvas.width*9/32, 37.5, canvas.width*3/8)
            ctx.fillText("Next boss in: " + String((20 - round%20)/2).toLocaleString(), canvas.width*9/32, 37.5, canvas.width*3/8)
        }
    }
    if(bossCountP2 == 0) {
        ctx.fillStyle = "white"
        ctx.strokeStyle = "black"
        ctx.lineWidth = 5
        ctx.textAlign = "center"
        ctx.font = "30px Luckiest Guy"
        if(round <= 40) {
            ctx.strokeText("Next boss in: " + String((40 - round)/2).toLocaleString(), canvas.width*23/32, 37.5, canvas.width*3/8)
            ctx.fillText("Next boss in: " + String((40 - round)/2).toLocaleString(), canvas.width*23/32, 37.5, canvas.width*3/8)
        } else {
            ctx.strokeText("Next boss in: " + String((20 - round%20)/2).toLocaleString(), canvas.width*23/32, 37.5, canvas.width*3/8)
            ctx.fillText("Next boss in: " + String((20 - round%20)/2).toLocaleString(), canvas.width*23/32, 37.5, canvas.width*3/8)
        }
    }

    for(var j = 0; j < bloons.length; j++) {
        if(bloons[j].isBoss && bloons[j].playerSide == 1) {
            ctx.fillStyle = "red"
            ctx.strokeStyle = "darkred"
            ctx.lineWidth = 5
            ctx.fillRect(canvas.width/8, 2.5, canvas.width*13/40 * (bloons[j].health/bloons[j].maxHealth), 50)
            ctx.strokeRect(canvas.width/8, 2.5, canvas.width*13/40, 50)
            ctx.fillStyle = "white"
            ctx.strokeStyle = "black"
            ctx.textAlign = "center"
            ctx.font = "30px Luckiest Guy"
            ctx.strokeText(bloons[j].health.toLocaleString() + " / " + bloons[j].maxHealth.toLocaleString() + " - " + (Math.ceil(100*bloons[j].health/bloons[j].maxHealth)) + "%", canvas.width*23/80, 37.5, canvas.width*3/8)
            ctx.fillText(bloons[j].health.toLocaleString() + " / " + bloons[j].maxHealth.toLocaleString() + " - " + (Math.ceil(100*bloons[j].health/bloons[j].maxHealth)) + "%", canvas.width*23/80, 37.5, canvas.width*3/8)
        }
        if(bloons[j].isBoss && bloons[j].playerSide == 2) {
            ctx.fillStyle = "red"
            ctx.strokeStyle = "darkred"
            ctx.lineWidth = 5
            ctx.fillRect(canvas.width/8 + canvas.width * 17/40, 2.5, canvas.width*13/40 * (bloons[j].health/bloons[j].maxHealth), 50)
            ctx.strokeRect(canvas.width/8 + canvas.width * 17/40, 2.5, canvas.width*13/40, 50)
            ctx.fillStyle = "white"
            ctx.strokeStyle = "black"
            ctx.textAlign = "center"
            ctx.font = "30px Luckiest Guy"
            ctx.strokeText(bloons[j].health.toLocaleString() + " / " + bloons[j].maxHealth.toLocaleString() + " - " + (Math.ceil(100*bloons[j].health/bloons[j].maxHealth)) + "%", canvas.width*23/80 + canvas.width * 17/40, 37.5, canvas.width*3/8)
            ctx.fillText(bloons[j].health.toLocaleString() + " / " + bloons[j].maxHealth.toLocaleString() + " - " + (Math.ceil(100*bloons[j].health/bloons[j].maxHealth)) + "%", canvas.width*23/80 + canvas.width * 17/40, 37.5, canvas.width*3/8)
        }
    }
}

function drawSelectedTowerRanges() {
    for(var i = 0; i < towers.length; i++) {
        if(towers[i].selected && towers[i].towerType != "sniper" && towers[i].towerType != "mortar") {
            ctx.lineWidth = 3
            ctx.strokeStyle = "black"
            ctx.beginPath()
            ctx.arc(towers[i].x, towers[i].y, towers[i].range, 0, Math.PI * 2)
            ctx.stroke()
        } else if(towers[i].selected && (towers[i].towerType == "sniper" || towers[i].towerType == "mortar")) {
            ctx.lineWidth = 3
            ctx.strokeStyle = "black"
            ctx.beginPath()
            ctx.arc(towers[i].x, towers[i].y, 50, 0, Math.PI * 2)
            ctx.stroke()
        }
    }
}

function drawActiveGameScreen() {
    drawBattlefieldBackground()
    drawUI()

    for(var i = 0; i < projectiles.length; i++) {
        projectiles[i].draw()
    }
    for(var j = 0; j < subtowers.length; j++) {
        subtowers[j].draw()
    }
    for(var k = 0; k < towers.length; k++) {
        towers[k].draw()
    }
    for(var l = bloons.length - 1; l >= 0; l--) {
        if(bloons[l].pathPos > 0) {
            bloons[l].draw()
        }
    }
    for(var m = 0; m < images.length; m++) {
        images[m].draw()
    }
    for(var n = 0; n < bananas.length; n++) {
        bananas[n].draw()
    }
    for(var p = 0; p < moneyText.length; p++) {
        moneyText[p].draw()
    }
    drawSelectedTowerRanges()
    drawBossBars()
    for(var q = 0; q < images2.length; q++) {
        images2[q].draw()
    }

    if(practiceMode && nonPlayableSide == 1) {
        if(cursor[1]) {
            cursor[1].draw()
        }
    } else if(practiceMode && nonPlayableSide == 2) {
        if(cursor[0]) {
            cursor[0].draw()
        }
    } else if(practiceMode == false) {
        if(cursor[0]) {
            cursor[0].draw()
        }
        if(cursor[1]) {
            cursor[1].draw()
        }
    }

    if(gamePaused) {
        drawPauseOverlay()
    }
}

function drawGameOverScreen() {
    ctx.fillStyle = "darkblue"
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.lineWidth = 7
    ctx.strokeStyle = "black"
    ctx.fillStyle = "white"
    ctx.font = "40px Luckiest Guy"
    ctx.textAlign = "center"
    if(p1lives > 0 && p2lives <= 0) {
        ctx.strokeText("Victory!", canvas.width/4, canvas.height/8, canvas.width)
        ctx.strokeText("Defeat!", 3*canvas.width/4, canvas.height/8, canvas.width)
        ctx.fillText("Victory!", canvas.width/4, canvas.height/8, canvas.width)
        ctx.fillText("Defeat!", 3*canvas.width/4, canvas.height/8, canvas.width)
    } else if(p1lives <= 0 && p2lives > 0) {
        ctx.strokeText("Defeat!", canvas.width/4, canvas.height/8, canvas.width)
        ctx.strokeText("Victory!", 3*canvas.width/4, canvas.height/8, canvas.width)
        ctx.fillText("Defeat!", canvas.width/4, canvas.height/8, canvas.width)
        ctx.fillText("Victory!", 3*canvas.width/4, canvas.height/8, canvas.width)
    } else {
        ctx.strokeText("Tie!", canvas.width/4, canvas.height/8, canvas.width)
        ctx.strokeText("Tie!", 3*canvas.width/4, canvas.height/8, canvas.width)
        ctx.fillText("Tie!", canvas.width/4, canvas.height/8, canvas.width)
        ctx.fillText("Tie!", 3*canvas.width/4, canvas.height/8, canvas.width)
    }
}

function renderGuestFrame() {
    ctx.clearRect(0, 0, canvas.width, canvas.height)

    if(!latestGuestSnapshot) {
        ctx.fillStyle = "black"
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.lineWidth = 6
        ctx.strokeStyle = "black"
        ctx.fillStyle = "white"
        ctx.font = "40px Luckiest Guy"
        ctx.textAlign = "center"
        ctx.strokeText("Join a room to start watching.", canvas.width/2, canvas.height/2, canvas.width)
        ctx.fillText("Join a room to start watching.", canvas.width/2, canvas.height/2, canvas.width)
        nativeRequestAnimationFrame(renderGuestFrame)
        return
    }

    if(gameStarted == false) {
        drawPregameScreen()
    } else if(gameOver == false) {
        drawActiveGameScreen()
    } else {
        drawGameOverScreen()
    }

    ctx.lineWidth = 3
    ctx.strokeStyle = "black"
    ctx.fillStyle = "white"
    ctx.font = "20px Luckiest Guy"
    ctx.textAlign = "right"
    ctx.strokeText(versionText, canvas.width, canvas.height*47/48, canvas.width/4)
    ctx.fillText(versionText, canvas.width, canvas.height*47/48, canvas.width/4)

    nativeRequestAnimationFrame(renderGuestFrame)
}

function handleGuestMessage(message) {
    if(message.type === "room-joined") {
        guestRoomCode = message.roomCode
        networkLobby.classList.add("hidden")
        setBanner("Joined room " + guestRoomCode + " - waiting for host")
        return
    }

    if(message.type === "snapshot") {
        applyGuestSnapshot(message.snapshot)
        setBanner("Connected to room " + guestRoomCode)
        return
    }

    if(message.type === "host-disconnected") {
        latestGuestSnapshot = null
        networkLobby.classList.remove("hidden")
        setLobbyStatus("Host disconnected.")
        setBanner("")
        return
    }

    if(message.type === "error") {
        setLobbyStatus(message.message)
    }
}

function connectGuestSocket(onConnected) {
    if(guestSocket && guestSocket.readyState === WebSocket.OPEN) {
        onConnected()
        return
    }

    guestSocket = new WebSocket(getWebSocketUrl())
    guestSocket.onopen = function() {
        onConnected()
    }
    guestSocket.onmessage = function(event) {
        handleGuestMessage(JSON.parse(event.data))
    }
    guestSocket.onclose = function() {
        latestGuestSnapshot = null
        networkLobby.classList.remove("hidden")
        setBanner("")
        setLobbyStatus("Connection closed.")
    }
    guestSocket.onerror = function() {
        setLobbyStatus("Could not connect to the multiplayer server.")
    }
}

function joinRoom() {
    var roomCode = roomCodeInput.value.trim().toUpperCase()
    if(roomCode.length !== 6) {
        setLobbyStatus("Enter a 6 character room code.")
        return
    }

    setLobbyStatus("Joining room...")
    connectGuestSocket(function() {
        sendGuestMessage("join-room", { roomCode: roomCode })
    })
}

window.addEventListener("keydown", function(event) {
    if(networkLobby.classList.contains("hidden") == false) {
        return
    }
    if(!guestAllowedKeyCodes[event.keyCode]) {
        return
    }
    if(event.repeat) {
        event.preventDefault()
        return
    }

    sendGuestMessage("remote-input", {
        keyCode: event.keyCode,
        eventType: "keydown",
    })
    event.preventDefault()
})

window.addEventListener("keyup", function(event) {
    if(networkLobby.classList.contains("hidden") == false) {
        return
    }
    if(!guestAllowedKeyCodes[event.keyCode]) {
        return
    }

    sendGuestMessage("remote-input", {
        keyCode: event.keyCode,
        eventType: "keyup",
    })
    event.preventDefault()
})

canvas.addEventListener("mousedown", function(event) {
    if(!latestGuestSnapshot) {
        return
    }

    var point = getCanvasPointFromEvent(event)
    sendGuestMessage("remote-click", point)
    event.preventDefault()
})

joinOnlineButton.addEventListener("click", joinRoom)
backHomeButton.addEventListener("click", function() {
    location.href = "index.html"
})
roomCodeInput.addEventListener("input", function() {
    roomCodeInput.value = roomCodeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, "")
})
roomCodeInput.addEventListener("keydown", function(event) {
    if(event.key === "Enter") {
        joinRoom()
    }
})

renderGuestFrame()

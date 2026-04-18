// Host-authoritative online multiplayer.
// Host runs the full simulation and sends compact game snapshots to the guest.

var networkClientRole = "local"
var networkSocket = null
var networkRoomCode = ""
var networkGuestConnected = false
var networkSnapshotIntervalId = null

var networkLobby = document.getElementById("networkLobby")
var networkBanner = document.getElementById("networkBanner")
var networkLobbyStatus = document.getElementById("networkLobbyStatus")
var networkHomeView = document.getElementById("networkHomeView")
var networkJoinView = document.getElementById("networkJoinView")
var playLocalButton = document.getElementById("playLocalButton")
var hostOnlineButton = document.getElementById("hostOnlineButton")
var showJoinViewButton = document.getElementById("showJoinViewButton")
var joinOnlineButton = document.getElementById("joinOnlineButton")
var backToHomeButton = document.getElementById("backToHomeButton")
var roomCodeInput = document.getElementById("roomCodeInput")
var requestedGameMode = new URLSearchParams(location.search).get("mode") || ""

var guestControlledKeyCodes = {}
guestControlledKeyCodes[KEY_CODES.pause] = true
guestControlledKeyCodes[KEY_CODES.p2Up] = true
guestControlledKeyCodes[KEY_CODES.p2Left] = true
guestControlledKeyCodes[KEY_CODES.p2Down] = true
guestControlledKeyCodes[KEY_CODES.p2Right] = true
guestControlledKeyCodes[KEY_CODES.p2Select] = true
guestControlledKeyCodes[KEY_CODES.p2Decal] = true
guestControlledKeyCodes[KEY_CODES.p2Path1] = true
guestControlledKeyCodes[KEY_CODES.p2Path2] = true
guestControlledKeyCodes[KEY_CODES.p2Path3] = true
guestControlledKeyCodes[KEY_CODES.p2Sell] = true
guestControlledKeyCodes[KEY_CODES.p2Target] = true
guestControlledKeyCodes[KEY_CODES.p2Boost1] = true
guestControlledKeyCodes[KEY_CODES.p2Boost2] = true
guestControlledKeyCodes[KEY_CODES.p2BloonNext] = true
guestControlledKeyCodes[KEY_CODES.p2BloonPrev] = true
guestControlledKeyCodes[KEY_CODES.p2Send] = true
guestControlledKeyCodes[KEY_CODES.p2AutoEco] = true

function setNetworkLobbyStatus(text) {
    if(networkLobbyStatus) {
        networkLobbyStatus.textContent = text || ""
    }
}

function setNetworkBanner(text) {
    if(!networkBanner) {
        return
    }

    if(text) {
        networkBanner.textContent = text
        networkBanner.classList.remove("hidden")
    } else {
        networkBanner.textContent = ""
        networkBanner.classList.add("hidden")
    }
}

function showNetworkHomeView() {
    if(networkHomeView) {
        networkHomeView.classList.remove("hidden")
    }
    if(networkJoinView) {
        networkJoinView.classList.add("hidden")
    }
    setNetworkLobbyStatus("")
}

function hideNetworkLobby() {
    if(networkLobby) {
        networkLobby.classList.add("hidden")
    }
}

function getWebSocketUrl() {
    if(window.BTDB_MULTIPLAYER_SERVER) {
        return window.BTDB_MULTIPLAYER_SERVER
    }

    if(location.protocol === "file:") {
        return ""
    }

    return (location.protocol === "https:" ? "wss://" : "ws://") + location.host
}

function sendNetworkMessage(type, payload) {
    if(networkSocket && networkSocket.readyState === WebSocket.OPEN) {
        networkSocket.send(JSON.stringify(Object.assign({ type: type }, payload || {})))
    }
}

function connectToNetworkServer(onConnected) {
    var socketUrl = getWebSocketUrl()
    if(socketUrl === "") {
        setNetworkLobbyStatus("Open the game through the Node server to use online multiplayer.")
        return
    }

    if(networkSocket && networkSocket.readyState === WebSocket.OPEN) {
        onConnected()
        return
    }

    networkSocket = new WebSocket(socketUrl)
    networkSocket.onopen = function() {
        onConnected()
    }
    networkSocket.onmessage = function(event) {
        handleNetworkMessage(JSON.parse(event.data))
    }
    networkSocket.onclose = handleSocketClosed
    networkSocket.onerror = function() {
        setNetworkLobbyStatus("Could not connect to the multiplayer server.")
    }
}

function serializeDrawableItem(item, keys) {
    var serialized = {}
    for(var i = 0; i < keys.length; i++) {
        if(typeof item[keys[i]] !== "undefined") {
            serialized[keys[i]] = item[keys[i]]
        }
    }
    return serialized
}

function serializeTower(tower) {
    var serialized = serializeDrawableItem(tower, [
        "x", "y", "radius", "range", "towerType", "playerSide", "selected",
        "path1Upgrades", "path2Upgrades", "path3Upgrades", "rotationAngle", "popCount",
    ])

    if(tower.selected) {
        serialized.totalCost = tower.totalCost
        serialized.towerVar = tower.towerVar
        serialized.cashGenerated = tower.cashGenerated
        serialized.dpsCount = tower.dpsCount
        serialized.targetPrio = tower.targetPrio
        serialized.degree = tower.degree
        serialized.path1Name = tower.path1Name
        serialized.path2Name = tower.path2Name
        serialized.path3Name = tower.path3Name
        serialized.path1Cost = tower.path1Cost
        serialized.path2Cost = tower.path2Cost
        serialized.path3Cost = tower.path3Cost
    }

    return serialized
}

function serializeBloon(bloon) {
    return serializeDrawableItem(bloon, [
        "x", "y", "radius", "drawRad", "image", "playerSide", "isAI", "dpsTicks",
        "health", "healthFactor", "pathPos", "isBoss", "maxHealth",
    ])
}

function serializeProjectile(projectile) {
    return serializeDrawableItem(projectile, ["x", "y", "radius", "image", "rotationAngle", "playerSide"])
}

function serializeSubtower(subtower) {
    return serializeDrawableItem(subtower, ["x", "y", "radius", "towerType", "rotationAngle", "playerSide"])
}

function serializeBanana(banana) {
    return serializeDrawableItem(banana, ["x", "y", "radius", "image", "playerSide"])
}

function serializeMoneyText(item) {
    return serializeDrawableItem(item, ["x", "y", "text", "mode"])
}

function serializeImagesItem(item) {
    return serializeDrawableItem(item, ["x", "y", "radius", "image", "lifespan", "text", "rotationAngle"])
}

function serializeDisplayItem(item) {
    return serializeDrawableItem(item, [
        "x", "y", "radius", "image", "internalImage", "text", "cost", "count", "health",
        "eco", "spacing", "roundUnlock", "playerSide", "selected", "showColumn",
    ])
}

function serializeQueueItem(item) {
    return serializeDrawableItem(item, ["health", "count"])
}

function serializeCursor(cursorItem) {
    return serializeDrawableItem(cursorItem, ["x", "y", "playerSide"])
}

function getNetworkSnapshot() {
    return {
        gameTimeNow: gameNow(),
        timeGameStarted: timeGameStarted,
        gameStarted: gameStarted,
        gameOver: gameOver,
        gamePaused: gamePaused,
        round: round,
        mapNumber: mapNumber,
        practiceMode: practiceMode,
        nonPlayableSide: nonPlayableSide,
        bossMode: bossMode,
        p1money: p1money,
        p2money: p2money,
        p1eco: p1eco,
        p2eco: p2eco,
        p1lives: p1lives,
        p2lives: p2lives,
        p1decal: p1decal,
        p2decal: p2decal,
        p1AutoEco: p1AutoEco,
        p2AutoEco: p2AutoEco,
        p1SelectedBloon: p1SelectedBloon,
        p2SelectedBloon: p2SelectedBloon,
        p1BloonSendRound: p1BloonSendRound,
        p2BloonSendRound: p2BloonSendRound,
        p1BoostTypes: p1BoostTypes,
        p2BoostTypes: p2BoostTypes,
        p1Boost1Count: p1Boost1Count,
        p2Boost1Count: p2Boost1Count,
        p1Boost2Count: p1Boost2Count,
        p2Boost2Count: p2Boost2Count,
        p1Boost1Expires: p1Boost1Expires,
        p2Boost1Expires: p2Boost1Expires,
        p1Boost2Expires: p1Boost2Expires,
        p2Boost2Expires: p2Boost2Expires,
        p1TotalPopCount: p1TotalPopCount,
        p2TotalPopCount: p2TotalPopCount,
        p1TotalCashGenerated: p1TotalCashGenerated,
        p2TotalCashGenerated: p2TotalCashGenerated,
        p1CashGenWithEco: p1CashGenWithEco,
        p2CashGenWithEco: p2CashGenWithEco,
        UITowers: UITowers.map(serializeDisplayItem),
        UIBoosts: UIBoosts.map(serializeDrawableItemForTowers),
        displayBloons: displayBloons.map(serializeDisplayItem),
        p1BloonQueue: p1BloonQueue.map(serializeQueueItem),
        p2BloonQueue: p2BloonQueue.map(serializeQueueItem),
        images: images.map(serializeImagesItem),
        images2: images2.map(serializeImagesItem),
        moneyText: moneyText.map(serializeMoneyText),
        towers: towers.map(serializeTower),
        subtowers: subtowers.map(serializeSubtower),
        projectiles: projectiles.map(serializeProjectile),
        bloons: bloons.map(serializeBloon),
        bananas: bananas.map(serializeBanana),
        cursor: cursor.map(serializeCursor),
    }
}

function serializeDrawableItemForTowers(item) {
    return serializeDrawableItem(item, ["x", "y", "radius", "image", "text", "cost"])
}

function startSnapshotSync() {
    stopSnapshotSync()
    sendNetworkMessage("snapshot", { snapshot: getNetworkSnapshot() })
    networkSnapshotIntervalId = nativeSetInterval(function() {
        sendNetworkMessage("snapshot", { snapshot: getNetworkSnapshot() })
    }, 67)
}

function stopSnapshotSync() {
    if(networkSnapshotIntervalId != null) {
        nativeClearInterval(networkSnapshotIntervalId)
        networkSnapshotIntervalId = null
    }
}

function clearRemoteControlledKeys() {
    for(var keyCode in guestControlledKeyCodes) {
        keyState[keyCode] = false
    }
}

function applyRemoteInput(message) {
    if(!guestControlledKeyCodes[message.keyCode]) {
        return
    }

    keyState[message.keyCode] = message.eventType === "keydown"
    if(message.keyCode === KEY_CODES.pause && message.eventType === "keydown" && pauseToggleReady()) {
        markPauseToggleUsed()
        toggleGamePaused()
    }
}

function applyRemoteClick(message) {
    if(gamePaused && pauseMenuContainsPoint(message.x, message.y)) {
        markPauseToggleUsed()
        setGamePaused(false)
    }
}

function handleNetworkMessage(message) {
    if(message.type === "room-created") {
        networkRoomCode = message.roomCode
        networkClientRole = "host"
        hideNetworkLobby()
        setNetworkBanner("Room " + networkRoomCode + " - waiting for player 2")
        return
    }

    if(message.type === "guest-joined") {
        networkGuestConnected = true
        setNetworkBanner("Room " + networkRoomCode + " - player 2 connected")
        startSnapshotSync()
        return
    }

    if(message.type === "guest-disconnected") {
        networkGuestConnected = false
        stopSnapshotSync()
        clearRemoteControlledKeys()
        setNetworkBanner("Room " + networkRoomCode + " - player 2 disconnected")
        return
    }

    if(message.type === "host-disconnected") {
        stopSnapshotSync()
        clearRemoteControlledKeys()
        showNetworkHomeView()
        setNetworkLobbyStatus("Host disconnected.")
        setNetworkBanner("")
        return
    }

    if(message.type === "remote-input") {
        applyRemoteInput(message)
        return
    }

    if(message.type === "remote-click") {
        applyRemoteClick(message)
        return
    }

    if(message.type === "error") {
        setNetworkLobbyStatus(message.message)
    }
}

function handleSocketClosed() {
    stopSnapshotSync()
    clearRemoteControlledKeys()
    networkGuestConnected = false

    if(networkClientRole === "host") {
        setNetworkBanner("Connection closed")
    }
}

function startLocalMode() {
    networkClientRole = "local"
    hideNetworkLobby()
    setNetworkBanner("")
}

function startHostingMode() {
    setNetworkLobbyStatus("Connecting to server...")
    connectToNetworkServer(function() {
        sendNetworkMessage("create-room")
    })
}

window.networkShouldIgnoreLocalKeyCode = function(keyCode) {
    return networkClientRole === "host" && networkGuestConnected && guestControlledKeyCodes[keyCode] === true
}

window.networkHandleLocalKeyEvent = function() {
    return false
}

window.networkHandleLocalMouseDown = function() {
    return false
}

playLocalButton.addEventListener("click", startLocalMode)
hostOnlineButton.addEventListener("click", startHostingMode)
showJoinViewButton.addEventListener("click", function() {
    location.href = "join.html"
})
if(joinOnlineButton) {
    joinOnlineButton.addEventListener("click", function() {
        location.href = "join.html"
    })
}
if(backToHomeButton) {
    backToHomeButton.addEventListener("click", showNetworkHomeView)
}
if(roomCodeInput) {
    roomCodeInput.addEventListener("input", function() {
        roomCodeInput.value = roomCodeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, "")
    })
}

showNetworkHomeView()

if(requestedGameMode === "local") {
    startLocalMode()
} else if(requestedGameMode === "host") {
    startHostingMode()
}

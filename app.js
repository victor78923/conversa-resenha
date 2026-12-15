import { firebaseConfig } from "./firebase-config.js";

let authSdk;
let databaseSdk;

const elements = {
  configNotice: document.querySelector("#configNotice"),
  connection: document.querySelector("#connection"),
  connectionText: document.querySelector("#connectionText"),
  displayName: document.querySelector("#displayName"),
  createRoom: document.querySelector("#createRoom"),
  joinRoom: document.querySelector("#joinRoom"),
  joinForm: document.querySelector("#joinForm"),
  roomIdInput: document.querySelector("#roomIdInput"),
  roomActions: document.querySelector("#roomActions"),
  roomPanel: document.querySelector("#roomPanel"),
  roomTitle: document.querySelector("#roomTitle"),
  roomIdLabel: document.querySelector("#roomIdLabel"),
  inviteLink: document.querySelector("#inviteLink"),
  copyId: document.querySelector("#copyId"),
  shareLink: document.querySelector("#shareLink"),
  leaveRoom: document.querySelector("#leaveRoom"),
  messages: document.querySelector("#messages"),
  emptyMessages: document.querySelector("#emptyMessages"),
  messageForm: document.querySelector("#messageForm"),
  messageInput: document.querySelector("#messageInput"),
  sendMessage: document.querySelector("#sendMessage"),
  feedback: document.querySelector("#feedback")
};

const state = {
  app: null,
  auth: null,
  database: null,
  uid: null,
  roomId: null,
  messageListener: null,
  memberListener: null,
  connectionListener: null,
  signingIn: false,
  leaving: false,
  messages: new Map()
};

try {
  const storedName = localStorage.getItem("conversa-resenha-name");
  if (storedName) elements.displayName.value = storedName;
} catch {
  showFeedback("O navegador não permite salvar seu nome. Você ainda pode usar o chat nesta sessão.", "error");
}

const inviteRoomId = new URLSearchParams(location.search).get("room");
if (inviteRoomId && isValidRoomId(inviteRoomId)) {
  elements.roomIdInput.value = inviteRoomId;
  if (!elements.displayName.value.trim()) {
    showFeedback("Convite reconhecido. Escolha um nome para entrar na sala.", "success");
    elements.displayName.focus();
  }
}

function isValidRoomId(roomId) {
  return typeof roomId === "string" && roomId.length > 0 && roomId.length <= 128 && /^[A-Za-z0-9_-]+$/.test(roomId);
}

function hasFirebaseConfig() {
  return ["apiKey", "authDomain", "databaseURL", "projectId", "appId"]
    .every((key) => typeof firebaseConfig[key] === "string" && firebaseConfig[key].trim().length > 0);
}

function showFeedback(message, kind = "") {
  elements.feedback.textContent = message;
  elements.feedback.dataset.kind = kind;
}

function setConnection(stateName, label) {
  elements.connection.dataset.state = stateName;
  elements.connectionText.textContent = label;
}

function setBusy(isBusy) {
  const canAct = Boolean(state.uid) && !isBusy && !state.roomId;
  elements.createRoom.disabled = !canAct;
  elements.joinRoom.disabled = !canAct;
  elements.sendMessage.disabled = !state.roomId || isBusy || !elements.messageInput.value.trim();
}

function roomRef(roomId, ...segments) {
  return databaseSdk.ref(state.database, ["rooms", roomId, ...segments].join("/"));
}

function displayName() {
  return elements.displayName.value.trim().slice(0, 32);
}

function saveName() {
  const name = displayName();
  if (name) {
    try {
      localStorage.setItem("conversa-resenha-name", name);
    } catch {
      showFeedback("Não foi possível salvar seu nome neste navegador.", "error");
    }
  }
  return name;
}

function createRoomId() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${((parseInt(hex[16], 16) & 3) | 8).toString(16)}${hex.slice(17, 20)}-${hex.slice(20)}`;
}

function makeInviteUrl(roomId) {
  const url = new URL(location.href);
  url.search = "";
  url.hash = "";
  url.searchParams.set("room", roomId);
  return url.href;
}

function friendlyError(error) {
  const code = error?.code || "";
  if (code.includes("permission-denied")) return "Ação não autorizada. Confira as regras do Realtime Database e se você entrou na sala correta.";
  if (code.includes("network-request-failed") || code.includes("unavailable")) return "Sem conexão com o Firebase. Verifique a internet e tente novamente.";
  if (code.includes("operation-not-allowed")) return "O login anônimo não está habilitado no Firebase Authentication.";
  if (code.includes("invalid-api-key") || code.includes("auth/invalid-api-key")) return "A configuração Web do Firebase parece inválida.";
  return error?.message || "Não foi possível concluir a ação. Tente novamente.";
}

function showRoom(roomId) {
  state.roomId = roomId;
  state.messages.clear();
  elements.roomIdLabel.textContent = roomId;
  elements.inviteLink.value = makeInviteUrl(roomId);
  elements.roomTitle.textContent = `Sala ${roomId.slice(0, 8)}`;
  elements.roomActions.hidden = true;
  elements.roomPanel.hidden = false;
  elements.displayName.disabled = true;
  elements.messages.replaceChildren(elements.emptyMessages);
  setBusy(false);
  elements.messageInput.focus();
  listenToRoom(roomId);
}

function clearRoom() {
  state.roomId = null;
  state.messages.clear();
  elements.roomPanel.hidden = true;
  elements.roomActions.hidden = false;
  elements.displayName.disabled = false;
  elements.messages.replaceChildren(elements.emptyMessages);
  elements.messageForm.reset();
  setBusy(false);
}

function listenToRoom(roomId) {
  const memberRef = roomRef(roomId, "members", state.uid);
  state.messageListener = databaseSdk.onValue(
    databaseSdk.query(roomRef(roomId, "messages"), databaseSdk.orderByChild("createdAt"), databaseSdk.limitToLast(100)),
    (snapshot) => {
      state.messages.clear();
      snapshot.forEach((child) => state.messages.set(child.key, { id: child.key, ...child.val() }));
      renderMessages();
    },
    (error) => showFeedback(`Não foi possível carregar mensagens. ${friendlyError(error)}`, "error")
  );
  state.memberListener = databaseSdk.onValue(memberRef, (snapshot) => {
    if (!snapshot.exists() && state.roomId === roomId && !state.leaving) {
      stopRoomListeners();
      clearRoom();
      showFeedback("Seu acesso à sala foi removido.", "error");
    }
  }, (error) => showFeedback(`Não foi possível verificar sua participação. ${friendlyError(error)}`, "error"));
}

function stopRoomListeners() {
  if (state.messageListener) state.messageListener();
  if (state.memberListener) state.memberListener();
  state.messageListener = null;
  state.memberListener = null;
}

function renderMessages() {
  const messages = Array.from(state.messages.values())
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0) || a.id.localeCompare(b.id));
  const content = document.createDocumentFragment();
  if (!messages.length) {
    content.append(elements.emptyMessages);
  } else {
    for (const message of messages) {
      const article = document.createElement("article");
      article.className = `message${message.senderUid === state.uid ? " own-message" : ""}`;

      const meta = document.createElement("div");
      meta.className = "message-meta";
      const name = document.createElement("span");
      name.className = "message-name";
      name.textContent = message.name || "Participante";
      const time = document.createElement("time");
      time.className = "message-time";
      if (Number.isFinite(message.createdAt)) {
        const date = new Date(message.createdAt);
        if (!Number.isNaN(date.getTime())) {
          time.dateTime = date.toISOString();
          time.textContent = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(date);
        }
      } else {
        time.textContent = "enviando...";
      }
      meta.append(name, time);

      const text = document.createElement("p");
      text.className = "message-text";
      text.textContent = message.text || "";
      article.append(meta, text);
      content.append(article);
    }
  }
  elements.messages.replaceChildren(content);
  elements.messages.scrollTop = elements.messages.scrollHeight;
}

async function enterRoom(roomId) {
  const name = saveName();
  if (!name) {
    elements.displayName.focus();
    showFeedback("Escolha um nome antes de entrar na sala.", "error");
    return;
  }
  if (!isValidRoomId(roomId)) {
    showFeedback("Esse ID de sala não é válido.", "error");
    return;
  }

  setBusy(true);
  showFeedback("Entrando na sala...");
  try {
    const memberRef = roomRef(roomId, "members", state.uid);
    const existingMember = await databaseSdk.get(memberRef);
    if (existingMember.exists()) {
      await databaseSdk.update(memberRef, { name });
    } else {
      await databaseSdk.set(memberRef, { name, joinedAt: databaseSdk.serverTimestamp() });
    }
    showRoom(roomId);
    showFeedback("Você entrou na sala.", "success");
  } catch (error) {
    setBusy(false);
    showFeedback(`Não foi possível entrar. Confira o ID e as regras do banco. ${friendlyError(error)}`, "error");
  }
}

async function createRoom() {
  const name = saveName();
  if (!name) {
    elements.displayName.focus();
    showFeedback("Escolha um nome antes de criar a sala.", "error");
    return;
  }

  let roomId = "";
  setBusy(true);
  showFeedback("Criando sua sala...");
  try {
    roomId = createRoomId();
    await databaseSdk.set(roomRef(roomId, "info"), {
      ownerUid: state.uid,
      createdAt: databaseSdk.serverTimestamp()
    });
    await databaseSdk.set(roomRef(roomId, "members", state.uid), {
      name,
      joinedAt: databaseSdk.serverTimestamp()
    });
    showRoom(roomId);
    showFeedback("Sala criada. Compartilhe o link para convidar outras pessoas.", "success");
  } catch (error) {
    setBusy(false);
    if (roomId) elements.roomIdInput.value = roomId;
    const recoveryHint = roomId ? ` O ID gerado foi colocado no campo de entrada para você tentar novamente.` : "";
    showFeedback(`Não foi possível criar ou acessar a sala.${recoveryHint} ${friendlyError(error)}`, "error");
  }
}

async function copyText(text, successMessage) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
    } else {
      const temporary = document.createElement("textarea");
      temporary.value = text;
      temporary.setAttribute("readonly", "");
      temporary.style.position = "fixed";
      temporary.style.opacity = "0";
      document.body.append(temporary);
      temporary.select();
      const copied = document.execCommand("copy");
      temporary.remove();
      if (!copied) throw new Error("Seu navegador não permitiu copiar. Selecione e copie o texto manualmente.");
    }
    showFeedback(successMessage, "success");
  } catch (error) {
    showFeedback(error.message || "Não foi possível copiar. Selecione e copie o texto manualmente.", "error");
  }
}

elements.createRoom.addEventListener("click", createRoom);
elements.joinForm.addEventListener("submit", (event) => {
  event.preventDefault();
  void enterRoom(elements.roomIdInput.value.trim());
});
elements.displayName.addEventListener("input", () => {
  const canAct = Boolean(state.uid) && !state.roomId && displayName().length > 0;
  elements.createRoom.disabled = !canAct;
  elements.joinRoom.disabled = !canAct;
});
elements.copyId.addEventListener("click", () => void copyText(state.roomId, "ID da sala copiado."));
elements.shareLink.addEventListener("click", async () => {
  const url = elements.inviteLink.value;
  if (navigator.share) {
    try {
      await navigator.share({ title: "Convite para uma sala", text: "Entre na minha sala de conversa.", url });
      showFeedback("Convite compartilhado.", "success");
      return;
    } catch (error) {
      if (error.name === "AbortError") return;
    }
  }
  await copyText(url, "Link copiado. Envie para quem quiser convidar.");
});
elements.messageForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const text = elements.messageInput.value.trim();
  if (!text || !state.roomId || !state.uid) return;
  const roomId = state.roomId;
  elements.sendMessage.disabled = true;
  try {
    const messageRef = databaseSdk.push(roomRef(roomId, "messages"));
    await databaseSdk.set(messageRef, {
      senderUid: state.uid,
      name: displayName(),
      text: text.slice(0, 1000),
      createdAt: databaseSdk.serverTimestamp()
    });
    elements.messageInput.value = "";
    elements.messageInput.focus();
  } catch (error) {
    showFeedback(`Não foi possível enviar a mensagem. ${friendlyError(error)}`, "error");
  } finally {
    elements.sendMessage.disabled = !state.roomId || !elements.messageInput.value.trim();
  }
});
elements.leaveRoom.addEventListener("click", async () => {
  if (!state.roomId || !state.uid) return;
  const roomId = state.roomId;
  state.leaving = true;
  stopRoomListeners();
  try {
    await databaseSdk.remove(roomRef(roomId, "members", state.uid));
    clearRoom();
    const url = new URL(location.href);
    url.searchParams.delete("room");
    history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    showFeedback("Você saiu da sala.", "success");
  } catch (error) {
    listenToRoom(roomId);
    showFeedback(`Não foi possível sair da sala. ${friendlyError(error)}`, "error");
  } finally {
    state.leaving = false;
  }
});

elements.messageInput.addEventListener("input", () => {
  elements.sendMessage.disabled = !state.roomId || !elements.messageInput.value.trim();
});

if (!hasFirebaseConfig()) {
  elements.configNotice.hidden = false;
  setConnection("error", "Configuração pendente");
  setBusy(true);
} else {
  void startFirebase();
}

async function startFirebase() {
  try {
    setConnection("connecting", "Conectando...");
    const [appSdk, loadedAuthSdk, loadedDatabaseSdk] = await Promise.all([
      import("https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js"),
      import("https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js")
    ]);
    authSdk = loadedAuthSdk;
    databaseSdk = loadedDatabaseSdk;
    state.app = appSdk.initializeApp(firebaseConfig);
    state.auth = authSdk.getAuth(state.app);
    state.database = databaseSdk.getDatabase(state.app);
    state.connectionListener = databaseSdk.onValue(databaseSdk.ref(state.database, ".info/connected"), (snapshot) => {
      const online = snapshot.val() === true;
      setConnection(online ? "online" : "offline", online ? "Conectado" : "Reconectando...");
    }, () => setConnection("error", "Sem conexão"));

    authSdk.onAuthStateChanged(state.auth, (user) => {
      if (user) {
        state.uid = user.uid;
        const canAct = displayName().length > 0;
        elements.createRoom.disabled = !canAct;
        elements.joinRoom.disabled = !canAct;
        if (inviteRoomId && isValidRoomId(inviteRoomId) && canAct && !state.roomId) {
          void enterRoom(inviteRoomId);
        }
      } else if (!state.signingIn) {
        state.signingIn = true;
        authSdk.signInAnonymously(state.auth).catch((error) => {
          setConnection("error", "Falha na autenticação");
          showFeedback(`Não foi possível iniciar o login anônimo. ${friendlyError(error)}`, "error");
        }).finally(() => {
          state.signingIn = false;
        });
      }
    });
  } catch (error) {
    setConnection("error", "Falha na configuração");
    showFeedback(`Não foi possível iniciar o Firebase. ${friendlyError(error)}`, "error");
  }
}

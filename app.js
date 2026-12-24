import { firebaseConfig } from "./firebase-config.js";

const state = {
  app: null,
  auth: null,
  database: null,
  uid: null,
  profile: null,
  users: {},
  posts: {},
  stories: {},
  likes: {},
  comments: {},
  follows: {},
  notifications: {},
  view: "feed",
  profileUid: null,
  feedMode: "all",
  toastTimer: null
};

const elements = {
  configNotice: document.querySelector("#configNotice"),
  setupScreen: document.querySelector("#setupScreen"),
  setupForm: document.querySelector("#setupForm"),
  setupName: document.querySelector("#setupName"),
  setupUsername: document.querySelector("#setupUsername"),
  appShell: document.querySelector("#appShell"),
  mobileNav: document.querySelector(".mobile-nav"),
  connection: document.querySelector("#connection"),
  connectionText: document.querySelector("#connectionText"),
  sidebarAvatar: document.querySelector("#sidebarAvatar"),
  sidebarName: document.querySelector("#sidebarName"),
  sidebarUsername: document.querySelector("#sidebarUsername"),
  notificationDot: document.querySelector("#notificationDot"),
  mobileNotificationDot: document.querySelector("#mobileNotificationDot"),
  storiesRow: document.querySelector("#storiesRow"),
  feedPosts: document.querySelector("#feedPosts"),
  exploreUsers: document.querySelector("#exploreUsers"),
  userSearch: document.querySelector("#userSearch"),
  notificationList: document.querySelector("#notificationList"),
  profileView: document.querySelector("#profileView"),
  feedback: document.querySelector("#feedback"),
  createDialog: document.querySelector("#createDialog"),
  postForm: document.querySelector("#postForm"),
  postImage: document.querySelector("#postImage"),
  postPreview: document.querySelector("#postPreview"),
  postPreviewIcon: document.querySelector("#postPreviewIcon"),
  postPreviewText: document.querySelector("#postPreviewText"),
  postCaption: document.querySelector("#postCaption"),
  editProfileDialog: document.querySelector("#editProfileDialog"),
  editProfileForm: document.querySelector("#editProfileForm"),
  editName: document.querySelector("#editName"),
  editBio: document.querySelector("#editBio"),
  editPhoto: document.querySelector("#editPhoto"),
  storyImageInput: document.querySelector("#storyImageInput"),
  storyDialog: document.querySelector("#storyDialog"),
  storyContent: document.querySelector("#storyContent"),
  toast: document.querySelector("#toast")
};

const firebaseSdk = {};
const configuredKeys = ["apiKey", "authDomain", "databaseURL", "projectId", "appId"];

function isConfigured() {
  return configuredKeys.every((key) =>
    typeof firebaseConfig[key] === "string" && firebaseConfig[key].trim().length > 0
  );
}

function showToast(message, kind = "") {
  elements.toast.textContent = message;
  elements.toast.className = `toast visible${kind ? ` ${kind}` : ""}`;
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    elements.toast.className = "toast";
  }, 3600);
}

function setConnection(status, text) {
  elements.connection.dataset.state = status;
  elements.connectionText.textContent = text;
}

function friendlyError(error) {
  const code = error?.code || "";
  if (code.includes("permission-denied")) return "O Firebase recusou esta ação. Confira se as regras do README foram publicadas.";
  if (code.includes("network-request-failed") || code.includes("unavailable")) return "Sem conexão com o Firebase. Verifique a internet e tente novamente.";
  if (code.includes("operation-not-allowed")) return "Ative o provedor de login anônimo no Firebase Authentication.";
  if (code.includes("invalid-api-key")) return "A configuração do Firebase parece incorreta.";
  if (code.includes("quota-exceeded")) return "A cota gratuita do Firebase foi excedida.";
  return error?.message || "Não foi possível concluir. Tente novamente.";
}

function showFailure(message, error) {
  console.error(message, error);
  showToast(`${message} ${friendlyError(error)}`, "error");
}

function userRef(...path) {
  return firebaseSdk.ref(state.database, path.join("/"));
}

function entries(snapshot) {
  const value = snapshot.val() || {};
  return Object.entries(value).map(([key, item]) => [key, item]);
}

function profileFor(uid) {
  return state.users[uid] || { displayName: "Pessoa", username: "usuario", photo: "", bio: "" };
}

function userAvatar(profile, className = "avatar") {
  const avatar = document.createElement("span");
  avatar.className = className;
  if (profile.photo) {
    const image = document.createElement("img");
    image.src = profile.photo;
    image.alt = "";
    avatar.append(image);
  } else {
    avatar.textContent = (profile.displayName || profile.username || "?").trim().slice(0, 1).toLocaleUpperCase("pt-BR");
  }
  return avatar;
}

function normalizeUsername(value) {
  return value.trim().toLowerCase().replace(/^@/, "");
}

function validUsername(value) {
  return /^[a-z0-9._]{3,24}$/.test(value);
}

function setView(view, profileUid = state.uid) {
  state.view = view;
  state.profileUid = profileUid;
  document.querySelectorAll(".view").forEach((section) => {
    section.hidden = section.id !== `view-${view}`;
  });
  document.querySelectorAll("[data-nav]").forEach((button) => {
    button.classList.toggle("active", button.dataset.nav === view);
  });
  if (view === "profile") renderProfile();
  if (view === "explore") renderExplore();
  if (view === "notifications") renderNotifications();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function currentProfile() {
  return state.users[state.uid] || state.profile;
}

function refreshOwnProfile() {
  const profile = currentProfile();
  if (!profile) return;
  elements.sidebarName.textContent = profile.displayName;
  elements.sidebarUsername.textContent = `@${profile.username}`;
  elements.sidebarAvatar.replaceChildren();
  if (profile.photo) {
    const image = document.createElement("img");
    image.src = profile.photo;
    image.alt = "";
    elements.sidebarAvatar.append(image);
  } else {
    elements.sidebarAvatar.textContent = profile.displayName.slice(0, 1).toLocaleUpperCase("pt-BR");
  }
  renderStories();
  renderSuggestions();
  renderFeed();
  if (state.view === "profile") renderProfile();
}

function renderEmpty(container, title, copy, actionLabel = "", action = "") {
  const empty = document.createElement("div");
  empty.className = "empty-state";
  const heading = document.createElement("h2");
  heading.textContent = title;
  const paragraph = document.createElement("p");
  paragraph.textContent = copy;
  empty.append(heading, paragraph);
  if (actionLabel) {
    const button = document.createElement("button");
    button.className = "button button-primary";
    button.type = "button";
    button.dataset.action = action;
    button.textContent = actionLabel;
    empty.append(button);
  }
  container.replaceChildren(empty);
}

function sortedPosts() {
  return Object.entries(state.posts)
    .map(([id, post]) => ({ ...post, id }))
    .filter((post) => post && typeof post.uid === "string" && typeof post.image === "string")
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

function renderFeed() {
  if (!state.profile) return;
  let posts = sortedPosts();
  if (state.feedMode === "following") {
    const following = state.follows[state.uid] || {};
    posts = posts.filter((post) => post.uid === state.uid || following[post.uid]);
  }
  if (!posts.length) {
    renderEmpty(
      elements.feedPosts,
      state.feedMode === "following" ? "Seu feed está quietinho" : "Ainda não tem publicações",
      state.feedMode === "following"
        ? "Siga algumas pessoas ou publique sua primeira foto."
        : "Publique uma foto para começar a montar sua comunidade.",
      "Criar publicação",
      "create"
    );
    return;
  }
  elements.feedPosts.replaceChildren(...posts.map(renderPost));
}

function makeProfileButton(uid, profile, className = "post-author") {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.dataset.profile = uid;
  button.append(userAvatar(profile));
  const copy = document.createElement("span");
  copy.className = "post-author-copy";
  const name = document.createElement("strong");
  name.textContent = profile.displayName || "Pessoa";
  const username = document.createElement("small");
  username.textContent = `@${profile.username || "usuario"}`;
  copy.append(name, username);
  button.append(copy);
  return button;
}

function renderPost(post) {
  const profile = profileFor(post.uid);
  const article = document.createElement("article");
  article.className = "post-card";
  article.dataset.postId = post.id;

  const header = document.createElement("header");
  header.className = "post-head";
  header.append(makeProfileButton(post.uid, profile));
  if (post.uid === state.uid) {
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "post-more";
    remove.dataset.deletePost = post.id;
    remove.setAttribute("aria-label", "Excluir publicação");
    remove.textContent = "•••";
    header.append(remove);
  }

  const image = document.createElement("img");
  image.className = "post-image";
  image.src = post.image;
  image.alt = `Publicação de ${profile.displayName}`;
  image.loading = "lazy";

  const actions = document.createElement("div");
  actions.className = "post-actions";
  const liked = Boolean(state.likes[post.id]?.[state.uid]);
  const like = document.createElement("button");
  like.type = "button";
  like.className = `action-icon${liked ? " liked" : ""}`;
  like.dataset.likePost = post.id;
  like.setAttribute("aria-label", liked ? "Descurtir" : "Curtir");
  like.textContent = liked ? "♥" : "♡";
  const commentJump = document.createElement("button");
  commentJump.type = "button";
  commentJump.className = "action-icon";
  commentJump.dataset.focusComment = post.id;
  commentJump.setAttribute("aria-label", "Comentar");
  commentJump.textContent = "◯";
  actions.append(like, commentJump);

  const likeCount = Object.keys(state.likes[post.id] || {}).length;
  const likes = document.createElement("p");
  likes.className = "post-likes";
  likes.textContent = `${likeCount} ${likeCount === 1 ? "curtida" : "curtidas"}`;

  const caption = document.createElement("p");
  caption.className = "post-caption";
  const captionName = document.createElement("strong");
  captionName.textContent = profile.username || profile.displayName;
  caption.append(captionName, document.createTextNode(post.caption || ""));

  const time = document.createElement("time");
  time.className = "post-time";
  if (Number.isFinite(post.createdAt)) {
    time.dateTime = new Date(post.createdAt).toISOString();
    time.textContent = new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium" }).format(new Date(post.createdAt));
  }

  const commentDetails = document.createElement("details");
  commentDetails.className = "comments";
  const summary = document.createElement("summary");
  const postComments = Object.entries(state.comments[post.id] || {}).map(([id, comment]) => ({ ...comment, id }));
  summary.textContent = postComments.length
    ? `Ver todos os ${postComments.length} comentários`
    : "Adicionar um comentário";
  const commentList = document.createElement("div");
  commentList.className = "comment-list";
  for (const comment of postComments.slice(-4)) {
    const row = document.createElement("p");
    row.className = "comment";
    const commenter = document.createElement("strong");
    commenter.textContent = profileFor(comment.uid).username || "usuario";
    row.append(commenter, document.createTextNode(comment.text));
    commentList.append(row);
  }
  const form = document.createElement("form");
  form.className = "comment-form";
  form.dataset.commentForm = post.id;
  const input = document.createElement("input");
  input.maxLength = 500;
  input.placeholder = "Adicione um comentário...";
  input.setAttribute("aria-label", "Escreva um comentário");
  const submit = document.createElement("button");
  submit.type = "submit";
  submit.textContent = "Publicar";
  submit.disabled = true;
  input.addEventListener("input", () => { submit.disabled = !input.value.trim(); });
  form.append(input, submit);
  commentDetails.append(summary, commentList, form);

  article.append(header, image, actions, likes, caption, time, commentDetails);
  return article;
}

function renderStories() {
  const row = elements.storiesRow;
  row.replaceChildren();
  const ownStoryButton = document.createElement("button");
  ownStoryButton.className = "story-button story-add";
  ownStoryButton.type = "button";
  ownStoryButton.dataset.action = "add-story";
  const ownRing = document.createElement("span");
  ownRing.className = "story-ring";
  ownRing.append(userAvatar(currentProfile()));
  const ownLabel = document.createElement("small");
  ownLabel.textContent = "Seu story";
  ownStoryButton.append(ownRing, ownLabel);
  row.append(ownStoryButton);

  const stories = [];
  for (const [uid, byUser] of Object.entries(state.stories)) {
    for (const [id, story] of Object.entries(byUser || {})) {
      if (story && story.image && Number(story.expiresAt) > Date.now()) stories.push({ ...story, id, uid });
    }
  }
  stories.sort((a, b) => b.createdAt - a.createdAt);
  const newestByUser = new Map();
  for (const story of stories) {
    if (!newestByUser.has(story.uid)) newestByUser.set(story.uid, story);
  }
  for (const story of newestByUser.values()) {
    const profile = profileFor(story.uid);
    const button = document.createElement("button");
    button.className = "story-button";
    button.type = "button";
    button.dataset.story = story.uid;
    const ring = document.createElement("span");
    ring.className = "story-ring";
    const img = document.createElement("img");
    img.src = profile.photo || story.image;
    img.alt = "";
    ring.append(img);
    const label = document.createElement("small");
    label.textContent = story.uid === state.uid ? "Seu story" : profile.username;
    button.append(ring, label);
    row.append(button);
  }
}

function makeFollowButton(uid) {
  const following = Boolean(state.follows[state.uid]?.[uid]);
  const button = document.createElement("button");
  button.className = `follow-button${following ? " following" : ""}`;
  button.type = "button";
  button.dataset.follow = uid;
  button.textContent = following ? "Seguindo" : "Seguir";
  return button;
}

function renderSuggestion(uid) {
  const profile = profileFor(uid);
  const row = document.createElement("div");
  row.className = "suggestion";
  row.append(makeProfileButton(uid, profile, "post-author"));
  row.append(makeFollowButton(uid));
  return row;
}

function renderSuggestions() {
  const following = state.follows[state.uid] || {};
  const ids = Object.keys(state.users).filter((uid) => uid !== state.uid && !following[uid]).slice(0, 5);
  const container = document.querySelector("#suggestedUsers");
  container.replaceChildren();
  if (!ids.length) {
    const hint = document.createElement("p");
    hint.className = "field-hint";
    hint.textContent = "Explore pessoas para encontrar sua galera.";
    container.append(hint);
    return;
  }
  container.append(...ids.map(renderSuggestion));
}

function renderExplore() {
  const query = normalizeUsername(elements.userSearch.value || "");
  const ids = Object.keys(state.users)
    .filter((uid) => uid !== state.uid)
    .filter((uid) => {
      const profile = state.users[uid];
      return !query || profile.username.includes(query) ||
        profile.displayName.toLocaleLowerCase("pt-BR").includes(query);
    })
    .sort((a, b) => state.users[a].username.localeCompare(state.users[b].username));
  if (!ids.length) {
    renderEmpty(elements.exploreUsers, "Ninguém por aqui ainda", "Tente outra busca ou convide mais pessoas para a Resenha.");
    return;
  }
  const cards = ids.map((uid) => {
    const profile = profileFor(uid);
    const card = document.createElement("article");
    card.className = "user-card";
    const profileButton = makeProfileButton(uid, profile, "post-author");
    const bio = document.createElement("small");
    bio.textContent = profile.bio || `@${profile.username}`;
    profileButton.querySelector(".post-author-copy").append(bio);
    card.append(profileButton, makeFollowButton(uid));
    return card;
  });
  elements.exploreUsers.replaceChildren(...cards);
}

function renderProfile() {
  const uid = state.profileUid || state.uid;
  const profile = profileFor(uid);
  const ownProfile = uid === state.uid;
  const ownPosts = sortedPosts().filter((post) => post.uid === uid);
  const followers = Object.values(state.follows).filter((list) => list && list[uid]).length;
  const following = Object.keys(state.follows[uid] || {}).length;
  const wrapper = document.createElement("div");
  const header = document.createElement("header");
  header.className = "profile-header";
  header.append(userAvatar(profile, "avatar profile-photo"));
  const summary = document.createElement("div");
  summary.className = "profile-summary";
  const title = document.createElement("div");
  title.className = "profile-title";
  const username = document.createElement("h1");
  username.textContent = `@${profile.username}`;
  title.append(username);
  if (ownProfile) {
    const edit = document.createElement("button");
    edit.className = "button button-secondary";
    edit.type = "button";
    edit.dataset.action = "edit-profile";
    edit.textContent = "Editar perfil";
    title.append(edit);
  } else {
    const actions = document.createElement("div");
    actions.className = "profile-follow-actions";
    actions.append(makeFollowButton(uid));
    title.append(actions);
  }
  const stats = document.createElement("div");
  stats.className = "profile-stats";
  for (const [count, label] of [[ownPosts.length, "publicações"], [followers, "seguidores"], [following, "seguindo"]]) {
    const item = document.createElement("span");
    const strong = document.createElement("strong");
    strong.textContent = String(count);
    item.append(strong, ` ${label}`);
    stats.append(item);
  }
  const displayName = document.createElement("strong");
  displayName.textContent = profile.displayName;
  const bio = document.createElement("p");
  bio.className = "profile-bio";
  bio.textContent = profile.bio || "Ainda não adicionou uma bio.";
  summary.append(title, stats, displayName, bio);
  header.append(summary);
  const tabs = document.createElement("div");
  tabs.className = "profile-tabs";
  tabs.textContent = "▦ PUBLICAÇÕES";
  const grid = document.createElement("div");
  grid.className = "profile-grid";
  for (const post of ownPosts) {
    const button = document.createElement("button");
    button.type = "button";
    button.title = post.caption;
    const image = document.createElement("img");
    image.src = post.image;
    image.alt = post.caption || "Publicação";
    image.loading = "lazy";
    button.append(image);
    grid.append(button);
  }
  if (!ownPosts.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = ownProfile ? "Suas fotos aparecerão aqui." : "Esta pessoa ainda não publicou.";
    grid.append(empty);
  }
  wrapper.append(header, tabs, grid);
  elements.profileView.replaceChildren(wrapper);
}

function renderNotifications() {
  const notes = Object.entries(state.notifications || {})
    .map(([id, note]) => ({ ...note, id }))
    .filter((note) => note && note.fromUid)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const unread = notes.filter((note) => !note.read);
  updateNotificationDot(unread.length > 0);
  if (!notes.length) {
    renderEmpty(elements.notificationList, "Tudo em dia", "Quando alguém seguir você ou interagir com uma publicação, a notificação aparece aqui.");
    return;
  }
  const items = notes.map((note) => {
    const profile = profileFor(note.fromUid);
    const row = document.createElement("article");
    row.className = `notification-item${note.read ? "" : " unread"}`;
    row.append(userAvatar(profile, "avatar avatar-small"));
    const copy = document.createElement("p");
    copy.className = "notification-copy";
    const actor = document.createElement("strong");
    actor.textContent = profile.username;
    const message = note.type === "follow" ? " começou a seguir você"
      : note.type === "like" ? " curtiu sua publicação"
        : " comentou na sua publicação";
    const when = document.createElement("time");
    when.textContent = Number.isFinite(note.createdAt)
      ? new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(note.createdAt))
      : "agora";
    copy.append(actor, message, when);
    const open = document.createElement("button");
    open.className = "notification-open";
    open.type = "button";
    open.dataset.profile = note.fromUid;
    open.textContent = "Ver perfil";
    row.append(copy, open);
    if (!note.read) {
      state.notifications[note.id].read = true;
      firebaseSdk.update(userRef("notifications", state.uid, note.id), { read: true }).catch((error) =>
        showFailure("Não foi possível marcar a notificação como lida.", error)
      );
    }
    return row;
  });
  elements.notificationList.replaceChildren(...items);
}

function updateNotificationDot(hasUnread = Object.values(state.notifications || {}).some((note) => !note.read)) {
  elements.notificationDot.hidden = !hasUnread;
  elements.mobileNotificationDot.hidden = !hasUnread;
}

function updateView() {
  const profile = currentProfile();
  if (!state.uid || !profile) {
    elements.setupScreen.hidden = false;
    elements.appShell.hidden = true;
    elements.mobileNav.hidden = true;
    return;
  }
  state.profile = profile;
  elements.setupScreen.hidden = true;
  elements.appShell.hidden = false;
  elements.mobileNav.hidden = false;
  updateNotificationDot();
  refreshOwnProfile();
}

function attachRealtimeListeners() {
  const paths = [
    ["users", "users"],
    ["posts", "posts"],
    ["stories", "stories"],
    ["likes", "likes"],
    ["comments", "comments"],
    ["follows", "follows"],
    [`notifications/${state.uid}`, "notifications"]
  ];
  for (const [path, key] of paths) {
    const dataRef = key === "posts"
      ? firebaseSdk.query(userRef(path), firebaseSdk.orderByChild("createdAt"), firebaseSdk.limitToLast(20))
      : userRef(path);
    firebaseSdk.onValue(
      dataRef,
      (snapshot) => {
        state[key] = snapshot.val() || {};
        if (key === "stories") pruneExpiredOwnStories();
        if (key === "users" && state.uid && !state.users[state.uid]) {
          elements.setupScreen.hidden = false;
          elements.appShell.hidden = true;
          elements.mobileNav.hidden = true;
        } else {
          updateView();
        }
        if (key === "notifications" && state.view === "notifications") renderNotifications();
      },
      (error) => showFailure(`Não foi possível carregar ${key}.`, error)
    );
  }
}

function pruneExpiredOwnStories() {
  const ownStories = state.stories[state.uid] || {};
  for (const [id, story] of Object.entries(ownStories)) {
    if (Number(story.expiresAt) <= Date.now()) {
      firebaseSdk.remove(userRef("stories", state.uid, id)).catch((error) =>
        showFailure("Não foi possível remover um story expirado.", error)
      );
    }
  }
}

async function createProfile(event) {
  event.preventDefault();
  const displayName = elements.setupName.value.trim().slice(0, 32);
  const username = normalizeUsername(elements.setupUsername.value);
  if (!displayName) {
    showToast("Digite seu nome.", "error");
    return;
  }
  if (!validUsername(username)) {
    showToast("O @usuário precisa ter 3 a 24 letras, números, pontos ou sublinhados.", "error");
    return;
  }
  const button = elements.setupForm.querySelector("button[type=submit]");
  button.disabled = true;
  try {
    const usernameRef = userRef("usernames", username);
    const result = await firebaseSdk.runTransaction(usernameRef, (current) => current === null ? state.uid : current);
    if (!result.committed || result.snapshot.val() !== state.uid) {
      showToast("Esse @usuário já está em uso. Escolha outro.", "error");
      return;
    }
    const profile = {
      username,
      displayName,
      bio: "",
      photo: "",
      createdAt: Date.now()
    };
    await firebaseSdk.set(userRef("users", state.uid), profile);
    state.profile = profile;
    state.users[state.uid] = profile;
    updateView();
    showToast("Seu perfil está pronto. Bem-vindo à Resenha!");
  } catch (error) {
    showFailure("Não foi possível criar o perfil.", error);
  } finally {
    button.disabled = false;
  }
}

function compressImage(file, maxDimension = 900) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith("image/")) {
      reject(new Error("Escolha um arquivo de imagem."));
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      reject(new Error("A imagem original precisa ter menos de 15 MB."));
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext("2d");
      if (!context) {
        reject(new Error("Este navegador não conseguiu processar a imagem."));
        return;
      }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      let output = "";
      for (const quality of [0.72, 0.58, 0.44, 0.34]) {
        output = canvas.toDataURL("image/jpeg", quality);
        if (output.length <= 260000) break;
      }
      if (output.length > 260000) {
        reject(new Error("A imagem ainda ficou grande demais. Escolha uma imagem menor."));
        return;
      }
      resolve(output);
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Não foi possível abrir esta imagem."));
    };
    image.src = objectUrl;
  });
}

async function publishPost(event) {
  event.preventDefault();
  const imageFile = elements.postImage.files[0];
  const caption = elements.postCaption.value.trim();
  if (!imageFile || !caption) {
    showToast("Escolha uma foto e escreva uma legenda.", "error");
    return;
  }
  const button = elements.postForm.querySelector("button[type=submit]");
  button.disabled = true;
  try {
    const image = await compressImage(imageFile);
    const post = {
      uid: state.uid,
      caption: caption.slice(0, 1000),
      image,
      createdAt: Date.now()
    };
    const postRef = firebaseSdk.push(userRef("posts"));
    await firebaseSdk.set(postRef, post);
    elements.createDialog.close();
    elements.postForm.reset();
    elements.postPreview.hidden = true;
    elements.postPreviewIcon.hidden = false;
    elements.postPreviewText.textContent = "Escolha uma foto";
    setView("feed");
    showToast("Publicação compartilhada!");
  } catch (error) {
    showFailure("Não foi possível publicar.", error);
  } finally {
    button.disabled = false;
  }
}

async function addStory(file) {
  try {
    const image = await compressImage(file, 800);
    const storyRef = firebaseSdk.push(userRef("stories", state.uid));
    await firebaseSdk.set(storyRef, {
      image,
      createdAt: Date.now(),
      expiresAt: Date.now() + 24 * 60 * 60 * 1000
    });
    showToast("Story publicado. Ele expira em 24 horas.");
  } catch (error) {
    showFailure("Não foi possível publicar o story.", error);
  } finally {
    elements.storyImageInput.value = "";
  }
}

async function updateProfile(event) {
  event.preventDefault();
  const displayName = elements.editName.value.trim().slice(0, 32);
  const bio = elements.editBio.value.trim().slice(0, 160);
  if (!displayName) {
    showToast("O nome não pode ficar vazio.", "error");
    return;
  }
  const button = elements.editProfileForm.querySelector("button[type=submit]");
  button.disabled = true;
  try {
    const patch = { displayName, bio };
    const file = elements.editPhoto.files[0];
    if (file) patch.photo = await compressImage(file, 320);
    await firebaseSdk.update(userRef("users", state.uid), patch);
    elements.editProfileDialog.close();
    showToast("Perfil atualizado.");
  } catch (error) {
    showFailure("Não foi possível atualizar o perfil.", error);
  } finally {
    button.disabled = false;
  }
}

async function toggleLike(postId) {
  const post = state.posts[postId];
  if (!post) return;
  const likeRef = userRef("likes", postId, state.uid);
  try {
    if (state.likes[postId]?.[state.uid]) {
      await firebaseSdk.remove(likeRef);
    } else {
      await firebaseSdk.set(likeRef, true);
      if (post.uid !== state.uid) await notify(post.uid, "like", postId);
    }
  } catch (error) {
    showFailure("Não foi possível atualizar a curtida.", error);
  }
}

async function toggleFollow(uid) {
  if (uid === state.uid) return;
  const followRef = userRef("follows", state.uid, uid);
  try {
    if (state.follows[state.uid]?.[uid]) {
      await firebaseSdk.remove(followRef);
    } else {
      await firebaseSdk.set(followRef, true);
      await notify(uid, "follow");
    }
  } catch (error) {
    showFailure("Não foi possível atualizar quem você segue.", error);
  }
}

async function notify(uid, type, postId = "", commentId = "") {
  if (!uid || uid === state.uid) return;
  try {
    const ref = firebaseSdk.push(userRef("notifications", uid));
    await firebaseSdk.set(ref, {
      type,
      fromUid: state.uid,
      postId,
      commentId,
      createdAt: Date.now(),
      read: false
    });
  } catch (error) {
    showFailure("Ação concluída, mas não foi possível enviar a notificação.", error);
  }
}

async function addComment(postId, text) {
  const post = state.posts[postId];
  if (!post || !text.trim()) return;
  try {
    const ref = firebaseSdk.push(userRef("comments", postId));
    await firebaseSdk.set(ref, {
      uid: state.uid,
      text: text.trim().slice(0, 500),
      createdAt: Date.now()
    });
    if (post.uid !== state.uid) await notify(post.uid, "comment", postId, ref.key);
  } catch (error) {
    showFailure("Não foi possível publicar o comentário.", error);
  }
}

async function deletePost(postId) {
  const post = state.posts[postId];
  if (!post || post.uid !== state.uid) return;
  if (!window.confirm("Excluir esta publicação?")) return;
  try {
    await Promise.all([
      firebaseSdk.remove(userRef("likes", postId)),
      firebaseSdk.remove(userRef("comments", postId))
    ]);
    await firebaseSdk.remove(userRef("posts", postId));
    showToast("Publicação excluída.");
  } catch (error) {
    showFailure("Não foi possível excluir a publicação.", error);
  }
}

function openStory(uid) {
  const stories = Object.entries(state.stories[uid] || {})
    .map(([id, story]) => ({ ...story, id }))
    .filter((story) => story.image && story.expiresAt > Date.now())
    .sort((a, b) => b.createdAt - a.createdAt);
  const story = stories[0];
  if (!story) return;
  const viewer = document.createElement("div");
  viewer.className = "story-view";
  const image = document.createElement("img");
  image.src = story.image;
  image.alt = `Story de ${profileFor(uid).displayName}`;
  const caption = document.createElement("div");
  caption.className = "story-caption";
  caption.textContent = `${profileFor(uid).displayName} · ${new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(new Date(story.createdAt))}`;
  viewer.append(image, caption);
  elements.storyContent.replaceChildren(viewer);
  elements.storyDialog.showModal();
}

function handleAppClick(event) {
  const nav = event.target.closest("[data-nav]");
  if (nav) {
    const view = nav.dataset.nav;
    setView(view, view === "profile" ? state.uid : state.uid);
    return;
  }
  const action = event.target.closest("[data-action]")?.dataset.action;
  if (action === "create") {
    elements.createDialog.showModal();
    return;
  }
  if (action === "close-create") {
    elements.createDialog.close();
    return;
  }
  if (action === "close-edit") {
    elements.editProfileDialog.close();
    return;
  }
  if (action === "close-story") {
    elements.storyDialog.close();
    return;
  }
  if (action === "edit-profile") {
    const profile = currentProfile();
    elements.editName.value = profile.displayName;
    elements.editBio.value = profile.bio || "";
    elements.editPhoto.value = "";
    elements.editProfileDialog.showModal();
    return;
  }
  if (action === "add-story") {
    elements.storyImageInput.click();
    return;
  }
  const like = event.target.closest("[data-like-post]");
  if (like) {
    void toggleLike(like.dataset.likePost);
    return;
  }
  const follow = event.target.closest("[data-follow]");
  if (follow) {
    void toggleFollow(follow.dataset.follow);
    return;
  }
  const profile = event.target.closest("[data-profile]");
  if (profile) {
    setView("profile", profile.dataset.profile);
    return;
  }
  const story = event.target.closest("[data-story]");
  if (story) {
    openStory(story.dataset.story);
    return;
  }
  const deleteButton = event.target.closest("[data-delete-post]");
  if (deleteButton) {
    void deletePost(deleteButton.dataset.deletePost);
    return;
  }
  const focusComment = event.target.closest("[data-focus-comment]");
  if (focusComment) {
    const form = document.querySelector(`[data-comment-form="${CSS.escape(focusComment.dataset.focusComment)}"]`);
    form?.querySelector("input")?.focus();
    if (form) form.closest("details").open = true;
  }
}

function bindEvents() {
  elements.setupForm.addEventListener("submit", (event) => void createProfile(event));
  elements.postForm.addEventListener("submit", (event) => void publishPost(event));
  elements.editProfileForm.addEventListener("submit", (event) => void updateProfile(event));
  elements.storyImageInput.addEventListener("change", () => {
    if (elements.storyImageInput.files[0]) void addStory(elements.storyImageInput.files[0]);
  });
  elements.postImage.addEventListener("change", () => {
    const file = elements.postImage.files[0];
    if (!file) return;
    elements.postPreview.src = URL.createObjectURL(file);
    elements.postPreview.hidden = false;
    elements.postPreviewIcon.hidden = true;
    elements.postPreviewText.textContent = file.name;
  });
  elements.userSearch.addEventListener("input", renderExplore);
  document.querySelectorAll("[data-feed]").forEach((button) => {
    button.addEventListener("click", () => {
      state.feedMode = button.dataset.feed;
      document.querySelectorAll("[data-feed]").forEach((item) => item.classList.toggle("selected", item === button));
      renderFeed();
    });
  });
  elements.feedPosts.addEventListener("submit", (event) => {
    const form = event.target.closest("[data-comment-form]");
    if (!form) return;
    event.preventDefault();
    const input = form.querySelector("input");
    void addComment(form.dataset.commentForm, input.value);
    input.value = "";
  });
  document.addEventListener("click", handleAppClick);
}

async function startFirebase() {
  try {
    setConnection("connecting", "Conectando...");
    const [appSdk, authSdk, databaseSdk] = await Promise.all([
      import("https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js"),
      import("https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js")
    ]);
    Object.assign(firebaseSdk, authSdk, databaseSdk);
    state.app = appSdk.initializeApp(firebaseConfig);
    state.auth = authSdk.getAuth(state.app);
    state.database = databaseSdk.getDatabase(state.app);
    firebaseSdk.onValue(
      firebaseSdk.ref(state.database, ".info/connected"),
      (snapshot) => {
        const online = snapshot.val() === true;
        setConnection(online ? "online" : "offline", online ? "Conectado" : "Reconectando...");
      },
      () => setConnection("error", "Sem conexão")
    );
    authSdk.onAuthStateChanged(state.auth, (user) => {
      if (!user) {
        authSdk.signInAnonymously(state.auth).catch((error) => showFailure("Não foi possível iniciar o perfil anônimo.", error));
        return;
      }
      state.uid = user.uid;
      attachRealtimeListeners();
    });
  } catch (error) {
    setConnection("error", "Falha na configuração");
    showFailure("Não foi possível iniciar o Firebase.", error);
  }
}

bindEvents();
if (!isConfigured()) {
  elements.configNotice.hidden = false;
  elements.setupScreen.hidden = true;
  elements.appShell.hidden = true;
  elements.mobileNav.hidden = true;
  setConnection("error", "Configuração pendente");
} else {
  void startFirebase();
}

# Resenha

Uma rede social leve, em português, feita com HTML, CSS e JavaScript. O app oferece perfis públicos, feed, fotos, stories que expiram em 24 horas, curtidas, comentários, seguir pessoas, explorar perfis e notificações dentro do app.

Não há servidor próprio nem etapa de build. O Firebase Authentication cria uma identidade anônima por navegador; o Realtime Database sincroniza os dados entre pessoas. O conteúdo é público para usuários autenticados do app. A identidade anônima não pode ser recuperada ou usada para entrar em outro aparelho.

## Recursos e limites

- Fotos de publicações, stories e perfil são redimensionadas no navegador e salvas como dados no Realtime Database. O limite do app é 260.000 caracteres por imagem comprimida; o feed carrega as 20 publicações mais recentes.
- Stories deixam de aparecer depois de 24 horas. A limpeza definitiva dos dados expirados não é automática.
- Esta primeira versão não inclui vídeos/Reels, mensagens privadas, transmissões ao vivo, notificações push, moderação nem recuperação de conta.
- Firebase e GitHub Pages têm limites e condições de uso que podem mudar. A camada gratuita não é uma promessa de uso ilimitado; acompanhe o uso no console do Firebase.
- O feed, perfis, fotos e interações são visíveis para as pessoas usuárias do app. Não publique conteúdo sensível.

## 1. Criar o projeto Firebase

1. Acesse o [Firebase Console](https://console.firebase.google.com/) e crie um projeto.
2. Adicione um app **Web** e copie os valores da configuração Web.
3. Em **Authentication → Sign-in method**, habilite **Anonymous (Anônimo)**.
4. Em **Realtime Database**, crie um banco e escolha a região.
5. Em **Realtime Database → Rules**, substitua as regras de teste pelo conteúdo da seção abaixo e publique-as.
6. Preencha `firebase-config.js` com os valores exatos do seu app Web.

Não coloque senhas, chaves privadas, credenciais de administrador ou arquivos de service account no repositório. A configuração Web identifica o projeto; as regras do banco são a proteção de gravação.

## 2. Regras do Realtime Database

Estas regras permitem leitura do conteúdo social a usuários autenticados anonimamente, mas restringem gravações de perfil, curtidas, comentários, seguidores, stories e notificações ao usuário autorizado. Não publique regras abertas com `".read": true` ou `".write": true`.

```json
{
  "rules": {
    "users": {
      ".read": "auth != null",
      "$uid": {
        ".write": "auth != null && auth.uid === $uid",
        ".validate": "newData.hasChildren(['username', 'displayName', 'bio', 'photo', 'createdAt']) && newData.child('username').isString() && newData.child('username').val().matches(/^[a-z0-9._]{3,24}$/) && root.child('usernames').child(newData.child('username').val()).val() === auth.uid && newData.child('displayName').isString() && newData.child('displayName').val().length > 0 && newData.child('displayName').val().length <= 32 && newData.child('bio').isString() && newData.child('bio').val().length <= 160 && newData.child('photo').isString() && newData.child('photo').val().length <= 260000 && newData.child('createdAt').isNumber()"
      }
    },
    "usernames": {
      "$username": {
        ".read": "auth != null",
        ".write": "auth != null && ((!data.exists() && newData.val() === auth.uid) || data.val() === auth.uid)",
        ".validate": "!newData.exists() || newData.isString()"
      }
    },
    "posts": {
      ".read": "auth != null",
      ".indexOn": ["createdAt"],
      "$postId": {
        ".write": "auth != null && ((!data.exists() && newData.child('uid').val() === auth.uid) || (data.child('uid').val() === auth.uid && !newData.exists()))",
        ".validate": "!newData.exists() || (newData.hasChildren(['uid', 'caption', 'image', 'createdAt']) && newData.child('uid').isString() && newData.child('caption').isString() && newData.child('caption').val().length <= 1000 && newData.child('image').isString() && newData.child('image').val().length <= 260000 && newData.child('createdAt').isNumber())"
      }
    },
    "likes": {
      ".read": "auth != null",
      "$postId": {
        ".write": "auth != null && !newData.exists() && root.child('posts').child($postId).child('uid').val() === auth.uid",
        "$uid": {
          ".write": "auth != null && auth.uid === $uid",
          ".validate": "!newData.exists() || newData.val() === true"
        }
      }
    },
    "comments": {
      ".read": "auth != null",
      "$postId": {
        ".write": "auth != null && !newData.exists() && root.child('posts').child($postId).child('uid').val() === auth.uid",
        "$commentId": {
          ".write": "auth != null && ((!data.exists() && newData.child('uid').val() === auth.uid) || (data.child('uid').val() === auth.uid && !newData.exists()))",
          ".validate": "!newData.exists() || (newData.hasChildren(['uid', 'text', 'createdAt']) && newData.child('uid').val() === auth.uid && newData.child('text').isString() && newData.child('text').val().length > 0 && newData.child('text').val().length <= 500 && newData.child('createdAt').isNumber())"
        }
      }
    },
    "follows": {
      ".read": "auth != null",
      "$uid": {
        "$targetUid": {
          ".write": "auth != null && auth.uid === $uid",
          ".validate": "!newData.exists() || (newData.val() === true && $targetUid !== auth.uid && root.child('users').child($targetUid).exists())"
        }
      }
    },
    "stories": {
      ".read": "auth != null",
      "$uid": {
        "$storyId": {
          ".write": "auth != null && auth.uid === $uid",
          ".validate": "!newData.exists() || (newData.hasChildren(['image', 'createdAt', 'expiresAt']) && newData.child('image').isString() && newData.child('image').val().length <= 260000 && newData.child('createdAt').isNumber() && newData.child('expiresAt').isNumber())"
        }
      }
    },
    "notifications": {
      "$uid": {
        ".read": "auth != null && auth.uid === $uid",
        "$notificationId": {
          ".write": "auth != null && ((!data.exists() && newData.child('fromUid').val() === auth.uid && ((newData.child('type').val() === 'follow' && root.child('follows').child(auth.uid).child($uid).val() === true) || (newData.child('type').val() === 'like' && root.child('likes').child(newData.child('postId').val()).child(auth.uid).val() === true) || (newData.child('type').val() === 'comment' && root.child('comments').child(newData.child('postId').val()).child(newData.child('commentId').val()).child('uid').val() === auth.uid))) || (auth.uid === $uid && data.exists() && newData.child('fromUid').val() === data.child('fromUid').val() && newData.child('read').val() === true))",
          ".validate": "!newData.exists() || (newData.hasChildren(['type', 'fromUid', 'postId', 'commentId', 'createdAt', 'read']) && (newData.child('type').val() === 'follow' || newData.child('type').val() === 'like' || newData.child('type').val() === 'comment') && newData.child('fromUid').isString() && newData.child('postId').isString() && newData.child('commentId').isString() && newData.child('createdAt').isNumber() && newData.child('read').isBoolean())"
        }
      }
    }
  }
}
```

## 3. Configurar o app Web

Abra `firebase-config.js` e substitua os valores vazios pelos valores copiados do Firebase:

```js
export const firebaseConfig = {
  apiKey: "valor-web-do-firebase",
  authDomain: "seu-projeto.firebaseapp.com",
  databaseURL: "https://seu-projeto-default-rtdb.firebaseio.com",
  projectId: "seu-projeto",
  storageBucket: "seu-projeto.firebasestorage.app",
  messagingSenderId: "valor-do-projeto",
  appId: "valor-do-app"
};
```

O formato de `databaseURL` depende da região do banco. `storageBucket` é mantido na configuração padrão, mas as imagens desta versão ficam no Realtime Database.

## 4. Publicar sem administrar servidor

1. Envie `index.html`, `style.css`, `app.js`, `firebase-config.js` e este README para a branch `main`.
2. No GitHub, abra **Settings → Pages**.
3. Escolha **Deploy from a branch**, a branch **main** e a pasta **/(root)**; salve.
4. Aguarde o endereço HTTPS que o GitHub Pages mostrar.
5. No Firebase, abra **Authentication → Settings → Authorized domains** e adicione o domínio `seu-usuario.github.io` (sem protocolo ou caminho).

O GitHub hospeda os arquivos estáticos e o Firebase gerenciado fornece autenticação e sincronização. Não é preciso manter uma máquina ou servidor próprio.

## 5. Testar

1. Abra o endereço do GitHub Pages e crie seu nome de exibição e `@usuário`.
2. Em outro navegador ou aparelho, abra o mesmo endereço e crie outro perfil anônimo.
3. Pesquise o primeiro `@usuário`, siga o perfil e publique uma foto com legenda.
4. Confira o feed, curtidas, comentários, stories e notificações nos dois aparelhos.

Os dois aparelhos usam identidades independentes. Se os dados do navegador forem apagados, o perfil anônimo daquele aparelho não pode ser recuperado.

## Chat Pro independente

`chat-pro.html` é a versão de conversa direta via PeerJS publicada anteriormente. Ela tem comportamento e requisitos distintos do feed social desta página.

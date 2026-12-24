# Conversa Resenha

Chat em português por salas, feito somente com HTML, CSS e JavaScript no navegador. A página estática pode ser hospedada no GitHub Pages; o Firebase Authentication cria uma identidade anônima e o Realtime Database sincroniza as salas e mensagens. Não há servidor próprio, processo de build ou etapa de instalação.

## 1. Criar e configurar o Firebase

1. Acesse o [Firebase Console](https://console.firebase.google.com/) com sua conta Google e crie um projeto.
2. No projeto, adicione um app **Web** (ícone `</>`). O nome do app é apenas para identificação; não é necessário configurar Firebase Hosting.
3. Na configuração apresentada pelo Firebase, escolha o formato de configuração do SDK para Web. Você vai copiar esses valores para `firebase-config.js` no passo 3.

## 2. Habilitar autenticação anônima e Realtime Database

1. Em **Authentication → Sign-in method**, habilite **Anonymous (Anônimo)**.
2. Em **Realtime Database**, crie um banco de dados. Escolha a região adequada. Se o console oferecer regras iniciais, não publique regras abertas de teste.
3. No Realtime Database, abra a aba **Rules** e substitua as regras pelo conteúdo abaixo. Elas exigem login, permitem que cada usuário leia somente a própria entrada de membro antes de entrar, e restringem os dados da sala e as mensagens a participantes autenticados. Quem conhece o ID/convite pode entrar na sala; não há uma lista pública de salas.

```json
{
  "rules": {
    "rooms": {
      "$roomId": {
        "info": {
          ".read": "auth != null && root.child('rooms').child($roomId).child('members').child(auth.uid).exists()",
          ".write": "auth != null && !data.exists() && newData.child('ownerUid').val() === auth.uid",
          ".validate": "newData.hasChildren(['ownerUid', 'createdAt']) && newData.child('ownerUid').isString() && newData.child('createdAt').isNumber()"
        },
        "members": {
          "$uid": {
            ".read": "auth != null && (auth.uid === $uid || root.child('rooms').child($roomId).child('members').child(auth.uid).exists())",
            ".write": "auth != null && auth.uid === $uid && root.child('rooms').child($roomId).child('info').exists() && (!data.exists() || !newData.exists() || newData.child('joinedAt').val() === data.child('joinedAt').val())",
            ".validate": "!newData.exists() || (newData.hasChildren(['name', 'joinedAt']) && newData.child('name').isString() && newData.child('name').val().length > 0 && newData.child('name').val().length <= 32 && newData.child('joinedAt').isNumber())"
          }
        },
        "messages": {
          ".read": "auth != null && root.child('rooms').child($roomId).child('members').child(auth.uid).exists()",
          ".indexOn": ["createdAt"],
          "$messageId": {
            ".write": "auth != null && !data.exists() && root.child('rooms').child($roomId).child('members').child(auth.uid).exists() && newData.child('senderUid').val() === auth.uid",
            ".validate": "newData.hasChildren(['senderUid', 'name', 'text', 'createdAt']) && newData.child('senderUid').isString() && newData.child('name').isString() && newData.child('name').val() === root.child('rooms').child($roomId).child('members').child(auth.uid).child('name').val() && newData.child('text').isString() && newData.child('text').val().length > 0 && newData.child('text').val().length <= 1000 && newData.child('createdAt').isNumber()"
          }
        }
      }
    }
  }
}
```

Clique em **Publish**. Não use regras que concedam `.read` ou `.write` a todos, como `".read": true` ou `".write": true`. As regras acima deixam cada participante adicionar a própria entrada de membro quando o ID identifica uma sala existente; essa é a funcionalidade de convite, não uma sala secreta.

## 3. Inserir a configuração Web do Firebase

Abra `firebase-config.js` e substitua as strings vazias pelos valores da configuração Web copiada no passo 1:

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

Use os valores exatos do seu console; o formato de `databaseURL` depende da região do banco. `storageBucket` e os demais valores são incluídos para corresponder ao objeto de configuração do app. A configuração Web identifica o projeto e é usada no navegador; ela **não** substitui as regras de segurança do banco. Não coloque neste repositório senhas, chaves privadas, credenciais de administrador ou arquivos de service account. Este projeto não precisa deles.

## 4. Publicar no GitHub Pages

1. Envie `index.html`, `style.css`, `app.js`, `firebase-config.js` e este README para a branch `main`.
2. No GitHub, abra **Settings → Pages** do repositório.
3. Em **Build and deployment**, selecione **Deploy from a branch**.
4. Selecione a branch **main** e a pasta **/(root)** e clique em **Save**.
5. Aguarde o endereço informado pelo GitHub Pages ficar disponível. A publicação pode levar alguns minutos.

Não é necessário build, instalar pacotes ou configurar um servidor. O SDK Web do Firebase é carregado pelo CDN oficial do Firebase.

### Versão em um único arquivo

O arquivo `chat-pro.html` reúne a interface, o estilo e a lógica do Chat Pro em uma página. Ele não exige configuração de Firebase nem servidor próprio: carrega PeerJS por CDN e usa o serviço público de sinalização do PeerJS para iniciar conexões diretas entre navegadores. As mensagens seguem pela conexão entre os aparelhos e o histórico de cada pessoa fica salvo no armazenamento local do navegador.

Para conversar, publique o HTML em uma página HTTPS, abra-o nos dois aparelhos enquanto ambos estiverem online e compartilhe o convite pelo botão **Meu convite**. Não há entrega enquanto um aparelho estiver offline; a conexão também pode não funcionar em algumas redes. O PeerJS público e o CDN são serviços externos necessários para esse modo entre aparelhos. O `index.html` original permanece inalterado.

## 5. Autorizar o domínio publicado no Firebase

No Firebase Console, abra **Authentication → Settings → Authorized domains** e adicione o domínio de hospedagem que o GitHub Pages informou (por exemplo, `seu-usuario.github.io`, sem `https://` nem caminho). Se usar um domínio personalizado, adicione-o também. Salve a alteração.

## 6. Testar salas e convites

1. Abra o endereço publicado, informe um nome e crie uma sala. Confirme que o estado de conexão indica que conectou ao Firebase.
2. Copie o ID e teste entrar com ele em uma nova janela ou sessão.
3. Na sala, copie/compartilhe o link de convite e abra-o em outro dispositivo ou navegador. Se ainda não houver nome salvo nesse navegador, informe um nome para concluir a entrada.
4. Envie mensagens nos dois dispositivos e confira que nome, horário e texto aparecem em tempo real. Saia da sala e confirme que o dispositivo deixou de ser participante.
5. Se o acesso falhar, confira a configuração Web, o domínio autorizado, o provedor anônimo e as regras publicadas.

## Privacidade e limites

O link é um convite: qualquer pessoa que tenha o link ou o ID pode tentar entrar. Ele **não é criptografia ponta a ponta**; os dados são enviados ao Firebase e a segurança de acesso depende das regras do banco. Não compartilhe informações sensíveis. As mensagens continuam armazenadas no Realtime Database mesmo quando alguém sai; a interface exibe as 100 mensagens mais recentes.

O login anônimo identifica o navegador/dispositivo sem criar uma conta convencional. Cotas, limites e disponibilidade dos planos gratuitos do Firebase e GitHub Pages podem mudar e dependem das condições atuais dos serviços; verifique os limites e a cobrança nos consoles oficiais antes de usar em escala.

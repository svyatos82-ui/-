const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const app = express();

const PORT = 3000;
const ADMIN_EMAIL = "proverkaforchats501@outlook.com";
const ADMIN_PASS = "ekbrxxnigakn66zu";

// "Облачное" хранилище в памяти сервера
let cloudData = {
    groups: [], // { id, name, avatar, messages: [] }
};

app.use(express.json());
app.use('/uploads', express.static('uploads'));
const upload = multer({ dest: 'uploads/' });

const html = `
<!DOCTYPE html>
<html lang="ru">
<head>
    <meta charset="UTF-8">
    <title>Cloud Messenger | Admin Edition</title>
    <style>
        :root { --bg: #0e1621; --sidebar: #17212b; --text: #fff; --my-bubble: #2b5278; --accent: #40a7e3; }
        * { box-sizing: border-box; font-family: sans-serif; }
        body, html { margin: 0; padding: 0; height: 100%; background: var(--bg); color: var(--text); overflow: hidden; }

        /* АВТОРИЗАЦИЯ */
        .auth { display: flex; align-items: center; justify-content: center; position: fixed; inset: 0; z-index: 2000; background: var(--bg); }
        .auth-card { background: var(--sidebar); padding: 40px; border-radius: 15px; width: 320px; text-align: center; }
        input { width: 100%; padding: 12px; margin: 10px 0; border-radius: 8px; border: 1px solid #333; background: #242f3d; color: #fff; outline: none; }
        button { width: 100%; padding: 12px; border: none; border-radius: 8px; background: var(--accent); color: #fff; font-weight: bold; cursor: pointer; }

        /* ИНТЕРФЕЙС */
        #app { display: none; height: 100vh; width: 100vw; }
        .sidebar { width: 280px; background: var(--sidebar); border-right: 1px solid #000; display: flex; flex-direction: column; }
        .main { flex-grow: 1; display: flex; flex-direction: column; background: #0e1621; position: relative; }

        /* ШАПКА ЧАТА */
        .chat-header { height: 60px; background: var(--sidebar); display: flex; align-items: center; padding: 0 20px; gap: 15px; border-bottom: 1px solid #000; cursor: pointer; }
        .group-avatar { width: 40px; height: 40px; border-radius: 50%; object-fit: cover; background: #2b5278; }

        .messages { flex-grow: 1; padding: 20px; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; background-image: url('https://githubusercontent.com'); }
        .msg-row { display: flex; width: 100%; justify-content: flex-end; }
        .bubble { max-width: 70%; padding: 10px 15px; border-radius: 15px; background: var(--my-bubble); border-bottom-right-radius: 2px; }

        .input-bar { height: 60px; background: var(--sidebar); display: none; align-items: center; padding: 0 15px; gap: 10px; }
        .group-item { padding: 15px; border-bottom: 1px solid #0e1621; cursor: pointer; display: flex; align-items: center; gap: 10px; }
        .group-item:hover { background: #242f3d; }
    </style>
</head>
<body>

    <div id="auth" class="auth">
        <div class="auth-card">
            <h2>Cloud Login</h2>
            <input type="text" id="email" placeholder="Admin Email" value="${ADMIN_EMAIL}">
            <input type="password" id="pass" placeholder="Password">
            <button onclick="login()">Войти в облако</button>
        </div>
    </div>

    <div id="app">
        <div class="sidebar">
            <div style="padding: 20px; font-weight: bold;">Мои Группы</div>
            <div id="groupList" style="flex-grow: 1; overflow-y: auto;"></div>
            <button style="border-radius:0" onclick="createGroup()">+ Новое хранилище</button>
        </div>
        <div class="main">
            <div id="chatHeader" class="chat-header" onclick="adminEditGroup()" style="display:none">
                <img id="headerAvatar" class="group-avatar" src="">
                <div id="headerName" style="font-weight:bold"></div>
            </div>
            <div class="messages" id="box"></div>
            <div id="inputBar" class="input-bar">
                <input type="file" id="fileInput" hidden multiple onchange="handleFiles(this.files)">
                <button onclick="document.getElementById('fileInput').click()" style="background:none; border:none; font-size:25px; color:#6c7883; cursor:pointer">+</button>
                <input type="text" id="minput" placeholder="Написать..." onkeypress="if(event.key==='Enter') send()">
                <button onclick="send()" style="width:40px; height:40px; border-radius:50%">➤</button>
            </div>
        </div>
    </div>

    <script>
        let currentGroupId = null;
        let isAdmin = false;

        async function login() {
            const email = document.getElementById('email').value;
            const pass = document.getElementById('pass').value;
            if(email === "${ADMIN_EMAIL}" && pass === "${ADMIN_PASS}") {
                isAdmin = true;
                document.getElementById('auth').style.display = 'none';
                document.getElementById('app').style.display = 'flex';
                loadGroups();
            } else alert('Доступ только для администратора!');
        }

        async function loadGroups() {
            const res = await fetch('/api/groups');
            const groups = await res.json();
            const list = document.getElementById('groupList');
            list.innerHTML = '';
            groups.forEach(g => {
                const div = document.createElement('div');
                div.className = 'group-item';
                div.innerHTML = \`<img class="group-avatar" src="\${g.avatar || ''}"> <span>\${g.name}</span>\`;
                div.onclick = () => openGroup(g.id);
                list.appendChild(div);
            });
        }

        async function createGroup() {
            const name = prompt("Название новой группы:");
            if(!name) return;
            await fetch('/api/groups', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ name })
            });
            loadGroups();
        }

        async function openGroup(id) {
            currentGroupId = id;
            const res = await fetch('/api/groups/' + id);
            const group = await res.json();
            
            document.getElementById('chatHeader').style.display = 'flex';
            document.getElementById('inputBar').style.display = 'flex';
            document.getElementById('headerName').innerText = group.name;
            document.getElementById('headerAvatar').src = group.avatar || 'https://placeholder.com';
            
            const box = document.getElementById('box');
            box.innerHTML = '';
            group.messages.forEach(m => addMsgUI(m.content));
        }

        async function adminEditGroup() {
            if(!isAdmin) return;
            const newName = prompt("Изменить название группы:", document.getElementById('headerName').innerText);
            const newAvatar = prompt("Вставьте ссылку на новый аватар (URL):");
            
            await fetch('/api/groups/' + currentGroupId + '/edit', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ name: newName, avatar: newAvatar })
            });
            openGroup(currentGroupId);
            loadGroups();
        }

        async function send() {
            const input = document.getElementById('minput');
            if(!input.value.trim()) return;
            const text = input.value;
            await fetch('/api/groups/' + currentGroupId + '/msg', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ content: text })
            });
            addMsgUI(text);
            input.value = '';
        }

        function addMsgUI(content) {
            const box = document.getElementById('box');
            const row = document.createElement('div');
            row.className = 'msg-row';
            row.innerHTML = \`<div class="bubble">\${content}</div>\`;
            box.appendChild(row);
            box.scrollTop = box.scrollHeight;
        }

        function handleFiles(files) {
            // В данной версии файлы просто отображаются локально.
            // Для облачного хранения файлов нужно настроить multer-загрузку на эндпоинт.
            for(let f of files) {
                const url = URL.createObjectURL(f);
                addMsgUI(\`<a href="\${url}" download="\${f.name}" style="color:#fff">📄 \${f.name}</a>\`);
            }
        }
    </script>
</body>
</html>
`;

// --- API ЭНДПОИНТЫ ---

// Получить все группы
app.get('/api/groups', (req, res) => res.json(cloudData.groups));

// Создать группу
app.post('/api/groups', (req, res) => {
    const newGroup = {
        id: Date.now(),
        name: req.body.name,
        avatar: 'https://placeholder.com',
        messages: []
    };
    cloudData.groups.push(newGroup);
    res.sendStatus(200);
});

// Получить данные одной группы
app.get('/api/groups/:id', (req, res) => {
    const group = cloudData.groups.find(g => g.id == req.params.id);
    res.json(group);
});

// Отправить сообщение в облако
app.post('/api/groups/:id/msg', (req, res) => {
    const group = cloudData.groups.find(g => g.id == req.params.id);
    if(group) {
        group.messages.push({ content: req.body.content });
        res.sendStatus(200);
    }
});

// Редактировать группу (Admin Only на клиенте)
app.post('/api/groups/:id/edit', (req, res) => {
    const group = cloudData.groups.find(g => g.id == req.params.id);
    if(group) {
        if(req.body.name) group.name = req.body.name;
        if(req.body.avatar) group.avatar = req.body.avatar;
        res.sendStatus(200);
    }
});

app.get('/', (req, res) => res.send(html));
app.listen(PORT, () => console.log('Cloud Server: http://localhost:3000'));

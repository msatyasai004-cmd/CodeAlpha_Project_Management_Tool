const express = require('express');
const session = require('express-session');
const app = express();
const PORT = 5000;

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(session({
    secret: 'pmo-secret-key',
    resave: false,
    saveUninitialized: true
}));

// In-Memory Database
const users = []; 
const projects = []; // Format: { id, name, tasks: [{ id, title, assignee, comments: [] }] }

// Backend API Routes
app.post('/api/auth', (req, res) => {
    const { username } = req.body;
    if (!username.trim()) return res.status(400).json({ msg: "Invalid username" });
    if (!users.includes(username)) users.push(username);
    req.session.user = username;
    res.json({ success: true, username });
});

app.get('/api/user', (req, res) => res.json({ user: req.session.user || null, allUsers: users }));

app.post('/api/projects', (req, res) => {
    if (!req.session.user) return res.status(401).json({ msg: "Unauthorized" });
    const { name } = req.body;
    const project = { id: projects.length + 1, name, tasks: [] };
    projects.push(project);
    res.json({ success: true, project });
});

app.get('/api/projects', (req, res) => res.json(projects));

app.post('/api/projects/:projId/tasks', (req, res) => {
    if (!req.session.user) return res.status(401).json({ msg: "Unauthorized" });
    const project = projects.find(p => p.id == req.params.projId);
    if (!project) return res.status(44).json({ msg: "Project not found" });
    
    const { title, assignee } = req.body;
    const task = { id: project.tasks.length + 1, title, assignee, comments: [] };
    project.tasks.push(task);
    res.json({ success: true, task });
});

app.post('/api/projects/:projId/tasks/:taskId/comments', (req, res) => {
    if (!req.session.user) return res.status(401).json({ msg: "Unauthorized" });
    const project = projects.find(p => p.id == req.params.projId);
    if (project) {
        const task = project.tasks.find(t => t.id == req.params.taskId);
        if (task) {
            task.comments.push({ author: req.session.user, text: req.body.text });
        }
    }
    res.json({ success: true });
});

app.get('/api/logout', (req, res) => {
    req.session.destroy();
    res.json({ success: true });
});

// Single Page Frontend Implementation
app.get('/', (req, res) => {
    res.send(`
    <!DOCTYPE html>
    <html lang="en">
    <head>
        <meta charset="UTF-8">
        <title>AlphaPM - Project Management Tool</title>
        <style>
            body { font-family: Arial, sans-serif; background: #f4f5f7; margin: 0; }
            header { background: #0052cc; color: white; padding: 15px; display: flex; justify-content: space-between; align-items: center; }
            .container { padding: 20px; max-width: 1200px; margin: 0 auto; }
            .board-grid { display: flex; gap: 20px; overflow-x: auto; padding-bottom: 20px; margin-top: 20px; }
            .project-column { background: #ebecf0; min-width: 280px; max-width: 280px; padding: 10px; border-radius: 5px; height: fit-content; }
            .task-card { background: white; padding: 10px; margin: 10px 0; border-radius: 3px; box-shadow: 0 1px 3px rgba(0,0,0,0.2); }
            .auth-box { max-width: 400px; margin: 100px auto; padding: 20px; background: white; border-radius: 5px; box-shadow: 0 2px 5px rgba(0,0,0,0.1); text-align: center; }
            input, select { width: 90%; padding: 8px; margin: 5px 0; border: 1px solid #ddd; border-radius: 4px; }
            button { background: #0052cc; color: white; border: none; padding: 8px 12px; cursor: pointer; border-radius: 4px; }
            button:hover { background: #0043a4; }
            .comment { font-size: 11px; background: #f4f5f7; padding: 4px; margin: 3px 0; border-radius: 2px; }
        </style>
    </head>
    <body>
        <header>
            <h2>AlphaPM (Trello Workspace)</h2>
            <div id="auth-nav"></div>
        </header>

        <div class="container" id="main-app" style="display:none;">
            <div style="background: white; padding: 15px; border-radius: 5px;">
                <h3>Create New Project Board</h3>
                <input type="text" id="new-proj-name" placeholder="Board Title (e.g., Frontend Dev)" style="width: 250px;">
                <button onclick="createProject()">+ Add Board</button>
            </div>
            <div class="board-grid" id="boards-container"></div>
        </div>

        <div id="auth-screen" class="auth-box">
            <h3>Login to AlphaPM</h3>
            <input type="text" id="username" placeholder="Your Name/Username"><br><br>
            <button onclick="login()">Join Workspace</button>
        </div>

        <script>
            let currentUser = null;
            let teamUsers = [];

            async function login() {
                const username = document.getElementById('username').value;
                if(!username.trim()) return;
                await fetch('/api/auth', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username })
                });
                checkAuth();
            }

            async function checkAuth() {
                const res = await fetch('/api/user');
                const data = await res.json();
                if(data.user) {
                    currentUser = data.user;
                    teamUsers = data.allUsers;
                    document.getElementById('auth-screen').style.display = 'none';
                    document.getElementById('main-app').style.display = 'block';
                    document.getElementById('auth-nav').innerHTML = \`<span>\${currentUser}</span> | <button onclick="logout()" style="background:#hotpink;">Logout</button>\`;
                    loadBoards();
                } else {
                    document.getElementById('auth-screen').style.display = 'block';
                    document.getElementById('main-app').style.display = 'none';
                }
            }

            async function logout() {
                await fetch('/api/logout');
                location.reload();
            }

            async function createProject() {
                const name = document.getElementById('new-proj-name').value;
                if(!name.trim()) return;
                await fetch('/api/projects', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ name })
                });
                document.getElementById('new-proj-name').value = '';
                loadBoards();
            }

            async function loadBoards() {
                const res = await fetch('/api/projects');
                const projects = await res.json();
                const container = document.getElementById('boards-container');
                container.innerHTML = '';

                projects.forEach(proj => {
                    let taskHtml = '';
                    proj.tasks.forEach(task => {
                        let commHtml = '';
                        task.comments.forEach(c => {
                            commHtml += \`<div class="comment"><b>@\${c.author}:</b> \${c.text}</div>\`;
                        });

                        taskHtml += \`
                            <div class="task-card">
                                <b>\${task.title}</b><br>
                                <span style="font-size:11px; color:#555;">Assigned to: @\${task.assignee}</span>
                                <div style="margin-top:5px;">\${commHtml}</div>
                                <input type="text" id="comm-in-\${proj.id}-\${task.id}" placeholder="type comment..." style="width:70%; font-size:11px; padding:3px;">
                                <button onclick="addComment(\${proj.id}, \${task.id})" style="padding:2px 5px; font-size:10px;">Reply</button>
                            </div>\`;
                    });

                    let userOptions = '';
                    teamUsers.forEach(u => userOptions += \`<option value="\${u}">\${u}</option>\`);

                    container.innerHTML += \`
                        <div class="project-column">
                            <h4>\${proj.name}</h4>
                            <hr>
                            <div id="tasks-list-\${proj.id}">\${taskHtml}</div>
                            <div style="background:#fff; padding:5px; border-radius:3px; margin-top:10px;">
                                <input type="text" id="task-title-\${proj.id}" placeholder="New task name" style="padding:4px; font-size:12px;">
                                <select id="task-user-\${proj.id}" style="padding:4px; font-size:12px;">\${userOptions}</select>
                                <button onclick="addTask(\${proj.id})" style="width:100%; font-size:12px; padding:5px; margin-top:3px;">+ Add Card</button>
                            </div>
                        </div>\`;
                });
            }

            async function addTask(projId) {
                const title = document.getElementById(\`task-title-\${projId}\`).value;
                const assignee = document.getElementById(\`task-user-\${projId}\`).value;
                if(!title.trim()) return;

                await fetch(\`/api/projects/\${projId}/tasks\`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ title, assignee })
                });
                loadBoards();
            }

            async function addComment(projId, taskId) {
                const input = document.getElementById(\`comm-in-\${projId}-\${taskId}\`);
                if(!input.value.trim()) return;

                await fetch(\`/api/projects/\${projId}/tasks/\${taskId}/comments\`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ text: input.value })
                });
                input.value = '';
                loadBoards();
            }

            checkAuth();
        </script>
    </body>
    </html>
    `);
});

app.listen(PORT, () => console.log(`Project Management workspace live at http://localhost:${PORT}`));
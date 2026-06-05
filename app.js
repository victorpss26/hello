/* ==========================================================================
   AuraTask Core Logic & Supabase Cloud Integration
   ========================================================================== */

// 1. Configuración de Supabase (Claves del Servidor)
const SUPABASE_URL = "https://coszwwguiadswpkdbknd.supabase.co"; 
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNvc3p3d2d1aWFkc3dwa2Ria25kIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA0MTMyNTAsImV4cCI6MjA5NTk4OTI1MH0.b5LYjKAkTKHwrxXmFf0LzIRzQs8AW1gKXx_cGwIZEV8";

// 2. Estado de la Aplicación
let tasks = [];
let activeFilter = 'all';
let isCloudMode = false;
let supabaseClient = null; // CAMBIO: Nombre cambiado para evitar conflictos con la librería global
let currentUser = null;
let currentAuthTab = 'login'; // 'login' o 'signup'

// 3. Elementos del DOM
const taskForm = document.getElementById('task-form');
const taskInput = document.getElementById('task-input');
const taskCategory = document.getElementById('task-category');
const taskPriority = document.getElementById('task-priority');
const taskDatetime = document.getElementById('task-datetime');
const tasksList = document.getElementById('tasks-list');
const emptyState = document.getElementById('empty-state');
const themeToggleBtn = document.getElementById('theme-toggle');
const clearCompletedBtn = document.getElementById('clear-completed');

// Barra de Conexión
const connectionBar = document.getElementById('connection-bar');
const connectionStatusText = document.getElementById('connection-status-text');
const btnLogout = document.getElementById('btn-logout');

// Realtime Channel
let realtimeChannel = null;

// Modal de Compartir
const shareModal = document.getElementById('share-modal');
const shareForm = document.getElementById('share-form');
const shareEmail = document.getElementById('share-email');
const shareTaskId = document.getElementById('share-task-id');
const btnShareCancel = document.getElementById('btn-share-cancel');
const shareErrorMsg = document.getElementById('share-error-msg');
const shareSubmitText = document.getElementById('share-submit-text');

// Modal de Autenticación
const authModal = document.getElementById('auth-modal');
const authForm = document.getElementById('auth-form');
const authEmail = document.getElementById('auth-email');
const authPassword = document.getElementById('auth-password');
const authTitle = document.getElementById('auth-title');
const authSubtitle = document.getElementById('auth-subtitle');
const tabLogin = document.getElementById('tab-login');
const tabSignup = document.getElementById('tab-signup');
const authSubmitText = document.getElementById('auth-submit-text');
const authSubmitIcon = document.getElementById('auth-submit-icon');
const authErrorMsg = document.getElementById('auth-error-msg');

// Filtros
const searchInput = document.getElementById('search-input');
const filterPriority = document.getElementById('filter-priority');
const filterCategory = document.getElementById('filter-category');
const tabButtons = document.querySelectorAll('.btn-tab');

// Estadísticas
const progressPercent = document.getElementById('progress-percent');
const progressBar = document.getElementById('progress-bar');
const countTotal = document.getElementById('count-total');
const countCompleted = document.getElementById('count-completed');

// 4. Inicialización de la Aplicación
document.addEventListener('DOMContentLoaded', async () => {
    initTheme();
    setupEventListeners();
    await initConnection();
});

// 5. Configuración de Conexión (Nube vs Local)
async function initConnection() {
    if (SUPABASE_URL && SUPABASE_ANON_KEY && window.supabase) {
        try {
            // Inicializar el cliente Supabase usando la librería global del CDN
            supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
            isCloudMode = true;

            connectionBar.className = "connection-bar cloud-mode";
            connectionBar.innerHTML = `
                <i data-lucide="cloud"></i>
                <span id="connection-status-text">Conectado a la Nube (Inicia sesión para sincronizar)</span>
            `;

            // Escuchar cambios de sesión del usuario
            supabaseClient.auth.onAuthStateChange((event, session) => {
                handleAuthStateChange(session);
            });

            // Comprobar si hay sesión activa al cargar
            const { data: { session } } = await supabaseClient.auth.getSession();
            handleAuthStateChange(session);

        } catch (error) {
            console.error("Error inicializando Supabase, activando fallback local:", error);
            activateLocalMode();
        }
    } else {
        activateLocalMode();
    }
    
    if (window.lucide) {
        window.lucide.createIcons();
    }
}

function activateLocalMode() {
    isCloudMode = false;
    currentUser = null;
    btnLogout.style.display = "none";
    authModal.style.display = "none";

    connectionBar.className = "connection-bar local-mode";
    connectionBar.innerHTML = `
        <i data-lucide="cloud-off"></i>
        <span id="connection-status-text">Modo Local (Modifica app.js para conectar con Supabase en la nube)</span>
    `;
    
    loadTasks();
    render();
}

// 6. Manejo de Sesión de Usuario (Autenticación)
function handleAuthStateChange(session) {
    if (session && session.user) {
        currentUser = session.user;
        authModal.style.display = "none";
        btnLogout.style.display = "flex";
        
        connectionBar.className = "connection-bar cloud-mode";
        connectionBar.innerHTML = `
            <i data-lucide="cloud-lightning"></i>
            <span>Sincronizado en la Nube (Cuenta: ${currentUser.email})</span>
        `;
        
        loadTasks();
        setupRealtime();
    } else {
        currentUser = null;
        btnLogout.style.display = "none";
        tasks = [];
        render();
        
        authModal.style.display = "flex";
        connectionBar.className = "connection-bar cloud-mode";
        connectionBar.innerHTML = `
            <i data-lucide="cloud"></i>
            <span>Conectado a la Nube (Inicia sesión para sincronizar)</span>
        `;
    }
    
    if (window.lucide) {
        window.lucide.createIcons();
    }
}

// Evento Auth (Login / Registro)
async function handleAuthSubmit(e) {
    e.preventDefault();
    authErrorMsg.style.display = "none";
    authErrorMsg.textContent = "";

    const email = authEmail.value.trim();
    const password = authPassword.value;

    if (!email || !password) return;

    const originalBtnText = authSubmitText.textContent;
    authSubmitText.textContent = "Procesando...";

    try {
        if (currentAuthTab === 'login') {
            const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
            if (error) throw error;
        } else {
            const { error } = await supabaseClient.auth.signUp({ email, password });
            if (error) throw error;
            
            alert("¡Usuario registrado con éxito! Si tienes activado el correo de confirmación, revisa tu bandeja de entrada.");
            switchAuthTab('login');
        }
    } catch (error) {
        authErrorMsg.style.display = "block";
        authErrorMsg.textContent = translateAuthError(error.message);
    } finally {
        authSubmitText.textContent = originalBtnText;
    }
}

function switchAuthTab(tab) {
    currentAuthTab = tab;
    authErrorMsg.style.display = "none";
    
    if (tab === 'login') {
        tabLogin.classList.add('active');
        tabSignup.classList.remove('active');
        authTitle.textContent = "Iniciar Sesión";
        authSubtitle.textContent = "Ingresa a tu cuenta de AuraTask en la nube";
        authSubmitText.textContent = "Ingresar";
        authSubmitIcon.setAttribute('data-lucide', 'log-in');
    } else {
        tabSignup.classList.add('active');
        tabLogin.classList.remove('active');
        authTitle.textContent = "Crear Cuenta";
        authSubtitle.textContent = "Regístrate gratis para sincronizar en tiempo real";
        authSubmitText.textContent = "Registrarse";
        authSubmitIcon.setAttribute('data-lucide', 'user-plus');
    }

    if (window.lucide) {
        window.lucide.createIcons();
    }
}

async function handleLogout() {
    if (isCloudMode && supabaseClient) {
        await supabaseClient.auth.signOut();
    }
}

function showToast(message) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
        if (container.contains(toast)) {
            toast.remove();
        }
    }, 3000);
}

function setupRealtime() {
    if (!isCloudMode || !supabaseClient || !currentUser) return;
    
    if (realtimeChannel) {
        supabaseClient.removeChannel(realtimeChannel);
    }
    
    realtimeChannel = supabaseClient.channel('custom-all-channel')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tasks' },
        (payload) => {
            if (payload.eventType === 'INSERT') showToast('📥 Nueva tarea recibida');
            if (payload.eventType === 'UPDATE') showToast('🔄 Tarea actualizada');
            if (payload.eventType === 'DELETE') showToast('🗑️ Tarea eliminada');
            loadTasks();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'shared_tasks' },
        (payload) => {
            showToast('👥 Cambio en tareas compartidas');
            loadTasks();
        }
      )
      .subscribe();
}

function translateAuthError(message) {
    if (message.includes("Invalid login credentials")) {
        return "Credenciales incorrectas. Verifica tu correo y contraseña.";
    }
    if (message.includes("User already registered")) {
        return "El correo electrónico ya está registrado.";
    }
    if (message.includes("Signup requires a valid email")) {
        return "Por favor, introduce un correo electrónico válido.";
    }
    return `Error: ${message}`;
}

// 7. Carga y Guardado de Datos (CRUD Nube vs Local)
async function loadTasks() {
    if (isCloudMode && currentUser) {
        try {
            // 1. Obtener tareas propias
            const { data: myTasks, error: err1 } = await supabaseClient
                .from('tasks')
                .select('*')
                .eq('user_id', currentUser.id);
            if (err1) throw err1;
            
            // 2. Obtener tareas compartidas conmigo (con bloque try/catch por si la tabla no existe aún)
            let sharedTasks = [];
            try {
                const { data: sharedRelations, error: err2 } = await supabaseClient
                    .from('shared_tasks')
                    .select('task_id')
                    .eq('shared_with_email', currentUser.email);
                
                if (!err2 && sharedRelations && sharedRelations.length > 0) {
                    const taskIds = sharedRelations.map(r => r.task_id);
                    const { data: sTasks, error: err3 } = await supabaseClient
                        .from('tasks')
                        .select('*')
                        .in('id', taskIds);
                    if (!err3 && sTasks) {
                        sharedTasks = sTasks.map(t => ({...t, is_shared: true}));
                    }
                }
            } catch (ignoredError) {
                console.warn("Tabla shared_tasks no disponible o sin permisos.");
            }
            
            let allTasks = [...(myTasks || []), ...sharedTasks];
            // Deduplicar (por si acaso un mismo usuario tiene acceso varias veces a la misma tarea)
            tasks = Array.from(new Map(allTasks.map(t => [t.id, t])).values());
            render();
        } catch (e) {
            console.error("Error cargando tareas de la nube, usando fallback temporal de memoria:", e);
        }
    } else {
        let savedTasks = null;
        try {
            savedTasks = localStorage.getItem('auratasks_data');
        } catch (e) {
            console.warn("localStorage no está accesible.", e);
        }

        if (savedTasks) {
            try {
                tasks = JSON.parse(savedTasks);
            } catch (e) {
                tasks = [];
            }
        } else {
            const now = new Date();
            const pad = n => String(n).padStart(2, '0');
            const todayStr = `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}T18:00`;
            const tomorrowStr = `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate()+1)}T10:00`;
            const pastDate = new Date(now.getTime() - 2 * 60 * 60 * 1000);
            const pastStr = `${pastDate.getFullYear()}-${pad(pastDate.getMonth()+1)}-${pad(pastDate.getDate())}T${pad(pastDate.getHours())}:${pad(pastDate.getMinutes())}`;

            tasks = [
                { id: 1, text: "Explorar la interfaz de AuraTask 🚀", category: "work", priority: "high", completed: true, dueDate: todayStr },
                { id: 2, text: "Reunión de demostración con agenda", category: "work", priority: "high", completed: false, dueDate: pastStr },
                { id: 3, text: "Añadir una nueva tarea personal", category: "personal", priority: "medium", completed: false, dueDate: tomorrowStr },
                { id: 4, text: "Probar a cambiar el modo de luz/oscuridad 🌗", category: "other", priority: "low", completed: false, dueDate: "" }
            ];
            saveTasks();
        }
        render();
    }
}

function saveTasks() {
    if (!isCloudMode) {
        try {
            localStorage.setItem('auratasks_data', JSON.stringify(tasks));
        } catch (e) {
            console.warn("No se pudo guardar en localStorage:", e);
        }
    }
}

// 8. Eventos del Sistema e Interfaz
function setupEventListeners() {
    taskForm.addEventListener('submit', (e) => {
        e.preventDefault();
        addTask();
    });

    themeToggleBtn.addEventListener('click', toggleTheme);
    clearCompletedBtn.addEventListener('click', clearCompletedTasks);

    searchInput.addEventListener('input', render);
    filterPriority.addEventListener('change', render);
    filterCategory.addEventListener('change', render);

    tabButtons.forEach(btn => {
        btn.addEventListener('click', (e) => {
            tabButtons.forEach(b => b.classList.remove('active'));
            e.target.classList.add('active');
            activeFilter = e.target.dataset.filter;
            render();
        });
    });

    btnLogout.addEventListener('click', handleLogout);
    
    tabLogin.addEventListener('click', () => switchAuthTab('login'));
    tabSignup.addEventListener('click', () => switchAuthTab('signup'));
    authForm.addEventListener('submit', handleAuthSubmit);

    // Share Modal Events
    btnShareCancel.addEventListener('click', () => {
        shareModal.style.display = 'none';
    });
    shareForm.addEventListener('submit', handleShareSubmit);
}

// 9. Operaciones CRUD Básicas
async function addTask() {
    const text = taskInput.value.trim();
    if (!text) return;

    const category = taskCategory.value;
    const priority = taskPriority.value;
    const dueDate = taskDatetime.value || "";

    if (isCloudMode && currentUser) {
        try {
            const { data, error } = await supabaseClient
                .from('tasks')
                .insert([{ 
                    text, 
                    category, 
                    priority, 
                    dueDate, 
                    completed: false,
                    user_id: currentUser.id
                }])
                .select();

            if (error) throw error;
            if (data) {
                tasks.unshift(data[0]);
            }
        } catch (e) {
            console.error("Error al añadir tarea en la nube:", e);
            alert("No se pudo guardar la tarea en internet.");
        }
    } else {
        const newTask = {
            id: Date.now(),
            text,
            category,
            priority,
            dueDate,
            completed: false
        };
        tasks.unshift(newTask);
        saveTasks();
    }

    taskInput.value = '';
    taskDatetime.value = '';
    taskInput.focus();
    render();
}

async function toggleTaskStatus(id) {
    const task = tasks.find(t => t.id === id);
    if (!task) return;

    const newCompletedState = !task.completed;

    if (isCloudMode && currentUser) {
        try {
            const { error } = await supabaseClient
                .from('tasks')
                .update({ completed: newCompletedState })
                .eq('id', id);

            if (error) throw error;
            task.completed = newCompletedState;
        } catch (e) {
            console.error("Error actualizando estado en la nube:", e);
        }
    } else {
        task.completed = newCompletedState;
        saveTasks();
    }
    render();
}

async function deleteTask(id) {
    if (isCloudMode && currentUser) {
        try {
            const { error } = await supabaseClient
                .from('tasks')
                .delete()
                .eq('id', id);

            if (error) throw error;
            tasks = tasks.filter(t => t.id !== id);
        } catch (e) {
            console.error("Error eliminando tarea en la nube:", e);
        }
    } else {
        tasks = tasks.filter(t => t.id !== id);
        saveTasks();
    }
    render();
}

async function clearCompletedTasks() {
    if (isCloudMode && currentUser) {
        try {
            const { error } = await supabaseClient
                .from('tasks')
                .delete()
                .eq('completed', true)
                .eq('user_id', currentUser.id);

            if (error) throw error;
            tasks = tasks.filter(t => !t.completed);
        } catch (e) {
            console.error("Error eliminando tareas completadas en la nube:", e);
        }
    } else {
        tasks = tasks.filter(t => !t.completed);
        saveTasks();
    }
    render();
}

window.openShareModal = function(id) {
    shareTaskId.value = id;
    shareEmail.value = '';
    shareErrorMsg.style.display = 'none';
    shareModal.style.display = 'flex';
}

async function handleShareSubmit(e) {
    e.preventDefault();
    shareErrorMsg.style.display = 'none';
    const email = shareEmail.value.trim();
    const taskId = shareTaskId.value;
    
    if (!email || !taskId || !currentUser) return;
    if (email === currentUser.email) {
        shareErrorMsg.textContent = "No puedes compartir la tarea contigo mismo.";
        shareErrorMsg.style.display = 'block';
        return;
    }
    
    const originalBtnText = shareSubmitText.textContent;
    shareSubmitText.textContent = "Compartiendo...";
    
    try {
        const { error } = await supabaseClient
            .from('shared_tasks')
            .insert([{ task_id: taskId, shared_with_email: email }]);
            
        if (error) throw error;
        
        alert(`¡Tarea compartida exitosamente con ${email}!`);
        shareModal.style.display = 'none';
    } catch (err) {
        shareErrorMsg.textContent = "Error al compartir: " + err.message;
        shareErrorMsg.style.display = 'block';
    } finally {
        shareSubmitText.textContent = originalBtnText;
    }
}

// 10. Formateadores y Ayudas Visuales
function formatDueDate(dateString) {
    if (!dateString) return "";
    
    const taskDate = new Date(dateString);
    if (isNaN(taskDate.getTime())) return "";

    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    const hours = pad(taskDate.getHours());
    const minutes = pad(taskDate.getMinutes());

    const dTask = new Date(taskDate.getFullYear(), taskDate.getMonth(), taskDate.getDate());
    const dToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    
    const diffTime = dTask.getTime() - dToday.getTime();
    const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays === 0) {
        return `Hoy a las ${hours}:${minutes}`;
    } else if (diffDays === 1) {
        return `Mañana a las ${hours}:${minutes}`;
    } else if (diffDays === -1) {
        return `Ayer a las ${hours}:${minutes}`;
    } else {
        const months = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
        return `${taskDate.getDate()} ${months[taskDate.getMonth()]} a las ${hours}:${minutes}`;
    }
}

// 11. Cuentas y Estadísticas
function updateStats() {
    const total = tasks.length;
    const completed = tasks.filter(t => t.completed).length;

    countTotal.textContent = total;
    countCompleted.textContent = completed;

    let percentage = 0;
    if (total > 0) {
        percentage = Math.round((completed / total) * 100);
    }
    
    progressPercent.textContent = `${percentage}%`;

    const offset = 251.2 - (251.2 * percentage) / 100;
    progressBar.style.strokeDashoffset = offset;

    if (completed > 0) {
        clearCompletedBtn.style.display = 'flex';
    } else {
        clearCompletedBtn.style.display = 'none';
    }
}

// 12. Renderizado de Elementos en Pantalla
function render() {
    const query = searchInput.value.toLowerCase().trim();
    const priorityVal = filterPriority.value;
    const categoryVal = filterCategory.value;

    const filteredTasks = tasks.filter(task => {
        if (activeFilter === 'shared' && !task.is_shared) return false;
        if (activeFilter !== 'shared' && activeFilter !== 'all' && task.is_shared) return false;
        if (activeFilter === 'pending' && task.completed) return false;
        if (activeFilter === 'completed' && !task.completed) return false;
        if (activeFilter === 'today') {
            if (!task.dueDate) return false;
            const taskDate = new Date(task.dueDate);
            const today = new Date();
            const isSameDay = taskDate.getDate() === today.getDate() &&
                              taskDate.getMonth() === today.getMonth() &&
                              taskDate.getFullYear() === today.getFullYear();
            if (!isSameDay) return false;
        }

        if (priorityVal !== 'all' && task.priority !== priorityVal) return false;
        if (categoryVal !== 'all' && task.category !== categoryVal) return false;
        if (query && !task.text.toLowerCase().includes(query)) return false;

        return true;
    });

    const sortedTasks = [...filteredTasks].sort((a, b) => {
        if (a.completed !== b.completed) {
            return a.completed ? 1 : -1;
        }
        if (!a.completed) {
            if (a.dueDate && b.dueDate) {
                return new Date(a.dueDate) - new Date(b.dueDate);
            }
            if (a.dueDate) return -1;
            if (b.dueDate) return 1;
        }
        return b.id - a.id;
    });

    tasksList.innerHTML = '';

    if (sortedTasks.length === 0) {
        emptyState.style.display = 'flex';
    } else {
        emptyState.style.display = 'none';

        sortedTasks.forEach(task => {
            const li = document.createElement('li');
            li.className = `task-item priority-${task.priority} ${task.completed ? 'completed' : ''}`;
            
            const categoryLabels = {
                work: 'Trabajo 💼',
                personal: 'Personal 🏠',
                studies: 'Estudios 📚',
                other: 'Otro ✨'
            };

            const priorityLabels = {
                high: 'Alta 🔥',
                medium: 'Media ⚡',
                low: 'Baja ❄️'
            };

            const overdue = !task.completed && task.dueDate && new Date(task.dueDate) < new Date();
            const dateBadge = task.dueDate ? `
                <span class="task-date ${overdue ? 'overdue' : ''}">
                    <i data-lucide="${overdue ? 'clock' : 'calendar'}"></i>
                    <span>${formatDueDate(task.dueDate)} ${overdue ? '(Vencido)' : ''}</span>
                </span>
            ` : '';

            const sharedBadge = task.is_shared ? `<span class="badge badge-shared">Compartida</span>` : '';
            
            let actionsHtml = `
                <div class="task-actions">
                    <button class="btn-share" onclick="openShareModal(${task.id})" title="Compartir tarea">
                        <i data-lucide="users"></i>
                    </button>
                    <button class="btn-delete" onclick="deleteTask(${task.id})" title="Eliminar tarea">
                        <i data-lucide="trash-2"></i>
                    </button>
                </div>
            `;
            if (task.is_shared) {
                actionsHtml = `
                    <div class="task-actions">
                        <span style="font-size: 11px; color: var(--text-muted);">De otra cuenta</span>
                    </div>
                `;
            }

            li.innerHTML = `
                <div class="task-item-left">
                    <label class="checkbox-container">
                        <input type="checkbox" ${task.completed ? 'checked' : ''} onchange="toggleTaskStatus(${task.id})">
                        <span class="checkmark"></span>
                    </label>
                    <div class="task-details-wrapper">
                        <span class="task-text">${escapeHTML(task.text)}</span>
                        <div class="task-tags">
                            ${sharedBadge}
                            <span class="badge badge-cat-${task.category}">${categoryLabels[task.category] || task.category}</span>
                            <span class="badge badge-pri-${task.priority}">${priorityLabels[task.priority] || task.priority}</span>
                            ${dateBadge}
                        </div>
                    </div>
                </div>
                ${actionsHtml}
            `;
            tasksList.appendChild(li);
        });
    }

    updateStats();

    if (window.lucide) {
        window.lucide.createIcons();
    }
}

// 13. Funciones de Soporte
function escapeHTML(str) {
    return str.replace(/[&<>'"]/g, 
        tag => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            "'": '&#39;',
            '"': '&quot;'
        }[tag] || tag)
    );
}

// Guardar y Cargar Tema Visual
function initTheme() {
    let savedTheme = 'dark';
    try {
        savedTheme = localStorage.getItem('auratasks_theme') || 'dark';
    } catch (e) {
        console.warn("No se pudo leer el tema.");
    }
    document.documentElement.setAttribute('data-theme', savedTheme);
}

function toggleTheme() {
    const currentTheme = document.documentElement.getAttribute('data-theme');
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', newTheme);
    try {
        localStorage.setItem('auratasks_theme', newTheme);
    } catch (e) {
        console.warn("No se pudo guardar el tema.");
    }
}

// Hooks globales para eventos inline del HTML
window.toggleTaskStatus = toggleTaskStatus;
window.deleteTask = deleteTask;
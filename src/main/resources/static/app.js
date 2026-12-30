const state = {
    auth: JSON.parse(localStorage.getItem("faxina.auth") || "null"),
    view: "semana",
    tab: "login",
    role: "customer",
    calendarDate: new Date().toISOString().slice(0, 10),
    calendarGroupBy: "employee",
    calendarEmployeeFilter: "",
    calendarCustomerFilter: "",
    /** The bookings request whose answer is on screen, to tell when a month change needs a fetch. */
    bookingsPath: null,
    loading: false,
    toast: null,
    data: {
        agendamentos: [],
        clientes: [],
        diaristas: [],
        usuarios: [],
        servicos: []
    },
    analytics: null,
    report: emptyReport(),
    editing: null,
    search: "",
    customerFilterId: null,
    userLogs: null,
    deleteBookingDialog: null,
    notesDialog: null,
    dayDialog: null,
    editBookingDialog: null,
    priceScopeDialog: null
};

/** Every choice the report screen offers, plus whichever sheet was last generated. */
function emptyReport() {
    return {
        tipo: "diarista",
        diaristaId: "",
        clienteId: "",
        inicio: "",
        fim: "",
        percentual: 70,
        custoFixo: "",
        descricaoCusto: "",
        creditoFixo: "",
        descricaoCredito: "",
        incluirEnderecos: true,
        data: null,
        geradoTipo: null
    };
}

const app = document.querySelector("#app");

/** Values typed into a form, kept only while the last request is still failing. */
let formDraft = null;

/** The customer notes the booking form filled in on its own, so user edits are never overwritten. */
let seededCustomerNotes = "";

if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
        navigator.serviceWorker.register("/service-worker.js").catch(() => {
            // The app continues normally when service workers are unavailable.
        });
    });
}

const labels = {
    CLIENTE: "Customer",
    DIARISTA: "Employee",
    ASSISTENTE_VIRTUAL: "Virtual Assistant",
    ADMIN: "Administrator",
    SOLICITADO: "Requested",
    CONFIRMADO: "Confirmed",
    CANCELADO: "Canceled"
};

/** Catalogue service a new booking starts on. */
const DEFAULT_SERVICE_NAME = "Standard cleaning";

/** Listed in the order the booking form offers them. */
const RECURRENCE_LABELS = {
    UNICO: "This day only",
    SEMANAL: "Every week",
    A_CADA_10_DIAS: "Every 10 days",
    QUINZENAL: "Every two weeks",
    A_CADA_3_SEMANAS: "Every 3 weeks",
    A_CADA_4_SEMANAS: "Every 4 weeks",
    MENSAL_DIA: "Same date every month"
};

/** Series that land on a chosen weekday, and how many days apart their occurrences are. */
const WEEKDAY_RECURRENCE_STEP = {
    SEMANAL: 7,
    QUINZENAL: 14,
    A_CADA_3_SEMANAS: 21,
    A_CADA_4_SEMANAS: 28
};

const chartColors = ["#1f7a5c", "#d47a33", "#3d7c93", "#8a5cb8", "#b4801a", "#5a7d3a", "#b42318", "#667064"];

function html(strings, ...values) {
    return strings.reduce((result, string, index) => result + string + (values[index] ?? ""), "");
}

function escapeHtml(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}

function money(value) {
    return Number(value || 0).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

function compactMoney(value) {
    const amount = Number(value || 0);
    if (Math.abs(amount) >= 1000) return `$${(amount / 1000).toFixed(1)}k`;
    return `$${amount.toFixed(0)}`;
}

function dateTime(value) {
    if (!value) return "-";
    return new Date(value).toLocaleString("en-US", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}

/** Report rows carry a plain date; parsing it as local keeps it off the neighbouring day. */
function dateOnly(value) {
    if (!value) return "-";
    return new Date(`${value}T00:00:00`).toLocaleDateString("en-US", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric"
    });
}

function timeOnly(value) {
    return value ? String(value).slice(11, 16) : "-";
}

function dateInputValue(value) {
    return value ? String(value).slice(0, 16) : "";
}

function dateValue(value) {
    return value ? String(value).slice(0, 10) : "";
}

function todayKey() {
    const now = new Date();
    const pad = number => String(number).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function dayKeyFromToday(offset) {
    const date = new Date();
    date.setDate(date.getDate() + offset);
    const pad = number => String(number).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function dayHeading(key, offset) {
    if (offset === 0) return "Today";
    if (offset === 1) return "Tomorrow";
    return new Date(`${key}T00:00:00`).toLocaleDateString("en-US", { weekday: "long", day: "2-digit", month: "short" });
}

/** A date already gone by: allowed, but only as a one-off record of work already done. */
function isPastDateTime(value) {
    if (!value) return false;
    const when = new Date(value);
    return !Number.isNaN(when.getTime()) && when.getTime() < Date.now();
}

const PAST_DATE_WARNING = "This date is in the past. The booking will be recorded for reporting"
    + " purposes only, and recurrence is limited to \"This day only\".";

function statusClass(status) {
    if (status === "CANCELADO") return "danger";
    if (status === "CONFIRMADO") return "ok";
    return "warn";
}

function calendarStatusClass(status) {
    if (status === "CANCELADO") return "danger";
    if (status === "CONFIRMADO") return "done";
    return "pending";
}

function isAdmin() {
    return state.auth?.perfil === "ADMIN";
}

function isAssistant() {
    return state.auth?.perfil === "ASSISTENTE_VIRTUAL";
}

/** Administrators and virtual assistants share the scheduling desk. */
function managesSchedule() {
    return isAdmin() || isAssistant();
}

function employeeName(item) {
    return personName(item.diarista) || "Unassigned";
}

/** Employees carry their own name; customers still keep theirs on the user account. */
function personName(person) {
    return person?.nome || person?.usuario?.nome || "";
}

function setToast(message, error = false) {
    state.toast = { message, error };
    render();
    window.clearTimeout(setToast.timer);
    setToast.timer = window.setTimeout(() => {
        state.toast = null;
        render();
    }, 3200);
}

function saveAuth(auth) {
    state.auth = auth;
    localStorage.setItem("faxina.auth", JSON.stringify(auth));
}

function logout() {
    localStorage.removeItem("faxina.auth");
    state.auth = null;
    state.view = "semana";
    state.data = { agendamentos: [], clientes: [], diaristas: [], usuarios: [], servicos: [] };
    state.bookingsPath = null;
    bookingsRequest++;
    state.analytics = null;
    state.report = emptyReport();
    state.calendarEmployeeFilter = "";
    state.calendarCustomerFilter = "";
    state.customerFilterId = null;
    state.userLogs = null;
    state.deleteBookingDialog = null;
    state.notesDialog = null;
    state.dayDialog = null;
    state.editBookingDialog = null;
    state.priceScopeDialog = null;
    formDraft = null;
    render();
}

async function api(path, options = {}) {
    const headers = {
        "Content-Type": "application/json",
        ...(options.headers || {})
    };
    if (!options.public && state.auth?.token) {
        headers.Authorization = `${state.auth.tipo || "Bearer"} ${state.auth.token}`;
    }

    const response = await fetch(path, { ...options, headers });
    if (response.status === 204) return null;

    const text = await response.text();
    let body = null;
    try {
        body = text ? JSON.parse(text) : null;
    } catch (error) {
        body = { message: text };
    }

    if (!response.ok) {
        if (response.status === 401) {
            logout();
            throw new Error(body?.message || "Your session expired, please sign in again");
        }
        throw new Error(body?.message || `HTTP ${response.status}`);
    }
    return body;
}

function captureForms() {
    const drafts = {};
    document.querySelectorAll("form[id]").forEach(form => {
        drafts[form.id] = Array.from(form.elements)
            .filter(element => element.name && element.type !== "submit")
            .reduce((values, element) => {
                values[element.name] = element.type === "checkbox" || element.type === "radio"
                    ? element.checked
                    : element.value;
                return values;
            }, {});
    });
    return drafts;
}

function restoreForms() {
    if (!formDraft) return;
    Object.entries(formDraft).forEach(([id, values]) => {
        const form = document.getElementById(id);
        if (!form) return;
        Object.entries(values).forEach(([name, value]) => {
            const element = form.elements[name];
            if (!element || !element.tagName) return;
            if (element.type === "checkbox" || element.type === "radio") element.checked = value;
            else element.value = value;
        });
    });
}

function formData(form) {
    return Object.fromEntries(new FormData(form).entries());
}

const ADDRESS_FIELDS = ["street1", "street2", "city", "state", "zipCode", "country"];

function addressPayload(data) {
    return {
        street1: data.street1,
        street2: data.street2 || null,
        city: data.city,
        state: data.state,
        zipCode: data.zipCode,
        country: data.country || "USA"
    };
}

/** Sends null when nothing was typed, so the record simply has no address on file. */
function optionalAddressPayload(data) {
    if (ADDRESS_FIELDS.every(name => !String(data[name] || "").trim())) return null;
    return Object.fromEntries(ADDRESS_FIELDS.map(name => [name, String(data[name] || "").trim() || null]));
}

/** US numbers are stored as ten digits and shown as (305) 555-0123. */
function formatPhone(value) {
    const digits = String(value ?? "").replace(/[^0-9]/g, "");
    const local = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
    if (local.length !== 10) return String(value ?? "");
    return `(${local.slice(0, 3)}) ${local.slice(3, 6)}-${local.slice(6)}`;
}

function orDashPhone(value) {
    const formatted = formatPhone(value);
    return formatted.trim() === "" ? "-" : escapeHtml(formatted);
}

function phoneField(label, value, options = {}) {
    return html`
        <div class="field">
            <label>${label}${options.optional ? ' <span class="optional">(optional)</span>' : ""}</label>
            <input name="telefone" type="tel" inputmode="tel" data-phone maxlength="16"
                placeholder="(305) 555-0123" ${options.optional ? "" : "required"}
                value="${escapeHtml(formatPhone(value))}">
        </div>
    `;
}

function orDash(value) {
    return value == null || String(value).trim() === "" ? "-" : escapeHtml(value);
}

function selectedCliente(clienteId) {
    return (state.data.clientes || []).find(item => String(item.id) === String(clienteId));
}

async function bootstrap() {
    if (!state.auth) {
        render();
        return;
    }
    await loadData();
}

/**
 * The schedule desk can see every booking, which is tens of thousands, so it loads only the period
 * on screen: the month calendar's six-week grid plus the current week (the week view and the
 * header stats). Customers and employees get a small list from the server already.
 */
function bookingsPath() {
    if (!managesSchedule()) return "/api/agendamentos";
    const reference = new Date(`${state.calendarDate}T00:00:00`);
    const first = new Date(reference.getFullYear(), reference.getMonth(), 1);
    const gridStart = new Date(first);
    gridStart.setDate(first.getDate() - first.getDay());
    const gridEnd = new Date(gridStart);
    gridEnd.setDate(gridStart.getDate() + 42);
    const week = currentWeekDays();
    const weekEnd = new Date(week[6]);
    weekEnd.setDate(weekEnd.getDate() + 1);
    const inicio = gridStart < week[0] ? gridStart : week[0];
    const fim = gridEnd > weekEnd ? gridEnd : weekEnd;
    return `/api/agendamentos?inicio=${calendarDayKey(inicio)}T00:00:00&fim=${calendarDayKey(fim)}T00:00:00`;
}

/** Bumped by every bookings request, so a slow answer for a month already left is dropped. */
let bookingsRequest = 0;

async function loadBookings() {
    const path = bookingsPath();
    const ticket = ++bookingsRequest;
    try {
        const agendamentos = await api(path);
        if (ticket !== bookingsRequest) return;
        state.data.agendamentos = agendamentos;
        state.bookingsPath = path;
        render();
    } catch (error) {
        setToast(error.message, true);
    }
}

/** Puts what the server returned after a change into the list on screen, without reloading it. */
function upsertBookings(items) {
    // Employees never see customer phone numbers; write endpoints return the whole booking.
    if (state.auth?.perfil === "DIARISTA") {
        items.forEach(item => { if (item?.cliente) item.cliente.telefone = null; });
    }
    const byId = new Map(items.map(item => [String(item.id), item]));
    const list = (state.data.agendamentos || []).map(item => byId.get(String(item.id)) ?? item);
    const known = new Set(list.map(item => String(item.id)));
    items.forEach(item => { if (!known.has(String(item.id))) list.push(item); });
    state.data.agendamentos = list;
}

function removeBookings(predicate) {
    state.data.agendamentos = (state.data.agendamentos || []).filter(item => !predicate(item));
}

async function loadData() {
    try {
        const perfil = state.auth.perfil;
        const path = bookingsPath();
        const ticket = ++bookingsRequest;
        const requests = [api(path)];

        if (perfil === "ADMIN") {
            // The catalogue screen also manages services that are no longer offered.
            requests.push(api("/api/clientes"), api("/api/diaristas"), api("/api/usuarios"), api("/api/servicos?todos=true"));
        } else if (perfil === "ASSISTENTE_VIRTUAL") {
            requests.push(api("/api/clientes"), api("/api/diaristas"), Promise.resolve([]), api("/api/servicos"));
        } else if (perfil === "CLIENTE") {
            requests.push(Promise.resolve([]), api("/api/diaristas"), Promise.resolve([]), api("/api/servicos"));
        } else {
            requests.push(Promise.resolve([]), Promise.resolve([]), Promise.resolve([]), Promise.resolve([]));
        }

        const [agendamentos, clientes, diaristas, usuarios, servicos] = await Promise.all(requests);
        // A month change made meanwhile has its own request in flight; keep its bookings.
        const current = ticket === bookingsRequest;
        state.data = {
            agendamentos: current ? agendamentos : state.data.agendamentos,
            clientes, diaristas, usuarios, servicos
        };
        if (current) state.bookingsPath = path;
        if (state.view === "analytics" && isAdmin()) {
            state.analytics = await api("/api/analytics");
        }
        render();
    } catch (error) {
        setToast(error.message, true);
    }
}

async function loadAnalytics() {
    try {
        state.analytics = await api("/api/analytics");
        render();
    } catch (error) {
        setToast(error.message, true);
    }
}

function render() {
    // Repainting replaces the input being typed into, so where the caret was has to be carried over.
    const typing = captureSearchFocus();
    try {
        app.innerHTML = state.auth ? renderApp() : renderAuth();
    } catch (error) {
        // Without this the screen keeps its old markup and every button silently stops working.
        console.error(error);
        app.innerHTML = renderScreenFailure(error);
    }
    wireEvents();
    restoreSearchFocus(typing);
}

function captureSearchFocus() {
    const active = document.activeElement;
    if (!active || !active.hasAttribute || !active.hasAttribute("data-search")) return null;
    return { start: active.selectionStart, end: active.selectionEnd };
}

function restoreSearchFocus(typing) {
    if (!typing) return;
    const input = document.querySelector("[data-search]");
    if (!input) return;
    input.focus();
    try {
        input.setSelectionRange(typing.start, typing.end);
    } catch (error) {
        // Some input types refuse a selection range; having focus back is what matters.
    }
}

function renderScreenFailure(error) {
    return html`
        <div class="app-shell error-shell">
            <main class="main">
                <div class="panel">
                    <div class="panel-head"><h3>This screen could not be displayed</h3></div>
                    <div class="panel-body">
                        <p class="muted">${escapeHtml(error?.message || "Unexpected error")}</p>
                        <div class="actions">
                            <button class="btn primary" data-reload>Reload</button>
                            <button class="btn ghost" data-logout>Sign out</button>
                        </div>
                    </div>
                </div>
            </main>
        </div>
    `;
}

function renderAuth() {
    return html`
        <main class="auth-shell">
            <section class="auth-brand">
                <div class="brand-mark"><img src="/stunning-cleaning-logo.jpg" alt="Logo Stunning Cleaning"></div>
                <h1>Stunning Cleaning</h1>
                <p>Bookings, assignments, and cleaning work tracking in one simple workspace for each role.</p>
            </section>
            <section class="auth-panel-wrap">
                <div class="auth-panel">
                    ${renderLoginForm()}
                </div>
            </section>
        </main>
        ${renderToast()}
    `;
}

function renderLoginForm() {
    return html`
        <form id="loginForm" class="form-grid">
            <div class="field full">
                <label>Login</label>
                <input name="login" type="text" autocomplete="username" required>
            </div>
            <div class="field full">
                <label>Password</label>
                <input name="senha" type="password" autocomplete="current-password" required>
            </div>
            <div class="actions field full">
                <button class="btn primary" type="submit" ${state.loading ? "disabled" : ""}>Sign in</button>
            </div>
        </form>
    `;
}

function renderApp() {
    const navItems = navigation();
    const current = navItems.find(item => item.id === state.view) || navItems[0];
    state.view = current.id;

    return html`
        <div class="app-shell">
            <aside class="sidebar">
                <div class="side-top">
                    <div class="brand-mark"><img src="/stunning-cleaning-logo.jpg" alt="Logo Stunning Cleaning"></div>
                    <div class="side-title">
                        <strong>Stunning Cleaning</strong>
                        <span>${labels[state.auth.perfil]}</span>
                    </div>
                </div>
                <nav class="nav">
                    ${navItems.map(item => html`
                        <button class="${state.view === item.id ? "active" : ""}" data-view="${item.id}">
                            <span>${item.icon}</span>
                            ${item.label}
                        </button>
                    `).join("")}
                </nav>
                <div class="side-footer">
                    <div class="user-chip">
                        <strong>${escapeHtml(state.auth.nome)}</strong>
                        <span>${escapeHtml(state.auth.email)}</span>
                    </div>
                    <button class="btn ghost" data-logout>Sign out</button>
                </div>
            </aside>
            <main class="main">
                <div class="topbar">
                    <div>
                        <h2>${current.title}</h2>
                        <p>${current.subtitle}</p>
                    </div>
                    <button class="btn" data-refresh>Refresh</button>
                </div>
                ${["analytics", "relatorio", "servicos"].includes(state.view) ? "" : renderStats()}
                ${renderCurrentView()}
            </main>
        </div>
        ${renderDayDialog()}
        ${renderEditBookingDialog()}
        ${renderPriceScopeDialog()}
        ${renderDeleteBookingDialog()}
        ${renderNotesDialog()}
        ${renderToast()}
    `;
}

function navigation() {
    const perfil = state.auth.perfil;
    if (perfil === "DIARISTA") {
        return [
            {
                id: "minhas",
                label: "My cleanings",
                icon: "M",
                title: "My cleanings",
                subtitle: "Jobs assigned to you for today and the next two days."
            },
            {
                id: "relatorio",
                label: "My report",
                icon: "R",
                title: "My report",
                subtitle: "Services you performed in a period and the amount passed on to you."
            }
        ];
    }

    if (perfil === "ASSISTENTE_VIRTUAL") {
        return [
            { id: "semana", label: "This week", icon: "W", title: "This week", subtitle: "Cleanings from Monday to Sunday of the current week." },
            { id: "agenda", label: "Schedule", icon: "Sc", title: "Schedule", subtitle: "Every booking: book, cancel, and assign employees to cleanings." },
            { id: "novo", label: "New booking", icon: "+", title: "New booking", subtitle: "Create a cleaning booking for a customer." },
            { id: "clientes", label: "Customers", icon: "C", title: "Customers", subtitle: "Manage customers and addresses." }
        ];
    }

    const items = [
        { id: "semana", label: "This week", icon: "W", title: "This week", subtitle: "Cleanings from Monday to Sunday of the current week." },
        { id: "agenda", label: "Schedule", icon: "Sc", title: "Schedule", subtitle: "Every booking: track requests, assignments, and status." }
    ];

    if (perfil === "CLIENTE") {
        items.push(
            { id: "novo", label: "Book cleaning", icon: "+", title: "Book cleaning", subtitle: "Choose a service, date, and address to request a cleaning." },
            { id: "diaristas", label: "Team", icon: "E", title: "Team", subtitle: "View registered staff members." }
        );
    }

    if (perfil === "ADMIN") {
        items.push(
            { id: "novo", label: "New booking", icon: "+", title: "New booking", subtitle: "Create a cleaning booking for a customer." },
            { id: "analytics", label: "Analytics", icon: "An", title: "Analytics", subtitle: "Management overview of demand, revenue, and workload." },
            { id: "relatorio", label: "Reports", icon: "R", title: "Reports", subtitle: "Employee payouts and everything the team performed in a period." },
            { id: "servicos", label: "Services", icon: "Sv", title: "Services", subtitle: "The services offered and the price each one starts from." },
            { id: "clientes", label: "Customers", icon: "C", title: "Customers", subtitle: "Manage customers and addresses." },
            { id: "diaristas", label: "Employees", icon: "E", title: "Employees", subtitle: "Manage the cleaning team." },
            { id: "usuarios", label: "Users", icon: "U", title: "Users", subtitle: "Manage system access, roles, and status." }
        );
    }
    return items;
}

function renderStats() {
    const semana = state.view === "semana";
    // The schedule desk loads only the period on screen, so "Total" would be a meaningless number:
    // it counts the calendar's month instead.
    const porMes = !semana && managesSchedule();
    const mes = state.calendarDate.slice(0, 7);
    const agendamentos = semana
        ? bookingsThisWeek()
        : porMes
            ? (state.data.agendamentos || []).filter(item => dateValue(item.dataHora).startsWith(mes))
            : state.data.agendamentos || [];
    const totalLabel = semana
        ? "This week"
        : porMes
            ? new Date(`${state.calendarDate}T00:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" })
            : "Total";

    if (state.auth.perfil === "DIARISTA") {
        const today = todayKey();
        const tomorrow = dayKeyFromToday(1);
        return html`
            <section class="stats three">
                <div class="stat"><span>Next 3 days</span><strong>${agendamentos.length}</strong></div>
                <div class="stat"><span>Today</span><strong>${agendamentos.filter(item => dateValue(item.dataHora) === today).length}</strong></div>
                <div class="stat"><span>Tomorrow</span><strong>${agendamentos.filter(item => dateValue(item.dataHora) === tomorrow).length}</strong></div>
            </section>
        `;
    }

    const solicitados = agendamentos.filter(item => item.status === "SOLICITADO").length;
    const confirmados = agendamentos.filter(item => item.status === "CONFIRMADO").length;
    const semAtribuicao = agendamentos.filter(item => !item.diarista).length;
    return html`
        <section class="stats">
            <div class="stat"><span>${escapeHtml(totalLabel)}</span><strong>${agendamentos.length}</strong></div>
            <div class="stat"><span>Requested</span><strong>${solicitados}</strong></div>
            <div class="stat"><span>Confirmed</span><strong>${confirmados}</strong></div>
            <div class="stat"><span>Unassigned</span><strong>${semAtribuicao}</strong></div>
        </section>
    `;
}

function renderCurrentView() {
    if (state.view === "novo") return renderAgendamentoForm();
    if (state.view === "analytics") return renderAnalytics();
    if (state.view === "relatorio") return renderReportView();
    if (state.view === "servicos") return renderServicos();
    if (state.view === "clientes") return renderPessoaCrud("clientes");
    if (state.view === "diaristas") return isAdmin() ? renderPessoaCrud("diaristas") : renderDiaristasReadOnly();
    if (state.view === "usuarios") return renderUsuarios();
    if (state.view === "minhas") return renderMinhasFaxinas();
    if (state.view === "semana") return renderWeek();
    return renderAgenda();
}

function renderAgenda() {
    const rows = filterRows(state.data.agendamentos, item => [
        item.cliente?.usuario?.nome,
        employeeName(item),
        item.servico,
        item.status
    ].join(" "));

    return html`
        <section class="section">
            ${managesSchedule() ? renderScheduleCalendar() : html`
                <div class="toolbar">
                    <input class="search" data-search placeholder="Search schedule" value="${escapeHtml(state.search)}">
                </div>
                <div class="panel">
                    ${renderAgendamentoTable(rows, true)}
                </div>
            `}
        </section>
    `;
}

function renderScheduleCalendar() {
    const filteredAgendamentos = visibleCalendarBookings();
    const reference = new Date(`${state.calendarDate}T00:00:00`);
    const year = reference.getFullYear();
    const month = reference.getMonth();
    const first = new Date(year, month, 1);
    const start = new Date(first);
    start.setDate(first.getDate() - first.getDay());
    const monthLabel = reference.toLocaleDateString("en-US", { month: "long", year: "numeric" });
    const days = Array.from({ length: 42 }, (_, index) => {
        const date = new Date(start);
        date.setDate(start.getDate() + index);
        return date;
    });

    return html`
        <div class="panel calendar-panel">
            <div class="panel-head calendar-head">
                <h3>Cleaning calendar - ${escapeHtml(monthLabel)}</h3>
                <div class="row-actions">
                    ${renderCalendarGrouping()}
                    <button class="btn" data-calendar="prev">Previous</button>
                    <button class="btn" data-calendar="today">Today</button>
                    <button class="btn" data-calendar="next">Next</button>
                </div>
            </div>
            <div class="calendar-grid">
                ${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(day => `<div class="calendar-weekday">${day}</div>`).join("")}
                ${days.map(day => renderCalendarDay(day, month, filteredAgendamentos)).join("")}
            </div>
        </div>
    `;
}

/** Group-by toggle and person filter, shared by the month calendar and the week view. */
function renderCalendarGrouping() {
    return html`
        <div class="group-toggle" role="group" aria-label="Group the calendar by">
            <button class="${state.calendarGroupBy === "employee" ? "active" : ""}" data-group-by="employee">By employee</button>
            <button class="${state.calendarGroupBy === "customer" ? "active" : ""}" data-group-by="customer">By customer</button>
        </div>
        ${state.calendarGroupBy === "employee"
            ? calendarFilterCombo("employee", "All employees", state.data.diaristas, personName, state.calendarEmployeeFilter)
            : calendarFilterCombo("customer", "All customers", state.data.clientes, item => item.usuario?.nome, state.calendarCustomerFilter)}
    `;
}

/** Person filter that narrows its list as you type; an empty box means everyone. */
function calendarFilterCombo(kind, allLabel, items, getLabel, selectedValue) {
    const sorted = sortedByLabel(items, getLabel);
    const selected = sorted.find(item => String(item.id) === String(selectedValue));
    return html`
        <div class="combo calendar-combo" data-combo data-calendar-filter="${kind}">
            <input type="text" class="calendar-team-filter combo-input" data-combo-input autocomplete="off"
                aria-label="${escapeHtml(allLabel)}" placeholder="${escapeHtml(allLabel)}"
                value="${escapeHtml(selected ? getLabel(selected) : "")}">
            <input type="hidden" data-combo-value value="${escapeHtml(selected ? selected.id : "")}">
            <ul class="combo-list hidden" data-combo-list>
                <li><button type="button" data-combo-option="">${escapeHtml(allLabel)}</button></li>
                ${sorted.map(item => `
                    <li><button type="button" data-combo-option="${item.id}">${escapeHtml(getLabel(item))}</button></li>
                `).join("")}
            </ul>
        </div>
    `;
}

/** Monday to Sunday of the current week, at midnight. */
function currentWeekDays() {
    const monday = new Date();
    monday.setHours(0, 0, 0, 0);
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    return Array.from({ length: 7 }, (_, index) => {
        const date = new Date(monday);
        date.setDate(monday.getDate() + index);
        return date;
    });
}

function bookingsThisWeek() {
    const keys = new Set(currentWeekDays().map(calendarDayKey));
    return (state.data.agendamentos || []).filter(item => keys.has(dateValue(item.dataHora)));
}

function renderWeek() {
    const days = currentWeekDays();
    const first = days[0].toLocaleDateString("en-US", { month: "short", day: "numeric" });
    const last = days[6].toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    const weekLabel = `${first} - ${last}`;

    if (!managesSchedule()) {
        const rows = filterRows(bookingsThisWeek(), item => [
            item.cliente?.usuario?.nome,
            employeeName(item),
            item.servico,
            item.status
        ].join(" ")).sort((a, b) => String(a.dataHora).localeCompare(String(b.dataHora)));
        return html`
            <section class="section">
                <div class="toolbar">
                    <input class="search" data-search placeholder="Search this week" value="${escapeHtml(state.search)}">
                </div>
                <div class="panel">
                    <div class="panel-head"><h3>${escapeHtml(weekLabel)}</h3></div>
                    ${renderAgendamentoTable(rows, true)}
                </div>
            </section>
        `;
    }

    const agendamentos = visibleCalendarBookings();
    return html`
        <section class="section">
            <div class="panel calendar-panel">
                <div class="panel-head calendar-head">
                    <h3>This week - ${escapeHtml(weekLabel)}</h3>
                    <div class="row-actions">
                        ${renderCalendarGrouping()}
                    </div>
                </div>
                <div class="calendar-grid week-grid">
                    ${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(day => `<div class="calendar-weekday">${day}</div>`).join("")}
                    ${days.map(day => renderCalendarDay(day, day.getMonth(), agendamentos)).join("")}
                </div>
            </div>
        </section>
    `;
}

function calendarDayKey(day) {
    const pad = number => String(number).padStart(2, "0");
    return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
}

function bookingsOnDay(agendamentos, key) {
    return (agendamentos || [])
        .filter(item => dateValue(item.dataHora) === key)
        .sort((a, b) => String(a.dataHora).localeCompare(String(b.dataHora)));
}

/** The calendar lists people, not bookings: one entry per employee or per customer that day. */
function groupDayByPerson(dayItems) {
    const byEmployee = state.calendarGroupBy === "employee";
    const groups = new Map();
    dayItems.forEach(item => {
        const person = byEmployee ? item.diarista : item.cliente;
        const id = String(person?.id ?? "");
        const name = byEmployee ? employeeName(item) : (item.cliente?.usuario?.nome || "Customer");
        if (!groups.has(id)) groups.set(id, { id, name, items: [] });
        groups.get(id).items.push(item);
    });
    return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function renderCalendarDay(day, activeMonth, agendamentos) {
    const key = calendarDayKey(day);
    const dayItems = bookingsOnDay(agendamentos, key);
    const people = groupDayByPerson(dayItems);

    return html`
        <div class="calendar-day ${day.getMonth() === activeMonth ? "" : "muted-day"} ${key === todayKey() ? "today" : ""}">
            <div class="calendar-date">${day.getDate()}</div>
            ${dayItems.length ? html`
                <div class="calendar-people">
                    ${people.map(person => html`
                        <button class="calendar-person ${person.id ? "" : "unassigned"}"
                            data-day-key="${key}" data-day-person="${person.id}"
                            title="${escapeHtml(person.name)}: ${person.items.length} scheduled">
                            <span>${escapeHtml(person.name)}</span>
                            <em>${person.items.length}</em>
                        </button>
                    `).join("")}
                </div>
                <button class="btn calendar-viewall" data-day-key="${key}" data-day-all>View all scheduled</button>
            ` : ""}
        </div>
    `;
}

function renderAgendamentoTable(rows, withActions = false) {
    return html`
        <div class="table-wrap">
            ${rows.length ? html`
                <table>
                    <thead>
                        <tr>
                            <th>Date</th>
                            <th>Customer</th>
                            <th>Employee</th>
                            <th>Service</th>
                            <th>Price</th>
                            <th>Address</th>
                            <th>Status</th>
                            ${withActions ? "<th>Actions</th>" : ""}
                        </tr>
                    </thead>
                    <tbody>
                        ${rows.map(item => html`
                            <tr>
                                <td>${dateTime(item.dataHora)}</td>
                                <td>${escapeHtml(item.cliente?.usuario?.nome || "-")}</td>
                                <td>${escapeHtml(employeeName(item))}</td>
                                <td>${orDash(item.servico)}</td>
                                <td>${money(item.valor)}</td>
                                <td>${formatAddress(item.endereco)}</td>
                                <td><span class="pill ${statusClass(item.status)}">${labels[item.status] || item.status}</span></td>
                                ${withActions ? html`
                                    <td>
                                        <div class="row-actions">
                                            <button class="btn" data-notes="${item.id}">Notes</button>
                                            ${item.status === "SOLICITADO" ? html`
                                                <button class="btn danger" data-delete-booking="${item.id}">Cancel</button>
                                            ` : ""}
                                        </div>
                                    </td>
                                ` : ""}
                            </tr>
                        `).join("")}
                    </tbody>
                </table>
            ` : html`<div class="empty">No bookings found.</div>`}
        </div>
    `;
}

function renderMinhasFaxinas() {
    const rows = filterRows(state.data.agendamentos, item => [
        item.cliente?.usuario?.nome,
        item.servico,
        item.status,
        item.endereco?.city
    ].join(" "));

    const groups = [0, 1, 2].map(offset => {
        const key = dayKeyFromToday(offset);
        return {
            key,
            heading: dayHeading(key, offset),
            items: rows
                .filter(item => dateValue(item.dataHora) === key)
                .sort((a, b) => String(a.dataHora).localeCompare(String(b.dataHora)))
        };
    });

    return html`
        <section class="section">
            <div class="toolbar">
                <input class="search" data-search placeholder="Search cleaning" value="${escapeHtml(state.search)}">
            </div>
            ${groups.map(group => html`
                <div class="day-group">
                    <h3 class="day-heading">${escapeHtml(group.heading)} <span>${group.items.length} ${group.items.length === 1 ? "job" : "jobs"}</span></h3>
                    <div class="work-grid">
                        ${group.items.length
                            ? group.items.map(renderCleaningCard).join("")
                            : html`<div class="panel empty">Nothing scheduled for you.</div>`}
                    </div>
                </div>
            `).join("")}
        </section>
    `;
}

function renderCleaningCard(item) {
    return html`
        <article class="work-card">
            <div class="work-card-head">
                <div>
                    <strong>${escapeHtml(item.servico || "Cleaning")}</strong>
                    <span>${dateTime(item.dataHora)}</span>
                </div>
                <span class="pill ${statusClass(item.status)}">${labels[item.status]}</span>
            </div>
            <dl>
                <div><dt>Customer</dt><dd>${escapeHtml(item.cliente?.usuario?.nome || "-")}</dd></div>
                <div><dt>Address</dt><dd>${formatAddress(item.endereco)}</dd></div>
            </dl>
            <form class="notes-form" data-notes-form="${item.id}">
                <label>Notes</label>
                <textarea name="observacoes" rows="3" maxlength="1000" placeholder="Add a note about this job">${escapeHtml(item.observacoes)}</textarea>
                <div class="actions">
                    <button class="btn primary" type="submit">Save notes</button>
                </div>
            </form>
        </article>
    `;
}

function renderAgendamentoForm() {
    const canPickCustomer = isAdmin() || isAssistant();
    // New bookings start on the standard service; the catalogue picker can still change it.
    const padrao = (state.data.servicos || [])
        .find(item => item.ativo && String(item.nome).trim().toLowerCase() === DEFAULT_SERVICE_NAME.toLowerCase());
    return html`
        <section class="section">
            <div class="panel">
                <div class="panel-head"><h3>Cleaning details</h3></div>
                <div class="panel-body">
                    <form id="agendamentoForm" class="form-grid">
                        ${canPickCustomer ? comboField("clienteId", "Customer", state.data.clientes, item => item.usuario?.nome) : ""}
                        ${servicoCatalogoField(padrao?.nome)}
                        <div class="field">
                            <label>Service</label>
                            <input name="servico" required maxlength="255" placeholder="Standard cleaning" value="${escapeHtml(padrao?.nome || "")}">
                        </div>
                        <div class="field">
                            <label>Price</label>
                            <input name="valor" type="number" min="0" step="0.01" required placeholder="0.00" value="${padrao ? Number(padrao.valor ?? 0).toFixed(2) : ""}">
                        </div>
                        <div class="field">
                            <label>Recurrence</label>
                            <select name="recorrencia">
                                ${Object.entries(RECURRENCE_LABELS).map(([value, label]) => `<option value="${value}">${label}</option>`).join("")}
                            </select>
                        </div>
                        <div class="field">
                            <label>Date and time</label>
                            ${dateTimePicker()}
                            <small class="muted" data-datahora-hint></small>
                            <small class="past-warning hidden" data-past-warning></small>
                        </div>
                        <div class="field">
                            <label>Recurrence length</label>
                            <select name="duracaoRecorrencia">
                                <option value="QUANTIDADE">Set number of cleanings</option>
                                <option value="INDEFINIDA">Indefinitely</option>
                            </select>
                        </div>
                        <div class="field">
                            <label>Number of cleanings</label>
                            <input name="quantidade" type="number" min="1" max="104" value="1" required>
                        </div>
                        <div class="field">
                            <label>Day of the week</label>
                            <select name="diaSemana">
                                <option value="1">Monday</option>
                                <option value="2">Tuesday</option>
                                <option value="3">Wednesday</option>
                                <option value="4">Thursday</option>
                                <option value="5">Friday</option>
                                <option value="6">Saturday</option>
                                <option value="0">Sunday</option>
                            </select>
                        </div>
                        ${canPickCustomer
                            ? selectField("diaristaId", "Employee", state.data.diaristas, personName, true)
                            : ""}
                        <div class="field full">
                            <label>Notes</label>
                            <textarea name="observacoes" maxlength="1000" placeholder="Anything the team should know"></textarea>
                        </div>
                        <div class="field full">
                            <label>Service address</label>
                            <p class="muted" data-client-address-preview>Select a customer to fill the address automatically.</p>
                            <small class="muted">Filled from the customer's record; edit it here for a one-off location.</small>
                        </div>
                        ${addressFields({}, {})}
                        <div class="actions field full">
                            <button class="btn primary" type="submit">Request cleaning</button>
                        </div>
                    </form>
                </div>
            </div>
        </section>
    `;
}

/* Employee report ---------------------------------------------------------- */

function defaultReportRange() {
    const now = new Date();
    const pad = number => String(number).padStart(2, "0");
    const first = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`;
    return { inicio: state.report.inicio || first, fim: state.report.fim || todayKey() };
}

function renderReportView() {
    return html`
        <section class="section">
            ${renderReportFilters()}
            ${renderReportResult()}
        </section>
    `;
}

const REPORT_TITLES = {
    diarista: "Employee report",
    gestor: "Management report",
    cliente: "Customer report"
};

function renderReportFilters() {
    const range = defaultReportRange();
    const admin = isAdmin();
    const tipo = reportType();
    const gestor = tipo === "gestor";
    const cliente = tipo === "cliente";

    return html`
        <div class="panel no-print">
            <div class="panel-head">
                <h3>${REPORT_TITLES[tipo]}</h3>
                ${admin ? html`
                    <div class="group-toggle" role="group" aria-label="Report type">
                        <button class="${tipo === "diarista" ? "active" : ""}" data-report-type="diarista">Employee</button>
                        <button class="${gestor ? "active" : ""}" data-report-type="gestor">Management</button>
                        <button class="${cliente ? "active" : ""}" data-report-type="cliente">Customer</button>
                    </div>
                ` : ""}
            </div>
            <div class="panel-body">
                <form id="reportForm" class="form-grid">
                    ${cliente ? html`
                        <div class="field">
                            <label>Customer</label>
                            <select name="clienteId" required>
                                <option value="">Select</option>
                                ${sortedByLabel(state.data.clientes, item => item.usuario?.nome).map(item => `
                                    <option value="${item.id}" ${String(state.report.clienteId) === String(item.id) ? "selected" : ""}>${escapeHtml(item.usuario?.nome)}</option>
                                `).join("")}
                            </select>
                        </div>
                    ` : ""}
                    ${tipo === "diarista" && admin ? html`
                        <div class="field">
                            <label>Employee</label>
                            <select name="diaristaId" required>
                                <option value="">Select</option>
                                ${sortedByLabel(state.data.diaristas, personName).map(diarista => `
                                    <option value="${diarista.id}" ${String(state.report.diaristaId) === String(diarista.id) ? "selected" : ""}>${escapeHtml(personName(diarista))}</option>
                                `).join("")}
                            </select>
                        </div>
                        <div class="field">
                            <label>Employee share (%)</label>
                            <input name="percentual" type="number" min="0" max="100" step="0.01" required
                                value="${escapeHtml(state.report.percentual)}">
                        </div>
                    ` : ""}
                    <div class="field">
                        <label>From</label>
                        <input name="inicio" type="date" required value="${escapeHtml(range.inicio)}">
                    </div>
                    <div class="field">
                        <label>To</label>
                        <input name="fim" type="date" required value="${escapeHtml(range.fim)}">
                    </div>
                    ${tipo === "diarista" && admin ? html`
                        <div class="field">
                            <label>Fixed cost <span class="optional">(optional)</span></label>
                            <input name="custoFixo" type="number" min="0" step="0.01" placeholder="0.00"
                                value="${escapeHtml(state.report.custoFixo)}">
                            <small class="muted">A flat amount taken off the total, on top of the share.</small>
                        </div>
                        <div class="field">
                            <label>Fixed cost description</label>
                            <input name="descricaoCusto" maxlength="255" placeholder="Supplies, transportation, advance"
                                value="${escapeHtml(state.report.descricaoCusto)}">
                        </div>
                        <div class="field">
                            <label>Fixed credit <span class="optional">(optional)</span></label>
                            <input name="creditoFixo" type="number" min="0" step="0.01" placeholder="0.00"
                                value="${escapeHtml(state.report.creditoFixo)}">
                            <small class="muted">A flat amount added to the total, on top of the share.</small>
                        </div>
                        <div class="field">
                            <label>Fixed credit description</label>
                            <input name="descricaoCredito" maxlength="255" placeholder="Bonus, reimbursement, tip"
                                value="${escapeHtml(state.report.descricaoCredito)}">
                        </div>
                    ` : ""}
                    <div class="field full">
                        <label class="check-inline">
                            <input type="checkbox" name="incluirEnderecos" ${state.report.incluirEnderecos ? "checked" : ""}>
                            <span>Include service addresses</span>
                        </label>
                        <small class="muted">Turn it off for a shorter sheet that leaves customer addresses out.</small>
                    </div>
                    <div class="actions field full">
                        <button class="btn primary" type="submit">Generate report</button>
                        ${state.report.data ? html`
                            <button class="btn" type="button" data-print-report>Download PDF</button>
                        ` : ""}
                    </div>
                </form>
            </div>
        </div>
    `;
}

/** Only administrators choose the report; everyone else gets their own employee report. */
function reportType() {
    return isAdmin() ? state.report.tipo : "diarista";
}

function renderReportResult() {
    const report = state.report.data;
    if (!report) {
        return html`<div class="panel empty no-print">Choose a period and generate the report.</div>`;
    }
    if (state.report.geradoTipo === "gestor") return renderManagementReport(report);
    if (state.report.geradoTipo === "cliente") return renderCustomerReport(report);

    const employee = report.employee;
    const withAddress = report.incluirEnderecos;
    const deduction = Number(report.custoFixo || 0) > 0;
    const credit = Number(report.creditoFixo || 0) > 0;
    // Everything up to the amounts, so the footer label spans the descriptive columns.
    const labelSpan = withAddress ? 4 : 3;
    return html`
        <div class="panel report-sheet" id="reportSheet">
            <div class="report-header">
                <div>
                    <h3>Service report</h3>
                    <p class="muted">${escapeHtml(reportPeriodLabel(report))}</p>
                </div>
                <div class="report-brand">Stunning Cleaning</div>
            </div>

            <dl class="report-profile">
                <div><dt>Name</dt><dd>${escapeHtml(employee.nome)}</dd></div>
                <div><dt>Login</dt><dd>${escapeHtml(employee.login)}</dd></div>
                <div><dt>Phone</dt><dd>${orDashPhone(employee.telefone)}</dd></div>
                <div><dt>Document</dt><dd>${orDash(employee.documento)}</dd></div>
                <div><dt>Address</dt><dd>${orDash(employee.endereco)}</dd></div>
                <div><dt>Status</dt><dd>${employee.ativo ? "Active" : "Inactive"}</dd></div>
            </dl>

            <div class="table-wrap">
                ${report.itens.length ? html`
                    <table class="report-table">
                        <thead>
                            <tr>
                                <th>Date</th>
                                <th>Customer</th>
                                ${withAddress ? "<th>Address</th>" : ""}
                                <th>Service</th>
                                <th class="num">Service value</th>
                                <th class="num">Employee share (${escapeHtml(report.percentual)}%)</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${report.itens.map(item => html`
                                <tr>
                                    <td>${dateOnly(item.data)}</td>
                                    <td>${escapeHtml(item.cliente)}</td>
                                    ${withAddress ? `<td class="report-address">${orDash(item.endereco)}</td>` : ""}
                                    <td>${escapeHtml(item.servico)}</td>
                                    <td class="num">${money(item.valor)}</td>
                                    <td class="num">${money(item.repasse)}</td>
                                </tr>
                            `).join("")}
                        </tbody>
                        <tfoot>
                            <tr>
                                <th colspan="${labelSpan}">Total - ${report.quantidade} ${report.quantidade === 1 ? "service" : "services"}</th>
                                <th class="num">${money(report.totalBruto)}</th>
                                <th class="num">${money(report.totalRepasse)}</th>
                            </tr>
                            ${deduction ? html`
                                <tr class="report-deduction">
                                    <th colspan="${labelSpan + 1}">
                                        Fixed cost${report.descricaoCusto ? ` - ${escapeHtml(report.descricaoCusto)}` : ""}
                                    </th>
                                    <th class="num">-${money(report.custoFixo)}</th>
                                </tr>
                            ` : ""}
                            ${credit ? html`
                                <tr class="report-deduction">
                                    <th colspan="${labelSpan + 1}">
                                        Fixed credit${report.descricaoCredito ? ` - ${escapeHtml(report.descricaoCredito)}` : ""}
                                    </th>
                                    <th class="num">+${money(report.creditoFixo)}</th>
                                </tr>
                            ` : ""}
                            ${deduction || credit ? html`
                                <tr class="report-net">
                                    <th colspan="${labelSpan + 1}">Amount due to the employee</th>
                                    <th class="num">${money(report.totalLiquido)}</th>
                                </tr>
                            ` : ""}
                        </tfoot>
                    </table>
                ` : html`<div class="empty">No services in this period.</div>`}
            </div>

            <p class="report-footnote">Generated on ${dateTime(new Date().toISOString())}</p>
        </div>
    `;
}

/** Everything the team performed in the period, for whoever runs the company. */
function renderManagementReport(report) {
    const withAddress = report.incluirEnderecos;
    const labelSpan = withAddress ? 5 : 4;

    return html`
        <div class="panel report-sheet" id="reportSheet">
            <div class="report-header">
                <div>
                    <h3>Services performed</h3>
                    <p class="muted">${escapeHtml(periodLabel(report))}</p>
                </div>
                <div class="report-brand">Stunning Cleaning</div>
            </div>

            <dl class="report-profile">
                <div><dt>Services</dt><dd>${report.quantidade}</dd></div>
                <div><dt>Total billed</dt><dd>${money(report.total)}</dd></div>
                <div><dt>Employees</dt><dd>${report.porDiarista.length}</dd></div>
                <div><dt>Service types</dt><dd>${report.porServico.length}</dd></div>
            </dl>

            <div class="report-breakdowns">
                ${breakdownTable("By employee", "Employee", report.porDiarista)}
                ${breakdownTable("By service", "Service", report.porServico)}
            </div>

            <div class="table-wrap">
                ${report.itens.length ? html`
                    <table class="report-table">
                        <thead>
                            <tr>
                                <th>Date</th>
                                <th>Customer</th>
                                <th>Employee</th>
                                ${withAddress ? "<th>Address</th>" : ""}
                                <th>Service</th>
                                <th class="num">Value</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${report.itens.map(item => html`
                                <tr>
                                    <td>${dateOnly(item.data)}</td>
                                    <td>${escapeHtml(item.cliente)}</td>
                                    <td>${escapeHtml(item.diarista)}</td>
                                    ${withAddress ? `<td class="report-address">${orDash(item.endereco)}</td>` : ""}
                                    <td>${escapeHtml(item.servico)}</td>
                                    <td class="num">${money(item.valor)}</td>
                                </tr>
                            `).join("")}
                        </tbody>
                        <tfoot>
                            <tr>
                                <th colspan="${labelSpan}">Total - ${report.quantidade} ${report.quantidade === 1 ? "service" : "services"}</th>
                                <th class="num">${money(report.total)}</th>
                            </tr>
                        </tfoot>
                    </table>
                ` : html`<div class="empty">No services in this period.</div>`}
            </div>

            <p class="report-footnote">Generated on ${dateTime(new Date().toISOString())}</p>
        </div>
    `;
}

/** Every service one customer received in the period, and what it was billed. */
function renderCustomerReport(report) {
    const customer = report.customer;
    const withAddress = report.incluirEnderecos;
    // Everything up to the value, so the footer label spans the descriptive columns.
    const labelSpan = withAddress ? 5 : 4;

    return html`
        <div class="panel report-sheet" id="reportSheet">
            <div class="report-header">
                <div>
                    <h3>Customer report</h3>
                    <p class="muted">${escapeHtml(`${customer.nome || "Customer"} - ${periodLabel(report)}`)}</p>
                </div>
                <div class="report-brand">Stunning Cleaning</div>
            </div>

            <dl class="report-profile">
                <div><dt>Name</dt><dd>${orDash(customer.nome)}</dd></div>
                <div><dt>Email</dt><dd>${orDash(customer.email)}</dd></div>
                <div><dt>Phone</dt><dd>${orDashPhone(customer.telefone)}</dd></div>
                <div><dt>Address</dt><dd>${orDash(customer.endereco)}</dd></div>
                <div><dt>Recurrence</dt><dd>${orDash(RECURRENCE_LABELS[customer.recorrencia])}</dd></div>
                <div><dt>Total billed</dt><dd>${money(report.total)}</dd></div>
            </dl>

            <div class="report-breakdowns">
                ${breakdownTable("By service", "Service", report.porServico)}
                ${breakdownTable("By employee", "Employee", report.porDiarista)}
            </div>

            <div class="table-wrap">
                ${report.itens.length ? html`
                    <table class="report-table">
                        <thead>
                            <tr>
                                <th>Date</th>
                                <th>Employee</th>
                                ${withAddress ? "<th>Address</th>" : ""}
                                <th>Service</th>
                                <th>Status</th>
                                <th class="num">Value</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${report.itens.map(item => html`
                                <tr>
                                    <td>${dateOnly(item.data)}</td>
                                    <td>${escapeHtml(item.diarista)}</td>
                                    ${withAddress ? `<td class="report-address">${orDash(item.endereco)}</td>` : ""}
                                    <td>${escapeHtml(item.servico)}</td>
                                    <td>${escapeHtml(labels[item.status] || item.status)}</td>
                                    <td class="num">${money(item.valor)}</td>
                                </tr>
                            `).join("")}
                        </tbody>
                        <tfoot>
                            <tr>
                                <th colspan="${labelSpan}">Total - ${report.quantidade} ${report.quantidade === 1 ? "service" : "services"}</th>
                                <th class="num">${money(report.total)}</th>
                            </tr>
                        </tfoot>
                    </table>
                ` : html`<div class="empty">No services in this period.</div>`}
            </div>

            <p class="report-footnote">Generated on ${dateTime(new Date().toISOString())}</p>
        </div>
    `;
}

function breakdownTable(title, columnLabel, rows) {
    return html`
        <div class="report-breakdown">
            <h4>${escapeHtml(title)}</h4>
            ${rows.length ? html`
                <table class="report-table">
                    <thead>
                        <tr><th>${escapeHtml(columnLabel)}</th><th class="num">Services</th><th class="num">Total</th></tr>
                    </thead>
                    <tbody>
                        ${rows.map(row => html`
                            <tr>
                                <td>${escapeHtml(row.rotulo)}</td>
                                <td class="num">${row.quantidade}</td>
                                <td class="num">${money(row.total)}</td>
                            </tr>
                        `).join("")}
                    </tbody>
                </table>
            ` : html`<div class="empty">Nothing to break down.</div>`}
        </div>
    `;
}

function periodLabel(report) {
    const from = new Date(`${report.inicio}T00:00:00`).toLocaleDateString("en-US");
    const to = new Date(`${report.fim}T00:00:00`).toLocaleDateString("en-US");
    return `${from} to ${to}`;
}

function reportPeriodLabel(report) {
    return `${report.employee.nome} - ${periodLabel(report)}`;
}

async function submitReport(event) {
    event.preventDefault();
    const data = formData(event.target);
    const tipo = reportType();
    // An unchecked box sends nothing at all, so its absence is the answer.
    const incluirEnderecos = data.incluirEnderecos !== undefined;
    state.report = {
        ...state.report,
        diaristaId: data.diaristaId === undefined ? state.report.diaristaId : data.diaristaId,
        clienteId: data.clienteId === undefined ? state.report.clienteId : data.clienteId,
        inicio: data.inicio,
        fim: data.fim,
        percentual: data.percentual === undefined ? state.report.percentual : data.percentual,
        custoFixo: data.custoFixo === undefined ? state.report.custoFixo : data.custoFixo,
        descricaoCusto: data.descricaoCusto === undefined ? state.report.descricaoCusto : data.descricaoCusto,
        creditoFixo: data.creditoFixo === undefined ? state.report.creditoFixo : data.creditoFixo,
        descricaoCredito: data.descricaoCredito === undefined ? state.report.descricaoCredito : data.descricaoCredito,
        incluirEnderecos
    };

    const params = new URLSearchParams({ inicio: data.inicio, fim: data.fim });
    params.set("incluirEnderecos", String(incluirEnderecos));
    if (tipo === "cliente") {
        params.set("clienteId", data.clienteId || "");
    }
    if (tipo === "diarista") {
        if (data.diaristaId) params.set("diaristaId", data.diaristaId);
        if (data.percentual !== undefined) params.set("percentual", data.percentual);
        if (data.custoFixo) params.set("custoFixo", data.custoFixo);
        if (data.descricaoCusto) params.set("descricaoCusto", data.descricaoCusto);
        if (data.creditoFixo) params.set("creditoFixo", data.creditoFixo);
        if (data.descricaoCredito) params.set("descricaoCredito", data.descricaoCredito);
    }

    await perform(async () => {
        state.report.data = await api(`/api/relatorios/${tipo}?${params.toString()}`);
        state.report.geradoTipo = tipo;
    });
}

/** Hands the report to the browser's print dialog, where "Save as PDF" writes the file. */
function printReport() {
    const report = state.report.data;
    if (!report) return;
    const name = state.report.geradoTipo === "gestor"
        ? "services"
        : slug(state.report.geradoTipo === "cliente" ? report.customer.nome : report.employee.nome);
    const previousTitle = document.title;
    document.title = `report-${name}-${report.inicio}-to-${report.fim}`;
    window.addEventListener("afterprint", () => { document.title = previousTitle; }, { once: true });
    window.print();
}

function slug(value) {
    return String(value || "employee")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-zA-Z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .toLowerCase();
}

function renderAnalytics() {
    const analytics = state.analytics;
    if (!analytics) {
        return html`<section class="section"><div class="panel empty">Loading analytics...</div></section>`;
    }

    const resumo = analytics.resumo;
    const trend = resumo.variacaoMensal;
    return html`
        <section class="section analytics">
            <div class="kpi-grid">
                ${kpiCard("Bookings this month", resumo.agendamentosMes, `${trend >= 0 ? "+" : ""}${trend}% vs last month`, trend >= 0 ? "up" : "down")}
                ${kpiCard("Revenue this month", money(resumo.receitaMes), `${money(resumo.receitaTotal)} all time`)}
                ${kpiCard("Average ticket", money(resumo.ticketMedio), "Per billable booking")}
                ${kpiCard("Active customers", resumo.clientesAtivos, "Booked in the last 3 months")}
                ${kpiCard("Cancellation rate", `${resumo.taxaCancelamento}%`, `${resumo.totalAgendamentos} bookings total`, resumo.taxaCancelamento > 15 ? "down" : "")}
                ${kpiCard("Unassigned", resumo.semAtribuicao, "Waiting for an employee", resumo.semAtribuicao > 0 ? "down" : "up")}
            </div>

            <div class="chart-grid">
                <div class="panel chart-panel wide">
                    <div class="panel-head"><h3>Bookings per month</h3></div>
                    <div class="panel-body">
                        ${barChart(analytics.porMes.map(item => ({ label: item.rotulo, value: item.quantidade })))}
                    </div>
                </div>

                <div class="panel chart-panel wide">
                    <div class="panel-head"><h3>Revenue per month</h3></div>
                    <div class="panel-body">
                        ${areaChart(analytics.porMes.map(item => ({ label: item.rotulo, value: Number(item.receita) })))}
                    </div>
                </div>

                <div class="panel chart-panel">
                    <div class="panel-head"><h3>Status mix</h3></div>
                    <div class="panel-body">
                        ${donutChart(analytics.porStatus.map(item => ({ label: labels[item.rotulo] || item.rotulo, value: item.quantidade })))}
                    </div>
                </div>

                <div class="panel chart-panel">
                    <div class="panel-head"><h3>Demand by weekday</h3></div>
                    <div class="panel-body">
                        ${barChart(analytics.porDiaSemana.map(item => ({ label: item.rotulo, value: item.quantidade })), { height: 220 })}
                    </div>
                </div>

                <div class="panel chart-panel">
                    <div class="panel-head"><h3>Workload by employee</h3></div>
                    <div class="panel-body">
                        ${rankedBars(analytics.porDiarista.map(item => ({ label: item.rotulo, value: item.quantidade })), "jobs")}
                    </div>
                </div>

                <div class="panel chart-panel">
                    <div class="panel-head"><h3>Revenue by service</h3></div>
                    <div class="panel-body">
                        ${rankedBars(
                            analytics.porServico.map(item => ({ label: item.rotulo, value: Number(item.receita) })),
                            "",
                            value => money(value)
                        )}
                    </div>
                </div>

                <div class="panel chart-panel wide">
                    <div class="panel-head"><h3>Top customers</h3></div>
                    <div class="table-wrap">
                        ${analytics.topClientes.length ? html`
                            <table>
                                <thead><tr><th>Customer</th><th>Bookings</th><th>Revenue</th></tr></thead>
                                <tbody>
                                    ${analytics.topClientes.map(item => html`
                                        <tr>
                                            <td>${escapeHtml(item.rotulo)}</td>
                                            <td>${item.quantidade}</td>
                                            <td>${money(item.receita)}</td>
                                        </tr>
                                    `).join("")}
                                </tbody>
                            </table>
                        ` : html`<div class="empty">No bookings to analyze yet.</div>`}
                    </div>
                </div>
            </div>
        </section>
    `;
}

function kpiCard(label, value, hint, trend = "") {
    return html`
        <div class="kpi">
            <span class="kpi-label">${escapeHtml(label)}</span>
            <strong class="kpi-value">${escapeHtml(value)}</strong>
            <span class="kpi-hint ${trend}">${escapeHtml(hint)}</span>
        </div>
    `;
}

function barChart(series, options = {}) {
    const width = 640;
    const height = options.height || 260;
    const padLeft = 46;
    const padRight = 12;
    const padTop = 16;
    const padBottom = 34;
    const plotWidth = width - padLeft - padRight;
    const plotHeight = height - padTop - padBottom;
    const max = Math.max(1, ...series.map(item => item.value));
    const step = plotWidth / Math.max(series.length, 1);
    const barWidth = Math.min(40, step * 0.6);

    const gridLines = [0, 0.25, 0.5, 0.75, 1].map(ratio => {
        const y = padTop + plotHeight - plotHeight * ratio;
        return `
            <line class="chart-grid-line" x1="${padLeft}" y1="${y}" x2="${width - padRight}" y2="${y}"></line>
            <text class="chart-axis" x="${padLeft - 8}" y="${y + 4}" text-anchor="end">${Math.round(max * ratio)}</text>
        `;
    }).join("");

    const bars = series.map((item, index) => {
        const barHeight = (item.value / max) * plotHeight;
        const x = padLeft + step * index + (step - barWidth) / 2;
        const y = padTop + plotHeight - barHeight;
        return `
            <rect class="chart-bar" x="${x}" y="${y}" width="${barWidth}" height="${Math.max(barHeight, item.value ? 2 : 0)}" rx="4">
                <title>${escapeHtml(item.label)}: ${item.value}</title>
            </rect>
            <text class="chart-axis" x="${padLeft + step * index + step / 2}" y="${height - 12}" text-anchor="middle">${escapeHtml(item.label)}</text>
        `;
    }).join("");

    return `<svg class="chart" viewBox="0 0 ${width} ${height}" role="img">${gridLines}${bars}</svg>`;
}

function areaChart(series) {
    const width = 640;
    const height = 260;
    const padLeft = 58;
    const padRight = 12;
    const padTop = 16;
    const padBottom = 34;
    const plotWidth = width - padLeft - padRight;
    const plotHeight = height - padTop - padBottom;
    const max = Math.max(1, ...series.map(item => item.value));
    const step = series.length > 1 ? plotWidth / (series.length - 1) : 0;

    const points = series.map((item, index) => {
        const x = padLeft + step * index;
        const y = padTop + plotHeight - (item.value / max) * plotHeight;
        return { ...item, x, y };
    });

    const gridLines = [0, 0.25, 0.5, 0.75, 1].map(ratio => {
        const y = padTop + plotHeight - plotHeight * ratio;
        return `
            <line class="chart-grid-line" x1="${padLeft}" y1="${y}" x2="${width - padRight}" y2="${y}"></line>
            <text class="chart-axis" x="${padLeft - 8}" y="${y + 4}" text-anchor="end">${compactMoney(max * ratio)}</text>
        `;
    }).join("");

    const line = points.map((point, index) => `${index ? "L" : "M"}${point.x} ${point.y}`).join(" ");
    const area = points.length
        ? `${line} L${points[points.length - 1].x} ${padTop + plotHeight} L${points[0].x} ${padTop + plotHeight} Z`
        : "";

    const markers = points.map(point => `
        <circle class="chart-dot" cx="${point.x}" cy="${point.y}" r="3.5">
            <title>${escapeHtml(point.label)}: ${money(point.value)}</title>
        </circle>
        <text class="chart-axis" x="${point.x}" y="${height - 12}" text-anchor="middle">${escapeHtml(point.label)}</text>
    `).join("");

    return `
        <svg class="chart" viewBox="0 0 ${width} ${height}" role="img">
            ${gridLines}
            <path class="chart-area" d="${area}"></path>
            <path class="chart-line" d="${line}"></path>
            ${markers}
        </svg>
    `;
}

function donutChart(series) {
    const total = series.reduce((sum, item) => sum + item.value, 0);
    const radius = 62;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;

    const arcs = series.map((item, index) => {
        const fraction = total ? item.value / total : 0;
        const length = fraction * circumference;
        const circle = `
            <circle
                cx="90" cy="90" r="${radius}"
                fill="none"
                stroke="${chartColors[index % chartColors.length]}"
                stroke-width="28"
                stroke-dasharray="${length} ${circumference - length}"
                stroke-dashoffset="${-offset}"
                transform="rotate(-90 90 90)">
                <title>${escapeHtml(item.label)}: ${item.value}</title>
            </circle>
        `;
        offset += length;
        return circle;
    }).join("");

    const legend = series.map((item, index) => html`
        <li>
            <span class="legend-dot" style="background:${chartColors[index % chartColors.length]}"></span>
            <span class="legend-label">${escapeHtml(item.label)}</span>
            <strong>${item.value}</strong>
        </li>
    `).join("");

    return html`
        <div class="donut-wrap">
            <svg class="donut" viewBox="0 0 180 180" role="img">
                ${total ? arcs : `<circle cx="90" cy="90" r="${radius}" fill="none" stroke="var(--line)" stroke-width="28"></circle>`}
                <text class="donut-total" x="90" y="86" text-anchor="middle">${total}</text>
                <text class="donut-caption" x="90" y="104" text-anchor="middle">bookings</text>
            </svg>
            <ul class="chart-legend">${legend}</ul>
        </div>
    `;
}

function rankedBars(series, unit = "", format = value => value) {
    if (!series.length) return html`<div class="empty">No data yet.</div>`;
    const max = Math.max(1, ...series.map(item => item.value));

    return html`
        <ul class="ranked-bars">
            ${series.slice(0, 8).map((item, index) => html`
                <li>
                    <div class="ranked-head">
                        <span>${escapeHtml(item.label)}</span>
                        <strong>${escapeHtml(format(item.value))}${unit ? ` ${unit}` : ""}</strong>
                    </div>
                    <div class="ranked-track">
                        <div class="ranked-fill" style="width:${(item.value / max) * 100}%;background:${chartColors[index % chartColors.length]}"></div>
                    </div>
                </li>
            `).join("")}
        </ul>
    `;
}

function renderPessoaCrud(kind) {
    const isCliente = kind === "clientes";
    const visibleItems = isCliente && state.customerFilterId
        ? (state.data[kind] || []).filter(item => String(item.id) === String(state.customerFilterId))
        : state.data[kind];
    // Customers are looked up by name; employees still match on any of their details.
    const rows = filterRows(visibleItems, item => isCliente ? personName(item) : [
        personName(item),
        item.usuario?.email,
        item.telefone,
        item.documento,
        formatAddress(item.endereco)
    ].join(" "));
    const edit = state.editing?.kind === kind ? state.editing.item : null;

    return html`
        <section class="content-grid">
            <div class="panel">
                <div class="panel-head">
                    <h3>${isCliente ? "Customers" : "Employees"}</h3>
                    <input class="search" data-search value="${escapeHtml(state.search)}"
                        placeholder="${isCliente ? "Search by name" : "Search employees"}">
                </div>
                <div class="table-wrap">
                    ${rows.length ? html`
                        <table>
                            <thead>
                                <tr>
                                    <th>Name</th>
                                    ${isCliente ? "" : "<th>Login</th>"}
                                    <th>Phone</th>
                                    ${isCliente ? "<th>Address</th>" : ""}
                                    ${isCliente ? "<th>Notes</th>" : ""}
                                    ${isCliente ? "" : "<th>Document</th>"}
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${rows.map(item => html`
                                    <tr>
                                        <td>${escapeHtml(personName(item))}</td>
                                        ${isCliente ? "" : `<td>${item.usuario ? escapeHtml(item.usuario.email) : '<span class="muted">No login</span>'}</td>`}
                                        <td>${orDashPhone(item.telefone)}</td>
                                        ${isCliente ? `<td>${formatAddress(item.endereco)}</td>` : ""}
                                        ${isCliente ? `<td class="notes-cell" title="${escapeHtml(item.observacoes)}">${orDash(item.observacoes)}</td>` : ""}
                                        ${isCliente ? "" : `<td>${orDash(item.documento)}</td>`}
                                        <td>
                                            <div class="row-actions">
                                                <button class="btn" data-edit-kind="${kind}" data-edit-id="${item.id}">Edit</button>
                                                <button class="btn danger" data-delete-kind="${kind}" data-delete-id="${item.id}">Delete</button>
                                            </div>
                                        </td>
                                    </tr>
                                `).join("")}
                            </tbody>
                        </table>
                    ` : html`<div class="empty">No records found.</div>`}
                </div>
            </div>
            <div class="panel">
                <div class="panel-head">
                    <h3>${edit ? "Edit" : "New"} ${isCliente ? "customer" : "employee"}</h3>
                    ${edit ? `<button class="btn ghost" data-cancel-edit>Cancel</button>` : ""}
                </div>
                <div class="panel-body">
                    ${edit ? html`
                        <p class="editing-banner">
                            Editing <strong>${escapeHtml(personName(edit))}</strong> - saving updates this record.
                        </p>
                    ` : ""}
                    <form id="pessoaForm" data-kind="${kind}" class="form-grid" autocomplete="off">
                        <div class="field full">
                            <label>Name</label>
                            <input name="nome" required value="${escapeHtml(personName(edit))}">
                        </div>
                        ${phoneField("Phone", edit?.telefone, { optional: !isCliente })}
                        ${isCliente ? "" : html`
                            <div class="field full">
                                <label class="check-inline">
                                    <input type="checkbox" name="temLogin" data-has-login
                                        ${!edit || edit.usuario ? "checked" : ""}>
                                    <span>This employee signs in to the app</span>
                                </label>
                                <small class="muted">Leave it off for staff who only need to be scheduled and paid.</small>
                            </div>
                            <div class="field" data-login-field>
                                <label>Login</label>
                                <input name="login" autocomplete="off" value="${escapeHtml(edit?.usuario?.email)}">
                            </div>
                            <div class="field" data-login-field>
                                <label>Password</label>
                                <input name="senha" type="password" minlength="6" autocomplete="new-password"
                                    placeholder="${edit?.usuario ? "Leave blank to keep the current password" : ""}">
                            </div>
                            <div class="field full">
                                <label>Document <span class="optional">(optional)</span></label>
                                <input name="documento" value="${escapeHtml(edit?.documento)}">
                            </div>
                        `}
                        ${addressFields(edit?.endereco, { optional: !isCliente })}
                        ${isCliente ? html`
                            <div class="field full">
                                <label>Notes <span class="optional">(optional)</span></label>
                                <textarea name="observacoes" maxlength="1000"
                                    placeholder="Anything the team should know about this customer">${escapeHtml(edit?.observacoes)}</textarea>
                                <small class="muted">New bookings for this customer start with these notes.</small>
                            </div>
                        ` : ""}
                        <div class="actions field full">
                            <button class="btn primary" type="submit">
                                ${edit ? `Save changes to ${escapeHtml(personName(edit))}` : `Create ${isCliente ? "customer" : "employee"}`}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </section>
    `;
}

/* Service catalogue -------------------------------------------------------- */

function renderServicos() {
    const rows = filterRows(state.data.servicos, item => [item.nome, item.descricao].join(" "));
    const edit = state.editing?.kind === "servicos" ? state.editing.item : null;

    return html`
        <section class="content-grid">
            <div class="panel">
                <div class="panel-head">
                    <h3>Services offered</h3>
                    <input class="search" data-search placeholder="Search services" value="${escapeHtml(state.search)}">
                </div>
                <div class="table-wrap">
                    ${rows.length ? html`
                        <table>
                            <thead>
                                <tr>
                                    <th>Service</th>
                                    <th>Description</th>
                                    <th class="num">Price</th>
                                    <th>Status</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${rows.map(item => html`
                                    <tr>
                                        <td>${escapeHtml(item.nome)}</td>
                                        <td>${orDash(item.descricao)}</td>
                                        <td class="num">${money(item.valor)}</td>
                                        <td><span class="pill ${item.ativo ? "ok" : "danger"}">${item.ativo ? "Offered" : "Retired"}</span></td>
                                        <td>
                                            <div class="row-actions">
                                                <button class="btn" data-edit-kind="servicos" data-edit-id="${item.id}">Edit</button>
                                                <button class="btn danger" data-delete-kind="servicos" data-delete-id="${item.id}">Delete</button>
                                            </div>
                                        </td>
                                    </tr>
                                `).join("")}
                            </tbody>
                        </table>
                    ` : html`<div class="empty">No services registered yet.</div>`}
                </div>
            </div>
            <div class="panel">
                <div class="panel-head">
                    <h3>${edit ? "Edit" : "New"} service</h3>
                    ${edit ? `<button class="btn ghost" data-cancel-edit>Cancel</button>` : ""}
                </div>
                <div class="panel-body">
                    ${edit ? html`
                        <p class="editing-banner">
                            Editing <strong>${escapeHtml(edit.nome)}</strong> - saving updates this service.
                        </p>
                    ` : ""}
                    <form id="servicoForm" class="form-grid" autocomplete="off">
                        <div class="field full">
                            <label>Service name</label>
                            <input name="nome" required maxlength="255" value="${escapeHtml(edit?.nome)}"
                                placeholder="Standard cleaning">
                        </div>
                        <div class="field">
                            <label>Standard price</label>
                            <input name="valor" type="number" min="0" step="0.01" required
                                value="${escapeHtml(edit?.valor ?? "")}" placeholder="0.00">
                        </div>
                        <div class="field">
                            <label>Status</label>
                            <select name="ativo">
                                <option value="true" ${edit?.ativo === false ? "" : "selected"}>Offered</option>
                                <option value="false" ${edit?.ativo === false ? "selected" : ""}>Retired</option>
                            </select>
                        </div>
                        <div class="field full">
                            <label>Description <span class="optional">(optional)</span></label>
                            <textarea name="descricao" maxlength="500"
                                placeholder="What this service covers">${escapeHtml(edit?.descricao)}</textarea>
                        </div>
                        <div class="actions field full">
                            <button class="btn primary" type="submit">${edit ? "Save service" : "Create service"}</button>
                        </div>
                    </form>
                    <p class="muted small">
                        Bookings copy the name and price of the service picked, and keep their own copy:
                        changing a service here never rewrites bookings that already exist.
                    </p>
                </div>
            </div>
        </section>
    `;
}

/** Fills the service name and price of a booking form from the catalogue, still editable after. */
function wireServicoCatalogo(form) {
    const catalogo = form?.elements?.servicoCatalogoId;
    if (!catalogo) return;
    catalogo.addEventListener("change", () => {
        const servico = (state.data.servicos || []).find(item => String(item.id) === String(catalogo.value));
        if (!servico) return;
        if (form.elements.servico) form.elements.servico.value = servico.nome;
        if (form.elements.valor) form.elements.valor.value = Number(servico.valor ?? 0).toFixed(2);
    });
}

function servicoCatalogoField(selectedName = "") {
    // Administrators also load retired services for the catalogue screen; those are not on offer.
    const servicos = sortedByLabel((state.data.servicos || []).filter(item => item.ativo), item => item.nome);
    const chosen = servicos.find(item => item.nome === selectedName);
    return html`
        <div class="field">
            <label>Service catalogue</label>
            <select name="servicoCatalogoId">
                <option value="">Custom service</option>
                ${servicos.map(item => `
                    <option value="${item.id}" ${chosen && chosen.id === item.id ? "selected" : ""}>${escapeHtml(item.nome)} - ${escapeHtml(money(item.valor))}</option>
                `).join("")}
            </select>
            <small class="muted">Fills the name and price below, which stay editable for this booking.</small>
        </div>
    `;
}

function renderDiaristasReadOnly() {
    const rows = filterRows(state.data.diaristas, item => [
        personName(item),
        item.telefone,
        item.endereco?.city
    ].join(" "));
    return html`
        <section class="section">
            <div class="toolbar">
                <input class="search" data-search placeholder="Search employee" value="${escapeHtml(state.search)}">
            </div>
            <div class="panel">
                <div class="table-wrap">
                    ${rows.length ? html`
                        <table>
                            <thead><tr><th>Name</th><th>Phone</th><th>City</th><th>UF</th></tr></thead>
                            <tbody>
                                ${rows.map(item => html`
                                    <tr>
                                        <td>${escapeHtml(personName(item))}</td>
                                        <td>${orDashPhone(item.telefone)}</td>
                                        <td>${orDash(item.endereco?.city)}</td>
                                        <td>${orDash(item.endereco?.state)}</td>
                                    </tr>
                                `).join("")}
                            </tbody>
                        </table>
                    ` : html`<div class="empty">No employees found.</div>`}
                </div>
            </div>
        </section>
    `;
}

function renderUsuarios() {
    const systemUsers = (state.data.usuarios || []).filter(item => item.perfil !== "CLIENTE");
    const rows = filterRows(systemUsers, item => [
        item.nome,
        item.email,
        item.perfil,
        item.ativo ? "active" : "inactive"
    ].join(" "));
    const edit = state.editing?.kind === "usuarios" ? state.editing.item : null;

    return html`
        <section class="content-grid">
            <div class="panel">
                <div class="panel-head">
                    <h3>System users</h3>
                    <button class="btn danger" data-clean-logs>Clean log</button>
                    <input class="search" data-search placeholder="Search users" value="${escapeHtml(state.search)}">
                </div>
                <div class="table-wrap">
                    ${rows.length ? html`
                        <table>
                            <thead>
                                <tr>
                                    <th>Name</th>
                                    <th>Login</th>
                                    <th>Role</th>
                                    <th>Status</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${rows.map(item => html`
                                    <tr>
                                        <td>${escapeHtml(item.nome)}</td>
                                        <td>${escapeHtml(item.email)}</td>
                                        <td><span class="pill">${labels[item.perfil] || item.perfil}</span></td>
                                        <td><span class="pill ${item.ativo ? "ok" : "danger"}">${item.ativo ? "Active" : "Inactive"}</span></td>
                                        <td>
                                            <div class="row-actions">
                                                <button class="btn" data-edit-kind="usuarios" data-edit-id="${item.id}">Edit</button>
                                                <button class="btn" data-user-logs="${item.id}">Logs</button>
                                                <button class="btn danger" data-delete-kind="usuarios" data-delete-id="${item.id}">Delete</button>
                                            </div>
                                        </td>
                                    </tr>
                                `).join("")}
                            </tbody>
                        </table>
                    ` : html`<div class="empty">No users found.</div>`}
                </div>
            </div>
            <div class="panel">
                ${state.userLogs ? renderUserLogsPanel() : html`
                <div class="panel-head">
                    <h3>${edit ? "Edit" : "New"} user</h3>
                    ${edit ? `<button class="btn ghost" data-cancel-edit>Cancel</button>` : ""}
                </div>
                <div class="panel-body">
                    <form id="usuarioForm" class="form-grid" autocomplete="off">
                        <div class="field full">
                            <label>Name</label>
                            <input name="nome" required value="${escapeHtml(edit?.nome)}">
                        </div>
                        <div class="field full">
                            <label>Login</label>
                            <input name="login" required autocomplete="off" value="${escapeHtml(edit?.email)}">
                        </div>
                        <div class="field">
                            <label>Password</label>
                            <input name="senha" type="password" minlength="6" autocomplete="new-password" ${edit ? "" : "required"}>
                        </div>
                        <div class="field">
                            <label>Role</label>
                            <select name="perfil" required>
                                ${["ADMIN", "DIARISTA", "ASSISTENTE_VIRTUAL"].map(role => `
                                    <option value="${role}" ${edit?.perfil === role ? "selected" : ""}>${labels[role] || role}</option>
                                `).join("")}
                            </select>
                        </div>
                        <div class="field full">
                            <label>Status</label>
                            <select name="ativo">
                                <option value="true" ${edit?.ativo === false ? "" : "selected"}>Active</option>
                                <option value="false" ${edit?.ativo === false ? "selected" : ""}>Inactive</option>
                            </select>
                        </div>
                        <div class="actions field full">
                            <button class="btn primary" type="submit">${edit ? "Save user" : "Create user"}</button>
                        </div>
                    </form>
                </div>
                `}
            </div>
        </section>
    `;
}

function renderUserLogsPanel() {
    return html`
        <div class="panel-head">
            <h3>Access logs</h3>
            <button class="btn ghost" data-close-logs>Close</button>
        </div>
        <div class="panel-body">
            <div class="summary">
                <strong>${escapeHtml(state.userLogs.user?.nome)}</strong>
                <span>${escapeHtml(state.userLogs.user?.email)}</span>
            </div>
            <div class="table-wrap">
                ${state.userLogs.logs.length ? html`
                    <table>
                        <thead>
                            <tr><th>Date and time</th><th>Action</th></tr>
                        </thead>
                        <tbody>
                            ${state.userLogs.logs.map(log => html`
                                <tr>
                                    <td>${dateTime(log.dataHora)}</td>
                                    <td>${escapeHtml(log.acao)}</td>
                                </tr>
                            `).join("")}
                        </tbody>
                    </table>
                ` : html`<div class="empty">No logs found.</div>`}
            </div>
        </div>
    `;
}

/** A text box that filters its own list as you type; the chosen id travels in a hidden input. */
function comboField(name, label, items, getLabel, selectedValue = "") {
    const sorted = sortedByLabel(items, getLabel);
    const selected = sorted.find(item => String(item.id) === String(selectedValue));

    return html`
        <div class="field combo" data-combo>
            <label>${label}</label>
            <input type="text" class="combo-input" data-combo-input autocomplete="off"
                placeholder="Type to search" value="${escapeHtml(selected ? getLabel(selected) : "")}">
            <input type="hidden" name="${name}" data-combo-value value="${escapeHtml(selected ? selected.id : "")}">
            <ul class="combo-list hidden" data-combo-list>
                ${sorted.map(item => `
                    <li><button type="button" data-combo-option="${item.id}">${escapeHtml(getLabel(item))}</button></li>
                `).join("")}
            </ul>
        </div>
    `;
}

function sortedByLabel(items, getLabel) {
    return [...(items || [])].sort((a, b) =>
        String(getLabel(a) || "").localeCompare(String(getLabel(b) || ""), "en", { sensitivity: "base" }));
}

function selectField(name, label, items, getLabel, optional = false, selectedValue = "") {
    return html`
        <div class="field">
            <label>${label}</label>
            <select name="${name}" ${optional ? "" : "required"}>
                ${optional ? `<option value="">No ${label.toLowerCase()}</option>` : `<option value="">Select</option>`}
                ${sortedByLabel(items, getLabel).map(item => `
                    <option value="${item.id}" ${String(selectedValue) === String(item.id) ? "selected" : ""}>${escapeHtml(getLabel(item))}</option>
                `).join("")}
            </select>
        </div>
    `;
}

function addressFields(rawAddress, options = {}) {
    // A record with no address on file arrives as null, which a default parameter would not cover.
    const address = rawAddress || {};
    const readonly = options.readonly ? "readonly" : "";
    const required = options.optional ? "" : "required";
    const hint = options.optional ? ' <span class="optional">(optional)</span>' : "";
    return html`
        <div class="field full">
            <label>Street 1${hint}</label>
            <input name="street1" ${required} ${readonly} value="${escapeHtml(address.street1)}">
        </div>
        <div class="field full">
            <label>Street 2</label>
            <input name="street2" ${readonly} value="${escapeHtml(address.street2)}">
        </div>
        <div class="field">
            <label>City${hint}</label>
            <input name="city" ${required} ${readonly} value="${escapeHtml(address.city)}">
        </div>
        <div class="field">
            <label>State${hint}</label>
            <input name="state" maxlength="40" ${required} ${readonly} value="${escapeHtml(address.state)}">
        </div>
        <div class="field">
            <label>ZIP code${hint}</label>
            <input name="zipCode" maxlength="20" ${required} ${readonly} value="${escapeHtml(address.zipCode)}">
        </div>
        <div class="field">
            <label>Country</label>
            <input name="country" maxlength="80" ${readonly} value="${escapeHtml(address.country || "USA")}">
        </div>
    `;
}

function formatAddress(rawAddress) {
    const address = rawAddress || {};
    // ZIP code closes the address, as it does on a US envelope.
    return escapeHtml([
        address.street1,
        address.street2,
        address.city,
        address.state,
        address.country,
        address.zipCode
    ].filter(Boolean).join(", "));
}

function filterRows(rows, textFactory) {
    const term = state.search.trim().toLowerCase();
    if (!term) return rows || [];
    return (rows || []).filter(item => textFactory(item).toLowerCase().includes(term));
}

function renderToast() {
    if (!state.toast) return "";
    return `<div class="toast ${state.toast.error ? "error" : ""}">${escapeHtml(state.toast.message)}</div>`;
}

function renderDeleteBookingDialog() {
    const booking = state.deleteBookingDialog;
    if (!booking) return "";
    const seriesCount = booking.seriesCount ?? 1;

    return html`
        <div class="modal-backdrop" data-close-booking-delete>
            <section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="delete-booking-title">
                <h3 id="delete-booking-title">Delete booking</h3>
                <p>
                    ${booking.grupoAgendamentoId
                        ? `This booking is part of a series with ${seriesCount} remaining ${seriesCount === 1 ? "booking" : "bookings"}. What would you like to delete?`
                        : "This booking was not created with series information and can only be deleted individually."}
                </p>
                <div class="modal-actions">
                    <button class="btn" data-delete-booking-scope="one">Delete only this booking</button>
                    ${booking.grupoAgendamentoId ? html`
                        <button class="btn danger" data-delete-booking-scope="series">Delete all bookings in this series</button>
                    ` : ""}
                    <button class="btn ghost" data-close-booking-delete>Cancel</button>
                </div>
            </section>
        </div>
    `;
}

function renderNotesDialog() {
    const booking = state.notesDialog;
    if (!booking) return "";

    return html`
        <div class="modal-backdrop" data-close-notes>
            <section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="notes-title">
                <h3 id="notes-title">Notes</h3>
                <p class="modal-subtitle">
                    ${escapeHtml(booking.cliente?.usuario?.nome || "Booking")} - ${dateTime(booking.dataHora)}
                </p>
                <form id="notesForm" data-booking-id="${booking.id}">
                    <textarea name="observacoes" rows="6" maxlength="1000" placeholder="Write anything the team should know about this booking">${escapeHtml(booking.observacoes)}</textarea>
                    <div class="modal-actions">
                        <button class="btn primary" type="submit">Save notes</button>
                        <button class="btn ghost" type="button" data-close-notes>Cancel</button>
                    </div>
                </form>
            </section>
        </div>
    `;
}

function renderDayDialog() {
    const dialog = state.dayDialog;
    if (!dialog) return "";

    const dayItems = bookingsOnDay(visibleCalendarBookings(), dialog.key);
    const items = dialog.personId === null
        ? dayItems
        : groupDayByPerson(dayItems).find(person => person.id === dialog.personId)?.items || [];
    const heading = dialog.personId === null
        ? "All scheduled"
        : (groupDayByPerson(dayItems).find(person => person.id === dialog.personId)?.name || "Scheduled");
    const dayLabel = new Date(`${dialog.key}T00:00:00`)
        .toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });

    return html`
        <div class="modal-backdrop" data-close-day>
            <section class="modal-card wide-card" role="dialog" aria-modal="true" aria-labelledby="day-title">
                <h3 id="day-title">${escapeHtml(heading)}</h3>
                <p class="modal-subtitle">${escapeHtml(dayLabel)} - ${items.length} ${items.length === 1 ? "booking" : "bookings"}</p>
                <div class="day-list">
                    ${items.length ? items.map(renderDayBooking).join("") : html`<div class="empty">Nothing scheduled.</div>`}
                </div>
                <div class="modal-actions">
                    <button class="btn ghost" type="button" data-close-day>Close</button>
                </div>
            </section>
        </div>
    `;
}

function renderDayBooking(item) {
    return html`
        <article class="day-booking ${calendarStatusClass(item.status)}">
            <div class="day-booking-head">
                <strong>${timeOnly(item.dataHora)}</strong>
                <span class="pill ${statusClass(item.status)}">${labels[item.status] || item.status}</span>
            </div>
            <dl>
                <div><dt>Customer</dt><dd>${escapeHtml(item.cliente?.usuario?.nome || "-")}</dd></div>
                <div><dt>Phone</dt><dd>${orDashPhone(item.cliente?.telefone)}</dd></div>
                <div><dt>Employee</dt><dd>${escapeHtml(employeeName(item))}</dd></div>
                <div><dt>Service</dt><dd>${orDash(item.servico)}</dd></div>
                <div><dt>Price</dt><dd>${money(item.valor)}</dd></div>
                <div class="wide"><dt>Address</dt><dd>${formatAddress(item.endereco)}</dd></div>
                <div class="wide"><dt>Notes</dt><dd>${orDash(item.observacoes)}</dd></div>
            </dl>
            <div class="calendar-assign">
                <select data-calendar-diarista="${item.id}">
                    <option value="">Unassigned</option>
                    ${state.data.diaristas.map(diarista => `
                        <option value="${diarista.id}" ${String(item.diarista?.id) === String(diarista.id) ? "selected" : ""}>${escapeHtml(personName(diarista))}</option>
                    `).join("")}
                </select>
                <button class="btn" data-calendar-assign="${item.id}">Assign</button>
            </div>
            <div class="row-actions">
                ${isAdmin() ? html`<button class="btn" data-edit-booking="${item.id}">Edit</button>` : ""}
                <button class="btn ${item.observacoes ? "has-notes" : ""}" data-notes="${item.id}">Notes</button>
                <button class="btn danger" data-calendar-delete="${item.id}">Delete</button>
            </div>
        </article>
    `;
}

function renderEditBookingDialog() {
    const booking = state.editBookingDialog;
    if (!booking) return "";

    return html`
        <div class="modal-backdrop" data-close-edit-booking>
            <section class="modal-card wide-card" role="dialog" aria-modal="true" aria-labelledby="edit-booking-title">
                <h3 id="edit-booking-title">Edit booking</h3>
                <p class="modal-subtitle">${escapeHtml(booking.cliente?.usuario?.nome || "Booking")} - ${dateTime(booking.dataHora)}</p>
                <form id="editBookingForm" class="form-grid" data-booking-id="${booking.id}">
                    ${selectField("clienteId", "Customer", state.data.clientes, item => item.usuario?.nome, false, booking.cliente?.id)}
                    ${selectField("diaristaId", "Employee", state.data.diaristas, personName, true, booking.diarista?.id)}
                    ${servicoCatalogoField(booking.servico)}
                    <div class="field">
                        <label>Service</label>
                        <input name="servico" required maxlength="255" value="${escapeHtml(booking.servico)}">
                    </div>
                    <div class="field">
                        <label>Price</label>
                        <input name="valor" type="number" min="0" step="0.01" required value="${escapeHtml(booking.valor)}">
                    </div>
                    <div class="field full">
                        <label>Date and time</label>
                        ${dateTimePicker(dateInputValue(booking.dataHora))}
                        <small class="past-warning hidden" data-past-warning></small>
                    </div>
                    ${addressFields(booking.endereco, {})}
                    <div class="field full">
                        <label>Notes</label>
                        <textarea name="observacoes" maxlength="1000">${escapeHtml(booking.observacoes)}</textarea>
                    </div>
                    <div class="modal-actions field full">
                        <button class="btn primary" type="submit">Save booking</button>
                        <button class="btn ghost" type="button" data-close-edit-booking>Cancel</button>
                    </div>
                </form>
            </section>
        </div>
    `;
}

function visibleCalendarBookings() {
    return (state.data.agendamentos || []).filter(item =>
        (!state.calendarEmployeeFilter || String(item.diarista?.id || "") === String(state.calendarEmployeeFilter))
        && (!state.calendarCustomerFilter || String(item.cliente?.id) === String(state.calendarCustomerFilter))
    );
}

function openDayDialog(key, personId) {
    state.dayDialog = { key, personId };
    render();
}

function openEditBooking(id) {
    const booking = (state.data.agendamentos || []).find(item => String(item.id) === String(id));
    if (!booking) return;
    state.editBookingDialog = booking;
    render();
}

async function submitEditBooking(event) {
    event.preventDefault();
    const form = event.target;
    const id = form.dataset.bookingId;
    const booking = state.editBookingDialog;
    const data = formData(form);
    const payload = {
        clienteId: data.clienteId ? Number(data.clienteId) : null,
        diaristaId: data.diaristaId ? Number(data.diaristaId) : null,
        servico: data.servico,
        valor: Number(data.valor),
        endereco: addressPayload(data),
        dataHora: data.dataHora,
        observacoes: data.observacoes || null,
        grupoAgendamentoId: null,
        aplicarValorATodosDoCliente: false
    };

    // A price change is a decision about the customer, not just this booking, so it is asked.
    const priceChanged = booking && Number(data.valor) !== Number(booking.valor);
    if (priceChanged) {
        const clienteId = payload.clienteId ?? booking.cliente?.id;
        // Only the bookings on screen are loaded, so the customer's total comes from the server.
        let total;
        try {
            total = (await api(`/api/agendamentos/${id}/contagens?clienteId=${encodeURIComponent(clienteId)}`)).cliente;
        } catch (error) {
            setToast(error.message, true);
            return;
        }
        state.priceScopeDialog = {
            id,
            payload,
            customerName: (state.data.clientes || []).find(c => String(c.id) === String(clienteId))?.usuario?.nome
                || booking.cliente?.usuario?.nome || "this customer",
            total,
            oldValue: booking.valor,
            newValue: Number(data.valor)
        };
        render();
        return;
    }

    await saveEditedBooking(id, payload);
}

async function saveEditedBooking(id, payload) {
    await perform(async () => {
        const updated = await api(`/api/agendamentos/${id}`, { method: "PUT", body: JSON.stringify(payload) });
        state.editBookingDialog = null;
        state.priceScopeDialog = null;
        if (payload.aplicarValorATodosDoCliente) {
            const clienteId = String(updated.cliente?.id);
            state.data.agendamentos = (state.data.agendamentos || []).map(item =>
                String(item.cliente?.id) === clienteId ? { ...item, valor: updated.valor } : item);
        }
        upsertBookings([updated]);
        setToast(payload.aplicarValorATodosDoCliente ? "Price applied to every booking" : "Booking updated");
    });
}

function renderPriceScopeDialog() {
    const dialog = state.priceScopeDialog;
    if (!dialog) return "";
    const others = Math.max(dialog.total - 1, 0);

    return html`
        <div class="modal-backdrop" data-close-price-scope>
            <section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="price-scope-title">
                <h3 id="price-scope-title">Change the price</h3>
                <p class="modal-subtitle">
                    ${escapeHtml(dialog.customerName)}: ${money(dialog.oldValue)} to ${money(dialog.newValue)}
                </p>
                <p>Apply the new price to this booking only, or to every booking for this customer?</p>
                <div class="modal-actions">
                    <button class="btn primary" data-price-scope="one">This booking only</button>
                    <button class="btn" data-price-scope="all">
                        All bookings for this customer (${dialog.total})
                    </button>
                    <button class="btn ghost" type="button" data-close-price-scope>Cancel</button>
                </div>
                ${others ? html`
                    <p class="muted small">
                        Applying to all also reprices ${others} other ${others === 1 ? "booking" : "bookings"},
                        including any already in the past, which changes employee reports for those dates.
                    </p>
                ` : ""}
            </section>
        </div>
    `;
}

async function confirmPriceScope(scope) {
    const dialog = state.priceScopeDialog;
    if (!dialog) return;
    const payload = { ...dialog.payload, aplicarValorATodosDoCliente: scope === "all" };
    state.priceScopeDialog = null;
    await saveEditedBooking(dialog.id, payload);
}

function wireEvents() {
    document.querySelectorAll("[data-view]").forEach(button => {
        button.addEventListener("click", () => {
            state.view = button.dataset.view;
            state.editing = null;
            formDraft = null;
            state.search = "";
            state.customerFilterId = null;
            state.userLogs = null;
            render();
            if (state.view === "analytics" && !state.analytics) loadAnalytics();
        });
    });

    document.querySelector("[data-logout]")?.addEventListener("click", logout);
    document.querySelector("[data-reload]")?.addEventListener("click", () => {
        state.editing = null;
        state.search = "";
        formDraft = null;
        loadData();
    });
    document.querySelector("[data-refresh]")?.addEventListener("click", () => {
        state.analytics = null;
        loadData();
    });
    document.querySelectorAll("[data-calendar]").forEach(button => {
        button.addEventListener("click", () => changeCalendar(button.dataset.calendar));
    });
    document.querySelectorAll("[data-group-by]").forEach(button => {
        button.addEventListener("click", () => {
            state.calendarGroupBy = button.dataset.groupBy;
            state.calendarEmployeeFilter = "";
            state.calendarCustomerFilter = "";
            state.dayDialog = null;
            render();
        });
    });
    document.querySelectorAll("[data-day-person]").forEach(button => {
        button.addEventListener("click", () => openDayDialog(button.dataset.dayKey, button.dataset.dayPerson));
    });
    document.querySelectorAll("[data-day-all]").forEach(button => {
        button.addEventListener("click", () => openDayDialog(button.dataset.dayKey, null));
    });
    document.querySelectorAll("[data-close-day]").forEach(element => {
        element.addEventListener("click", event => {
            if (event.target !== element && element.classList.contains("modal-backdrop")) return;
            state.dayDialog = null;
            render();
        });
    });
    document.querySelectorAll("[data-edit-booking]").forEach(button => {
        button.addEventListener("click", () => openEditBooking(button.dataset.editBooking));
    });
    document.querySelectorAll("[data-close-edit-booking]").forEach(element => {
        element.addEventListener("click", event => {
            if (event.target !== element && element.classList.contains("modal-backdrop")) return;
            state.editBookingDialog = null;
            render();
        });
    });
    const editBookingForm = document.querySelector("#editBookingForm");
    editBookingForm?.addEventListener("submit", submitEditBooking);
    wireServicoCatalogo(editBookingForm);
    const editDate = editBookingForm?.querySelector('[name="dataHora"]');
    if (editDate) {
        const refresh = () => updatePastWarning(editBookingForm, isPastDateTime(editDate.value));
        editDate.addEventListener("input", refresh);
        refresh();
    }
    document.querySelectorAll("[data-price-scope]").forEach(button => {
        button.addEventListener("click", () => confirmPriceScope(button.dataset.priceScope));
    });
    document.querySelectorAll("[data-close-price-scope]").forEach(element => {
        element.addEventListener("click", event => {
            if (event.target !== element && element.classList.contains("modal-backdrop")) return;
            state.priceScopeDialog = null;
            render();
        });
    });
    document.querySelectorAll("[data-combo]").forEach(wireCombo);
    document.querySelectorAll("[data-datetime]").forEach(wireDateTimePicker);

    const loginToggle = document.querySelector("[data-has-login]");
    if (loginToggle) {
        const syncLoginFields = () => {
            document.querySelectorAll("[data-login-field]").forEach(field => {
                field.classList.toggle("hidden", !loginToggle.checked);
                const input = field.querySelector("input");
                if (input) input.required = loginToggle.checked && input.name === "login";
            });
        };
        loginToggle.addEventListener("change", syncLoginFields);
        syncLoginFields();
    }
    document.querySelectorAll("[data-phone]").forEach(input => {
        input.addEventListener("input", () => {
            const digits = input.value.replace(/[^0-9]/g, "").slice(0, 10);
            if (digits.length > 6) input.value = `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
            else if (digits.length > 3) input.value = `(${digits.slice(0, 3)}) ${digits.slice(3)}`;
            else if (digits.length > 0) input.value = `(${digits}`;
            else input.value = "";
        });
    });
    document.querySelectorAll("[data-calendar-assign]").forEach(button => {
        button.addEventListener("click", () => assignFromCalendar(button.dataset.calendarAssign));
    });
    document.querySelectorAll("[data-calendar-delete]").forEach(button => {
        button.addEventListener("click", () => deleteCalendarBooking(button.dataset.calendarDelete));
    });
    document.querySelectorAll("[data-delete-booking-scope]").forEach(button => {
        button.addEventListener("click", () => confirmCalendarBookingDelete(button.dataset.deleteBookingScope));
    });
    document.querySelectorAll("[data-close-booking-delete]").forEach(element => {
        element.addEventListener("click", event => {
            if (event.target !== element && element.classList.contains("modal-backdrop")) return;
            state.deleteBookingDialog = null;
            render();
        });
    });
    document.querySelectorAll("[data-notes]").forEach(button => {
        button.addEventListener("click", () => openNotes(button.dataset.notes));
    });
    document.querySelectorAll("[data-close-notes]").forEach(element => {
        element.addEventListener("click", event => {
            if (event.target !== element && element.classList.contains("modal-backdrop")) return;
            state.notesDialog = null;
            render();
        });
    });
    document.querySelector("#notesForm")?.addEventListener("submit", submitNotesDialog);
    document.querySelectorAll("[data-notes-form]").forEach(form => {
        form.addEventListener("submit", submitInlineNotes);
    });
    document.querySelectorAll("[data-customer-filter]").forEach(button => {
        button.addEventListener("click", () => filterCustomerFromSchedule(button.dataset.customerFilter));
    });
    document.querySelectorAll("[data-user-logs]").forEach(button => {
        button.addEventListener("click", () => openUserLogs(button.dataset.userLogs));
    });
    document.querySelector("[data-clean-logs]")?.addEventListener("click", cleanLogs);
    document.querySelector("[data-close-logs]")?.addEventListener("click", () => {
        state.userLogs = null;
        render();
    });
    document.querySelector("[data-search]")?.addEventListener("input", event => {
        state.search = event.target.value;
        state.customerFilterId = null;
        render();
    });

    document.querySelectorAll("[data-report-type]").forEach(button => {
        button.addEventListener("click", () => {
            if (state.report.tipo === button.dataset.reportType) return;
            state.report.tipo = button.dataset.reportType;
            // The sheet on screen belongs to the other report; it would only be misread here.
            state.report.data = null;
            state.report.geradoTipo = null;
            formDraft = null;
            render();
        });
    });
    document.querySelector("#reportForm")?.addEventListener("submit", submitReport);
    document.querySelector("[data-print-report]")?.addEventListener("click", printReport);
    document.querySelector("#loginForm")?.addEventListener("submit", submitLogin);
    document.querySelector("#agendamentoForm")?.addEventListener("submit", submitAgendamento);
    document.querySelector("#pessoaForm")?.addEventListener("submit", submitPessoa);
    document.querySelector("#usuarioForm")?.addEventListener("submit", submitUsuario);
    document.querySelector("#servicoForm")?.addEventListener("submit", submitServico);

    const agendamentoForm = document.querySelector("#agendamentoForm");
    wireServicoCatalogo(agendamentoForm);
    agendamentoForm?.querySelector('[name="dataHora"]')?.addEventListener("input", () => updateAgendamentoControls(agendamentoForm));
    agendamentoForm?.querySelector('[name="recorrencia"]')?.addEventListener("change", () => updateAgendamentoControls(agendamentoForm));
    agendamentoForm?.querySelector('[name="duracaoRecorrencia"]')?.addEventListener("change", () => updateAgendamentoControls(agendamentoForm));
    agendamentoForm?.querySelector('[name="clienteId"]')?.addEventListener("change", () => fillClienteAddress(agendamentoForm));
    if (agendamentoForm) {
        updateAgendamentoControls(agendamentoForm);
        fillClienteAddress(agendamentoForm);
    }

    document.querySelectorAll("[data-delete-booking]").forEach(button => {
        button.addEventListener("click", () => deleteItem("agendamentos", button.dataset.deleteBooking));
    });

    document.querySelectorAll("[data-edit-kind]").forEach(button => {
        button.addEventListener("click", () => startEdit(button.dataset.editKind, button.dataset.editId));
    });

    document.querySelectorAll("[data-delete-kind]").forEach(button => {
        button.addEventListener("click", () => deleteItem(button.dataset.deleteKind, button.dataset.deleteId));
    });

    document.querySelector("[data-cancel-edit]")?.addEventListener("click", () => {
        state.editing = null;
        formDraft = null;
        render();
    });

    restoreForms();
    document.querySelectorAll("[data-datetime]").forEach(syncDateTimePicker);
}

function wireCombo(combo) {
    const input = combo.querySelector("[data-combo-input]");
    const hidden = combo.querySelector("[data-combo-value]");
    const list = combo.querySelector("[data-combo-list]");
    if (!input || !hidden || !list) return;
    const options = Array.from(list.querySelectorAll("[data-combo-option]"));

    const filter = (term = input.value.trim().toLowerCase()) => {
        let visible = 0;
        options.forEach(option => {
            const match = option.textContent.toLowerCase().includes(term);
            option.parentElement.classList.toggle("hidden", !match);
            if (match) visible += 1;
        });
        list.classList.toggle("hidden", visible === 0);
    };

    const calendarFilter = combo.dataset.calendarFilter;

    input.addEventListener("focus", () => {
        if (calendarFilter) {
            // Show everyone again, with the current name selected so typing replaces it.
            input.select();
            filter("");
        } else {
            filter();
        }
    });
    input.addEventListener("input", () => {
        // Typing invalidates the previous pick until another option is chosen.
        hidden.value = "";
        filter();
    });
    input.addEventListener("blur", () => {
        window.setTimeout(() => list.classList.add("hidden"), 150);
        // Emptying the calendar filter box goes back to everyone.
        if (calendarFilter && !input.value.trim() && calendarFilterValue(calendarFilter)) {
            setCalendarFilter(calendarFilter, "");
        }
    });

    options.forEach(option => {
        // mousedown lands before the input's blur hides the list.
        option.addEventListener("mousedown", event => {
            event.preventDefault();
            hidden.value = option.dataset.comboOption;
            input.value = option.textContent.trim();
            list.classList.add("hidden");
            comboPicked(combo);
        });
    });
}

function calendarFilterValue(kind) {
    return kind === "employee" ? state.calendarEmployeeFilter : state.calendarCustomerFilter;
}

function setCalendarFilter(kind, value) {
    if (kind === "employee") state.calendarEmployeeFilter = value;
    else state.calendarCustomerFilter = value;
    render();
}

function comboPicked(combo) {
    if (combo.dataset.calendarFilter) {
        setCalendarFilter(combo.dataset.calendarFilter, combo.querySelector("[data-combo-value]").value);
        return;
    }
    const form = document.querySelector("#agendamentoForm");
    if (form && form.contains && form.contains(combo)) {
        fillClienteAddress(form);
    }
}

function updateAgendamentoControls(form) {
    const dataHora = form.elements.dataHora;
    const past = isPastDateTime(dataHora?.value);

    // A past date can only ever be a single booking, so the other options are taken away
    // rather than left to fail on save.
    const recorrenciaSelect = form.elements.recorrencia;
    if (recorrenciaSelect) {
        Array.from(recorrenciaSelect.options || []).forEach(option => {
            option.disabled = past && option.value !== "UNICO";
        });
        if (past) recorrenciaSelect.value = "UNICO";
    }
    updatePastWarning(form, past);

    const recorrencia = recorrenciaSelect?.value || "UNICO";
    const duracao = form.elements.duracaoRecorrencia?.value || "QUANTIDADE";
    const unico = recorrencia === "UNICO";
    // "Every 10 days" and "Same date every month" read the day straight off the chosen date,
    // so only the week-based series ask for a weekday.
    const usaDiaSemana = recorrencia in WEEKDAY_RECURRENCE_STEP;
    const quantidade = form.elements.quantidade;
    const duracaoRecorrencia = form.elements.duracaoRecorrencia;
    const diaSemana = form.elements.diaSemana;

    // The date and time stays visible for recurring bookings too: its time of day is what
    // every occurrence inherits. Hiding it is what used to pin them all to 08:00.
    if (dataHora) {
        setFieldVisible(dataHora, true);
        dataHora.disabled = false;
        dataHora.required = true;
    }
    const hint = form.querySelector("[data-datahora-hint]");
    if (hint) {
        hint.textContent = unico ? "" : recurrenceHint(recorrencia, dataHora?.value);
    }
    if (diaSemana) {
        setFieldVisible(diaSemana, usaDiaSemana);
        diaSemana.disabled = !usaDiaSemana;
    }
    if (duracaoRecorrencia) {
        setFieldVisible(duracaoRecorrencia, !unico);
        duracaoRecorrencia.disabled = unico;
    }
    if (quantidade) {
        setFieldVisible(quantidade, !unico);
        quantidade.disabled = unico || duracao === "INDEFINIDA";
        quantidade.required = !unico && duracao !== "INDEFINIDA";
    }
}

function recurrenceHint(recorrencia, value) {
    if (recorrencia === "A_CADA_10_DIAS") {
        return "Starts on this date and repeats every 10 days, at this time of day.";
    }
    if (recorrencia !== "MENSAL_DIA") {
        return "First occurrence on or after this date, at this time of day.";
    }
    const day = new Date(value).getDate();
    if (Number.isNaN(day)) {
        return "Repeats on this day of every month, at this time of day.";
    }
    const suffix = day > 28
        ? " Months without that many days use their last day."
        : "";
    return `Repeats on day ${day} of every month, at this time of day.${suffix}`;
}

function updatePastWarning(form, past) {
    const warning = form.querySelector("[data-past-warning]");
    if (!warning) return;
    warning.textContent = past ? PAST_DATE_WARNING : "";
    warning.classList.toggle("hidden", !past);
}

function setFieldVisible(control, visible) {
    control.closest(".field")?.classList.toggle("hidden", !visible);
}

function fillClienteAddress(form) {
    const clienteId = form.elements.clienteId?.value;
    if (!clienteId) return;
    const cliente = selectedCliente(clienteId);
    fillClienteNotes(form, cliente);
    const endereco = cliente?.endereco || {};
    ADDRESS_FIELDS.forEach(name => {
        if (form.elements[name]) form.elements[name].value = endereco[name] || "";
    });
    if (form.elements.country && !form.elements.country.value) form.elements.country.value = "USA";
    const preview = form.querySelector("[data-client-address-preview]");
    if (preview) preview.textContent = formatAddress(endereco) || "Customer has no address on file.";
}

/**
 * A booking starts from the customer's standing notes. Anything the user typed themselves is kept;
 * only the previous customer's seeded text is replaced when the customer changes.
 */
function fillClienteNotes(form, cliente) {
    const field = form.elements.observacoes;
    if (!field) return;
    const notes = cliente?.observacoes || "";
    const current = field.value || "";
    if (current === "" || current === seededCustomerNotes) {
        field.value = notes;
    }
    seededCustomerNotes = notes;
}

function changeCalendar(direction) {
    const current = new Date(`${state.calendarDate}T00:00:00`);
    if (direction === "today") {
        state.calendarDate = todayKey();
    } else {
        current.setMonth(current.getMonth() + (direction === "next" ? 1 : -1));
        const pad = number => String(number).padStart(2, "0");
        state.calendarDate = `${current.getFullYear()}-${pad(current.getMonth() + 1)}-${pad(current.getDate())}`;
    }
    render();
    if (state.auth && bookingsPath() !== state.bookingsPath) loadBookings();
}

async function submitLogin(event) {
    event.preventDefault();
    const data = formData(event.target);
    await perform(async () => {
        const auth = await api("/auth/login", {
            method: "POST",
            public: true,
            body: JSON.stringify({ login: data.login, senha: data.senha })
        });
        saveAuth(auth);
        await loadData();
        setToast("Welcome, " + auth.nome);
    });
}

async function submitAgendamento(event) {
    event.preventDefault();
    const data = formData(event.target);
    // The customer travels in a hidden input, which browsers do not validate for us.
    if (event.target.querySelector("[data-combo-value]") && !data.clienteId) {
        setToast("Pick a customer from the list", true);
        return;
    }
    const grupoAgendamentoId = createBookingGroupId();
    const basePayload = {
        clienteId: data.clienteId ? Number(data.clienteId) : null,
        diaristaId: data.diaristaId ? Number(data.diaristaId) : null,
        servico: data.servico,
        valor: Number(data.valor),
        endereco: addressPayload(data),
        dataHora: data.dataHora,
        observacoes: data.observacoes || null,
        grupoAgendamentoId,
        recorrencia: data.recorrencia || "UNICO"
    };
    const datas = recurrenceDates(data);

    await perform(async () => {
        const created = [];
        try {
            for (const dataHora of datas) {
                created.push(await api("/api/agendamentos", {
                    method: "POST",
                    body: JSON.stringify({ ...basePayload, dataHora })
                }));
            }
        } finally {
            // Whatever was saved before a failure is real and belongs on screen.
            upsertBookings(created);
        }
        state.view = "agenda";
        setToast(datas.length === 1 ? "Cleaning requested" : `${datas.length} cleanings scheduled`);
    });
}

function createBookingGroupId() {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, character => {
        const random = Math.floor(Math.random() * 16);
        const value = character === "x" ? random : (random & 0x3) | 0x8;
        return value.toString(16);
    });
}

function recurrenceDates(data) {
    const type = data.recorrencia || "UNICO";
    const amount = data.duracaoRecorrencia === "INDEFINIDA"
        ? 104
        : Math.max(1, Math.min(Number(data.quantidade || 1), 104));
    const base = new Date(data.dataHora);
    if (Number.isNaN(base.getTime())) {
        throw new Error("Invalid date and time");
    }
    if (type === "UNICO") return [data.dataHora];

    // The same date each month, taken from the date picked. Months too short for it
    // fall back to their last day rather than being skipped.
    if (type === "MENSAL_DIA") {
        return monthlyDayDates(base, amount);
    }

    // Every 10 days has no weekday of its own: it starts on the date picked.
    if (type === "A_CADA_10_DIAS") {
        return steppedDates(base, 10, amount);
    }

    const stepDays = WEEKDAY_RECURRENCE_STEP[type];
    if (!stepDays) {
        throw new Error("Unknown recurrence");
    }
    // Every occurrence keeps the time of day the user picked.
    const first = firstRecurringDate(base, Number(data.diaSemana ?? base.getDay()));
    return steppedDates(first, stepDays, amount);
}

function steppedDates(first, stepDays, amount) {
    return Array.from({ length: amount }, (_, index) => {
        const current = new Date(first);
        current.setDate(first.getDate() + index * stepDays);
        return toLocalDateTimeInput(current);
    });
}

function monthlyDayDates(base, amount) {
    const day = base.getDate();
    const hour = base.getHours();
    const minute = base.getMinutes();
    const dates = [];
    let month = base.getMonth();
    let year = base.getFullYear();

    while (dates.length < amount) {
        const current = new Date(year, month, Math.min(day, lastDayOfMonth(year, month)), hour, minute);
        if (current >= base) {
            dates.push(toLocalDateTimeInput(current));
        }
        month += 1;
        if (month > 11) {
            month = 0;
            year += 1;
        }
    }
    return dates;
}

function lastDayOfMonth(year, month) {
    return new Date(year, month + 1, 0).getDate();
}

/** First matching weekday on or after the chosen start, keeping its time of day. */
function firstRecurringDate(base, weekDay) {
    const current = new Date(base);
    const daysUntil = (weekDay - current.getDay() + 7) % 7;
    current.setDate(current.getDate() + daysUntil);
    if (current <= new Date()) current.setDate(current.getDate() + 7);
    return current;
}

const QUARTER_HOURS = ["00", "15", "30", "45"];

/**
 * Date, hour and minute as separate controls instead of a datetime-local input: the browser's
 * native time wheel spins round endlessly and offers every minute. Plain selects stop at both ends
 * and offer quarter hours only. The composed value travels in a hidden "dataHora" input, so the
 * form reads exactly as it did before.
 */
function dateTimePicker(value = "") {
    const [date = "", time = ""] = String(value || "").slice(0, 16).split("T");
    const [hour = "", minute = ""] = time.split(":");
    const minutes = [...QUARTER_HOURS];
    // A booking saved off the quarter hour keeps its minute rather than being moved on edit.
    if (minute && !minutes.includes(minute)) minutes.push(minute);
    minutes.sort();
    const hours = Array.from({ length: 24 }, (_, index) => String(index).padStart(2, "0"));
    const selectedMinute = minute || "00";

    return html`
        <div class="datetime-picker" data-datetime>
            <input type="hidden" name="dataHora" data-datetime-value
                value="${date && hour ? escapeHtml(`${date}T${hour}:${selectedMinute}`) : ""}">
            <input type="date" data-datetime-date required aria-label="Date" value="${escapeHtml(date)}">
            <select data-datetime-hour required aria-label="Hour">
                <option value="">Hour</option>
                ${hours.map(item => `<option value="${item}" ${item === hour ? "selected" : ""}>${hourLabel(item)}</option>`).join("")}
            </select>
            <select data-datetime-minute required aria-label="Minutes">
                ${minutes.map(item => `<option value="${item}" ${item === selectedMinute ? "selected" : ""}>:${item}</option>`).join("")}
            </select>
        </div>
    `;
}

function hourLabel(hour) {
    const value = Number(hour);
    const suffix = value < 12 ? "AM" : "PM";
    return `${value % 12 === 0 ? 12 : value % 12} ${suffix}`;
}

function wireDateTimePicker(picker) {
    const hidden = picker.querySelector("[data-datetime-value]");
    const date = picker.querySelector("[data-datetime-date]");
    const hour = picker.querySelector("[data-datetime-hour]");
    const minute = picker.querySelector("[data-datetime-minute]");
    if (!hidden || !date || !hour || !minute) return;

    const compose = () => {
        hidden.value = date.value && hour.value && minute.value
            ? `${date.value}T${hour.value}:${minute.value}`
            : "";
        // Whoever listened to the old datetime-local input keeps working unchanged.
        hidden.dispatchEvent(new Event("input", { bubbles: true }));
    };
    date.addEventListener("input", compose);
    date.addEventListener("change", compose);
    hour.addEventListener("change", compose);
    minute.addEventListener("change", compose);
}

/** A restored draft only fills the hidden value, so the visible controls are set from it. */
function syncDateTimePicker(picker) {
    const hidden = picker.querySelector("[data-datetime-value]");
    if (!hidden?.value) return;
    const [date = "", time = ""] = hidden.value.split("T");
    const [hour = "", minute = ""] = time.split(":");
    picker.querySelector("[data-datetime-date]").value = date;
    picker.querySelector("[data-datetime-hour]").value = hour;
    picker.querySelector("[data-datetime-minute]").value = minute;
}

function toLocalDateTimeInput(date) {
    const pad = value => String(value).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

async function assignFromCalendar(id) {
    const select = document.querySelector(`[data-calendar-diarista="${id}"]`);
    const diaristaId = select?.value ? Number(select.value) : null;

    await perform(async () => {
        upsertBookings([await api(`/api/agendamentos/${id}/diarista`, {
            method: "PATCH",
            body: JSON.stringify({ diaristaId })
        })]);
        setToast(diaristaId ? "Employee assigned" : "Employee removed");
    });
}

async function deleteCalendarBooking(id) {
    const booking = state.data.agendamentos.find(item => String(item.id) === String(id));
    if (!booking) return;
    // A series runs past the period on screen, so its size comes from the server.
    let seriesCount = 1;
    if (booking.grupoAgendamentoId) {
        try {
            seriesCount = (await api(`/api/agendamentos/${id}/contagens`)).serie;
        } catch (error) {
            setToast(error.message, true);
            return;
        }
    }
    state.deleteBookingDialog = { ...booking, seriesCount };
    render();
}

async function confirmCalendarBookingDelete(scope) {
    const booking = state.deleteBookingDialog;
    if (!booking) return;
    const deleteSeries = scope === "series";
    state.deleteBookingDialog = null;

    await perform(async () => {
        await api(`/api/agendamentos/${booking.id}${deleteSeries ? "/series" : ""}`, { method: "DELETE" });
        // Mirrors the server: a series delete takes the group's bookings of the same customer.
        removeBookings(deleteSeries && booking.grupoAgendamentoId
            ? item => item.grupoAgendamentoId === booking.grupoAgendamentoId
                && String(item.cliente?.id) === String(booking.cliente?.id)
            : item => String(item.id) === String(booking.id));
        setToast(deleteSeries ? "Booking series deleted" : "Booking deleted");
    });
}

function openNotes(id) {
    const booking = state.data.agendamentos.find(item => String(item.id) === String(id));
    if (!booking) return;
    state.notesDialog = booking;
    render();
}

async function submitNotesDialog(event) {
    event.preventDefault();
    const id = event.target.dataset.bookingId;
    const observacoes = event.target.elements.observacoes.value;
    state.notesDialog = null;
    await saveNotes(id, observacoes);
}

async function submitInlineNotes(event) {
    event.preventDefault();
    const id = event.currentTarget.dataset.notesForm;
    const observacoes = event.currentTarget.elements.observacoes.value;
    await saveNotes(id, observacoes);
}

async function saveNotes(id, observacoes) {
    await perform(async () => {
        upsertBookings([await api(`/api/agendamentos/${id}/observacoes`, {
            method: "PATCH",
            body: JSON.stringify({ observacoes })
        })]);
        setToast("Notes saved");
    });
}

function filterCustomerFromSchedule(clienteId) {
    if (!isAdmin()) return;
    const cliente = selectedCliente(clienteId);
    if (!cliente) return;
    state.view = "clientes";
    state.editing = null;
    state.customerFilterId = cliente.id;
    state.search = cliente.usuario?.nome || "";
    render();
}

async function submitPessoa(event) {
    event.preventDefault();
    const kind = event.target.dataset.kind;
    const data = formData(event.target);
    const payload = {
        nome: data.nome,
        email: data.email,
        telefone: data.telefone,
        endereco: addressPayload(data)
    };
    if (kind === "clientes") {
        payload.observacoes = data.observacoes || null;
    }
    if (kind === "diaristas") {
        // No login means no user account at all, so the fields are not sent.
        const hasLogin = data.temLogin === "on";
        payload.login = hasLogin ? data.login : null;
        payload.senha = hasLogin ? (data.senha || null) : null;
        payload.documento = data.documento || null;
        payload.telefone = data.telefone || null;
        payload.endereco = optionalAddressPayload(data);
    }

    await perform(async () => {
        const editId = state.editing?.kind === kind ? state.editing.item.id : null;
        await api(`/api/${kind}${editId ? "/" + editId : ""}`, {
            method: editId ? "PUT" : "POST",
            body: JSON.stringify(payload)
        });
        state.editing = null;
        await loadData();
        setToast("Record saved");
    });
}

async function submitServico(event) {
    event.preventDefault();
    const data = formData(event.target);
    const payload = {
        nome: data.nome,
        descricao: data.descricao || null,
        valor: Number(data.valor),
        ativo: data.ativo === "true"
    };

    await perform(async () => {
        const editId = state.editing?.kind === "servicos" ? state.editing.item.id : null;
        await api(`/api/servicos${editId ? "/" + editId : ""}`, {
            method: editId ? "PUT" : "POST",
            body: JSON.stringify(payload)
        });
        state.editing = null;
        await loadData();
        setToast("Service saved");
    });
}

async function submitUsuario(event) {
    event.preventDefault();
    const data = formData(event.target);
    const payload = {
        nome: data.nome,
        login: data.login,
        senha: data.senha || null,
        perfil: data.perfil,
        ativo: data.ativo === "true"
    };

    await perform(async () => {
        const editId = state.editing?.kind === "usuarios" ? state.editing.item.id : null;
        await api(`/api/usuarios${editId ? "/" + editId : ""}`, {
            method: editId ? "PUT" : "POST",
            body: JSON.stringify(payload)
        });
        state.editing = null;
        await loadData();
        setToast("User saved");
    });
}

async function deleteItem(kind, id) {
    const labelsByKind = {
        agendamentos: "booking",
        clientes: "customer",
        diaristas: "employee",
        usuarios: "user",
        servicos: "service"
    };
    if (!window.confirm(`Delete this ${labelsByKind[kind] || "record"}?`)) return;

    await perform(async () => {
        await api(`/api/${kind}/${id}`, { method: "DELETE" });
        state.editing = null;
        if (kind === "agendamentos") removeBookings(item => String(item.id) === String(id));
        else await loadData();
        setToast("Record deleted");
    });
}

function startEdit(kind, id) {
    const item = (state.data[kind] || []).find(current => String(current.id) === String(id));
    state.editing = item ? { kind, item } : null;
    state.userLogs = null;
    render();
}

async function openUserLogs(id) {
    const user = (state.data.usuarios || []).find(item => String(item.id) === String(id));
    state.editing = null;
    await perform(async () => {
        const logs = await api(`/api/usuarios/logs/${id}`);
        state.userLogs = { user, logs };
    });
}

async function cleanLogs() {
    if (!window.confirm("Delete ALL access logs for every user? This cannot be undone.")) return;

    await perform(async () => {
        await api("/api/usuarios/logs", { method: "DELETE" });
        state.userLogs = null;
        setToast("Logs cleaned");
    });
}

async function perform(action) {
    formDraft = captureForms();
    try {
        state.loading = true;
        render();
        await action();
        formDraft = null;
    } catch (error) {
        setToast(error.message, true);
    } finally {
        state.loading = false;
        render();
    }
}

bootstrap();

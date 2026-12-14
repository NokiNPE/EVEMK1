// ============================================
// PERSONAL AI — MEMORY CORE
// VERSION 0.2
// Storage: IndexedDB
// ============================================

const DB_NAME = "PersonalAI";
const DB_VERSION = 1;

let db;
let currentSection = "chat";

// ============================================
// DATABASE INITIALIZATION
// ============================================

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error("IndexedDB unavailable."));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = event => {
      const database = event.target.result;

      if (!database.objectStoreNames.contains("memories")) {
        const store = database.createObjectStore(
          "memories",
          { keyPath: "id", autoIncrement: true }
        );

        store.createIndex("category", "category");
        store.createIndex("created", "created");
      }

      if (!database.objectStoreNames.contains("files")) {
        database.createObjectStore(
          "files",
          { keyPath: "id", autoIncrement: true }
        );
      }

      if (!database.objectStoreNames.contains("projects")) {
        database.createObjectStore(
          "projects",
          { keyPath: "id", autoIncrement: true }
        );
      }

      if (!database.objectStoreNames.contains("activity")) {
        database.createObjectStore(
          "activity",
          { keyPath: "id", autoIncrement: true }
        );
      }
    };

    request.onsuccess = () => {
      db = request.result;
      resolve(db);
    };

    request.onerror = () => reject(request.error);
  });
}

// ============================================
// DATABASE HELPERS
// ============================================

function saveRecord(storeName, record) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, "readwrite");
    const request = transaction.objectStore(storeName).put(record);

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function getAllRecords(storeName) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, "readonly");
    const request = transaction.objectStore(storeName).getAll();

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function deleteRecord(storeName, id) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, "readwrite");
    const request = transaction.objectStore(storeName).delete(id);

    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

// ============================================
// SAFE HTML DISPLAY
// ============================================

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

// ============================================
// ACTIVITY TRACKING
// ============================================

async function logActivity(message) {
  try {
    await saveRecord("activity", {
      message,
      created: new Date().toISOString()
    });
  } catch (error) {
    console.error("Activity error:", error);
  }
}

// ============================================
// MEMORY CREATION
// ============================================

async function addMemory(title, content, category) {
  if (!title.trim() || !content.trim()) {
    alert("Please enter a title and some information.");
    return;
  }

  await saveRecord("memories", {
    title: title.trim(),
    content: content.trim(),
    category,
    created: new Date().toISOString(),
    updated: new Date().toISOString()
  });

  await logActivity("Created memory: " + title);

  await showVault();
}

// ============================================
// MEMORY SEARCH
// ============================================


// ============================================
// UNIFIED KNOWLEDGE SEARCH
// VERSION 0.3
// ============================================

async function searchKnowledge(query = "") {
  const term = query.toLowerCase().trim();

  const [memories, files] = await Promise.all([
    getAllRecords("memories"),
    getAllRecords("files")
  ]);

  if (!term) {
    return {
      memories,
      files
    };
  }

  function scoreText(text) {
    const value = String(text || "").toLowerCase();

    if (!value.includes(term)) return 0;
    if (value === term) return 100;
    if (value.startsWith(term)) return 75;

    return 25;
  }

  const rankedMemories = memories
    .map(memory => ({
      ...memory,
      searchScore:
        scoreText(memory.title) * 3 +
        scoreText(memory.category) * 2 +
        scoreText(memory.content)
    }))
    .filter(memory => memory.searchScore > 0)
    .sort((a, b) => b.searchScore - a.searchScore);

  const rankedFiles = files
    .map(file => ({
      ...file,
      searchScore:
        scoreText(file.name) * 3 +
        scoreText(file.content)
    }))
    .filter(file => file.searchScore > 0)
    .sort((a, b) => b.searchScore - a.searchScore);

  return {
    memories: rankedMemories,
    files: rankedFiles
  };
}


// ============================================
// MEMORY EDITING
// ============================================

async function editMemory(id) {
  const memories = await getAllRecords("memories");
  const memory = memories.find(item => item.id === id);

  if (!memory) return;

  const title = prompt("Edit memory title:", memory.title);
  if (title === null) return;

  const content = prompt("Edit memory content:", memory.content);
  if (content === null) return;

  const updated = {
    ...memory,
    title: title.trim(),
    content: content.trim(),
    updated: new Date().toISOString()
  };

  if (!updated.title || !updated.content) {
    alert("Title and content cannot be empty.");
    return;
  }

  await saveRecord("memories", updated);
  await logActivity("Updated memory: " + updated.title);

  await showVault();
}

// ============================================
// MEMORY DELETION
// ============================================

async function removeMemory(id) {
  if (!confirm("Permanently delete this memory?")) return;

  await deleteRecord("memories", id);
  await logActivity("Deleted memory #" + id);

  await showVault();
}

// ============================================
// IMPORT TEXT DOCUMENTS
// ============================================

async function importDocument(file) {
  if (!file) return;

  const extension = file.name.split(".").pop().toLowerCase();

  if (!["txt", "md", "csv", "json"].includes(extension)) {
    alert("Import TXT, MD, CSV or JSON files only.");
    return;
  }

  if (file.size > 2 * 1024 * 1024) {
    alert("Please keep documents under 2 MB for now.");
    return;
  }

  const content = await file.text();

  await saveRecord("files", {
    name: file.name,
    type: file.type || "text/plain",
    size: file.size,
    content,
    created: new Date().toISOString()
  });

  await logActivity("Imported document: " + file.name);

  await showVault();
}

// ============================================
// VAULT INTERFACE
// ============================================


async function showVault(query = "") {
  currentSection = "vault";

  workspace.innerHTML = `
    <div class="section-heading">KNOWLEDGE VAULT</div>
    <h2 class="vault-title">Your Knowledge</h2>
    <p class="vault-description">
      Store, organize and retrieve information.
    </p>

    <div class="vault-stats">
      <div class="stat-card">
        <span>MATCHING MEMORIES</span>
        <strong id="memoryCountVault">0</strong>
      </div>
      <div class="stat-card">
        <span>MATCHING DOCUMENTS</span>
        <strong id="documentCountVault">0</strong>
      </div>
    </div>

    <input
      id="memorySearch"
      class="vault-input"
      type="search"
      placeholder="Search memories and documents..."
      value="${escapeHTML(query)}"
    >

    <div class="vault-form">
      <h3>CREATE MEMORY</h3>
      <input id="memoryTitle" class="vault-input"
        placeholder="Memory title">

      <select id="memoryCategory" class="vault-input">
        <option>Personal Knowledge</option>
        <option>Technical Research</option>
        <option>Scientific Discovery</option>
        <option>Project Information</option>
        <option>System Development</option>
        <option>General Knowledge</option>
      </select>

      <textarea id="memoryContent" class="vault-input"
        rows="5"
        placeholder="Write something worth remembering..."></textarea>

      <button id="saveMemory" class="primary-button">
        SAVE MEMORY
      </button>
    </div>

    <div class="vault-form">
      <h3>IMPORT DOCUMENT</h3>
      <input id="documentInput" type="file"
        accept=".txt,.md,.csv,.json">
    </div>

    <div class="section-heading vault-list-heading">
      MATCHING MEMORIES
    </div>
    <div id="memoryList">
      <p class="empty-state">Loading memories...</p>
    </div>

    <div class="section-heading vault-list-heading">
      MATCHING DOCUMENTS
    </div>
    <div id="fileList">
      <p class="empty-state">Loading documents...</p>
    </div>

    <button id="vaultHome" class="secondary-button">
      RETURN TO OVERVIEW
    </button>
  `;

  // ==========================================
  // UNIFIED SEARCH DISPLAY
  // ==========================================

  let searchRequest = 0;

  async function renderResults(searchTerm) {
    const requestId = ++searchRequest;

    try {
      const results = await searchKnowledge(searchTerm);

      // Ignore older searches that finish late.
      if (requestId !== searchRequest) return;

      const memories = results.memories;
      const files = results.files;

      const memoryHTML = memories.length
        ? memories.map(memory => `
          <article class="memory-card">
            <div class="memory-meta">
              ${escapeHTML(memory.category)}
            </div>
            <h3>${escapeHTML(memory.title)}</h3>
            <p>${escapeHTML(memory.content)}</p>
            <div class="memory-actions">
              <button data-edit="${memory.id}">EDIT</button>
              <button data-delete="${memory.id}">DELETE</button>
            </div>
          </article>
        `).join("")
        : `<p class="empty-state">No matching memories found.</p>`;

      const fileHTML = files.length
        ? files.map(file => `
          <article class="memory-card">
            <h3>${escapeHTML(file.name)}</h3>
            <p>${(file.size / 1024).toFixed(1)} KB · Imported document</p>
            <button data-file="${file.id}">VIEW DOCUMENT</button>
          </article>
        `).join("")
        : `<p class="empty-state">No matching documents found.</p>`;

      document.getElementById("memoryCountVault").textContent =
        memories.length;

      document.getElementById("documentCountVault").textContent =
        files.length;

      document.getElementById("memoryList").innerHTML = memoryHTML;
      document.getElementById("fileList").innerHTML = fileHTML;

    } catch (error) {
      console.error("Knowledge search failed:", error);
      document.getElementById("memoryList").textContent =
        "Search failed. Please try again.";
      document.getElementById("fileList").textContent = "";
    }
  }

  // ==========================================
  // MEMORY CREATION
  // ==========================================

  document.getElementById("saveMemory").onclick = async () => {
    await addMemory(
      document.getElementById("memoryTitle").value,
      document.getElementById("memoryContent").value,
      document.getElementById("memoryCategory").value
    );
  };

  // ==========================================
  // LIVE SEARCH
  // ==========================================

  document.getElementById("memorySearch").oninput = event => {
    renderResults(event.target.value);
  };

  // ==========================================
  // DOCUMENT IMPORT
  // ==========================================

  document.getElementById("documentInput").onchange =
    async event => {
      await importDocument(event.target.files[0]);
    };

  // ==========================================
  // MEMORY EDITING AND DELETION
  // ==========================================

  document.getElementById("memoryList").onclick = event => {
    const editButton = event.target.closest("[data-edit]");
    const deleteButton = event.target.closest("[data-delete]");

    if (editButton) {
      editMemory(Number(editButton.dataset.edit));
    }

    if (deleteButton) {
      removeMemory(Number(deleteButton.dataset.delete));
    }
  };

  // ==========================================
  // DOCUMENT VIEWING
  // ==========================================

  document.getElementById("fileList").onclick = async event => {
    const button = event.target.closest("[data-file]");
    if (!button) return;

    const docs = await getAllRecords("files");

    const doc = docs.find(item =>
      item.id === Number(button.dataset.file)
    );

    if (!doc) return;

    const win = window.open("", "_blank");

    if (win) {
      const pre = win.document.createElement("pre");
      pre.textContent = doc.content;
      win.document.body.appendChild(pre);
    } else {
      alert("Allow pop-ups to view this document.");
    }
  };

  // ==========================================
  // NAVIGATION
  // ==========================================

  document.getElementById("vaultHome").onclick = showOverview;

  await updateDashboard();

  // Initial search
  await renderResults(query);
}

   

// ============================================
// OTHER WORKSPACE SECTIONS
// ============================================

const sections = {
  chat: {
    title: "AI CONVERSATION",
    description: "Your conversational interface.",
    content: "AI CONNECTION: NOT CONFIGURED"
  },

  research: {
    title: "RESEARCH CENTER",
    description: "Investigations, sources and discoveries.",
    content: "Research tools will be connected in a future version."
  },

  projects: {
    title: "PROJECT MANAGEMENT",
    description: "Ideas, plans and active development.",
    content: "Project management tools are under development."
  },

  settings: {
    title: "SYSTEM SETTINGS",
    description: "Configure your personal AI.",
    content: "Version 0.2 | IndexedDB memory core."
  }
};

const navButtons = document.querySelectorAll(".nav-card");

function openSection(section) {
  if (section === "vault") {
    showVault();
    return;
  }

  const page = sections[section];
  if (!page) return;

  currentSection = section;

  navButtons.forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.page === section
    );
  });

  workspace.innerHTML = `
    <div class="section-heading">${page.title}</div>
    <h2 class="vault-title">${page.title}</h2>
    <p class="vault-description">${page.description}</p>
    <div class="stat-card">
      <p>${page.content}</p>
    </div>
    <button id="homeButton" class="secondary-button">
      RETURN TO OVERVIEW
    </button>
  `;

  document.getElementById("homeButton").onclick = showOverview;
  logActivity("Opened " + page.title);
}

// ============================================
// DASHBOARD
// ============================================

async function updateDashboard() {
  const memories = await getAllRecords("memories");
  const projects = await getAllRecords("projects");

  const memoryCount = document.getElementById("memoryCount");
  const projectCount = document.getElementById("projectCount");

  if (memoryCount) memoryCount.textContent = memories.length;
  if (projectCount) projectCount.textContent = projects.length;
}

async function showOverview() {
  currentSection = "overview";

  navButtons.forEach(button => {
    button.classList.remove("active");
  });

  workspace.innerHTML = `
    <div class="section-heading">SYSTEM OVERVIEW</div>

    <div class="overview-grid">
      <div class="stat-card">
        <span>MEMORY</span>
        <strong id="memoryCount">0</strong>
        <small>Saved entries</small>
      </div>

      <div class="stat-card">
        <span>PROJECTS</span>
        <strong id="projectCount">0</strong>
        <small>Active projects</small>
      </div>
    </div>

    <div class="activity">
      <div class="section-heading">RECENT ACTIVITY</div>
      <p id="activityMessage">System initialized.</p>
    </div>
  `;

  await updateDashboard();

  const activities = await getAllRecords("activity");

  const latest = activities.sort(
    (a, b) => b.created.localeCompare(a.created)
  )[0];

  if (latest) {
    document.getElementById("activityMessage").textContent =
      latest.message;
  }
}

// ============================================
// INITIALIZATION
// ============================================

async function initializeSystem() {
  try {
    await openDatabase();

    navButtons.forEach(button => {
      button.addEventListener("click", () => {
        openSection(button.dataset.page);
      });
    });

    await updateDashboard();

    console.log("PERSONAL AI MEMORY CORE ONLINE");

  } catch (error) {
    console.error("DATABASE INITIALIZATION FAILED:", error);

    document.getElementById("systemStatus").textContent =
      "DATABASE ERROR";

    alert("Memory database could not initialize. Check the browser console.");
  }
}

initializeSystem();

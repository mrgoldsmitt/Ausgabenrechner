/**
 * Ausgabenrechner - App Logic
 * State management via XML DOMParser & XMLSerializer
 */

// --- Global Setup & State ---
const parser = new DOMParser();
const serializer = new XMLSerializer();

// Initial empty state
const initialStateXML = `
<app>
    <subtitle></subtitle>
    <incomes></incomes>
    <categories></categories>
    <expenses></expenses>
</app>
`;

// This is our single source of truth (an XML Document object)
let stateDoc;
let isFirstLoad = false;
const savedState = localStorage.getItem('ausgabenrechner_state');

if (savedState) {
    try {
        stateDoc = parser.parseFromString(savedState, "application/xml");
        if (stateDoc.documentElement.nodeName === "parsererror") {
            throw new Error("Invalid XML in localStorage");
        }
    } catch (e) {
        console.error("Failed to parse saved state, resetting:", e);
        stateDoc = parser.parseFromString(initialStateXML, "application/xml");
        isFirstLoad = true;
    }
} else {
    stateDoc = parser.parseFromString(initialStateXML, "application/xml");
    isFirstLoad = true;
}

function saveState() {
    const xmlString = serializer.serializeToString(stateDoc);
    localStorage.setItem('ausgabenrechner_state', xmlString);
    if (window.CryptoSync && window.CryptoSync.currentUser) {
        window.CryptoSync.triggerAutoSync(xmlString);
    }
}

// Chart.js instance reference
let expensesChartInstance = null;
let comparisonChartInstance = null;
let editingIncomeId = null;
let editingExpenseId = null;

// Chart Color Palette (Theme-aware)
const chartPalettes = {
    orange: [
        '#ff5e00', '#ff8c00', '#ffaa00', '#ffc400',
        '#ffdb4d', '#ff8040', '#e65c00', '#cc5200',
        '#ff9933', '#ffd699', '#b33c00', '#ff6600',
        '#ffcc66', '#d94c00', '#ffe6b3', '#802b00'
    ],
    light: [
        '#0086cb', '#10b981', '#00255e', '#38bdf8',
        '#f59e0b', '#6366f1', '#ec4899', '#14b8a6',
        '#0284c7', '#059669', '#4f46e5', '#f97316',
        '#64748b', '#0ea5e9', '#22c55e', '#8b5cf6'
    ],
    dark: [
        '#38bdf8', '#34d399', '#fbbf24', '#a78bfa',
        '#fb7185', '#2dd4bf', '#60a5fa', '#fb923c',
        '#4ade80', '#f472b6', '#818cf8', '#facc15',
        '#22d3ee', '#c084fc', '#e879f9', '#94a3b8'
    ],
    gray: [
        '#2f2f2f', '#4f4f4f', '#6e6e6e', '#8c8c8c',
        '#a8a8a8', '#c2c2c2', '#3d3d3d', '#5c5c5c',
        '#7a7a7a', '#969696', '#b5b5b5', '#d0d0d0',
        '#1f1f1f', '#666666', '#808080', '#9e9e9e'
    ],
    'dark-gray': [
        '#38bdf8', '#10b981', '#f59e0b', '#a78bfa',
        '#f87171', '#2dd4bf', '#60a5fa', '#fb923c',
        '#4ade80', '#f472b6', '#818cf8', '#e5e7eb',
        '#22d3ee', '#c084fc', '#facc15', '#9ca3af'
    ],
    webuntis: [
        '#00255e', '#0086cb', '#10b981', '#38bdf8',
        '#f59e0b', '#6366f1', '#ec4899', '#14b8a6',
        '#1e40af', '#0284c7', '#059669', '#f97316',
        '#64748b', '#0ea5e9', '#8b5cf6', '#ef4444'
    ],
    'mrgoldsmitt-light': [
        '#d35400', '#f39c12', '#2c3e50', '#e67e22',
        '#c0392b', '#16a085', '#2980b9', '#8e44ad',
        '#f1c40f', '#7f8c8d', '#d35400', '#27ae60',
        '#34495e', '#e74c3c', '#1abc9c', '#9b59b6'
    ],
    'mrgoldsmitt-dark': [
        '#f08030', '#f39c12', '#fbbf24', '#fb923c',
        '#f87171', '#34d399', '#38bdf8', '#c084fc',
        '#e5e5e5', '#d35400', '#2dd4bf', '#60a5fa',
        '#f472b6', '#facc15', '#a3a3a3', '#818cf8'
    ]
};

let chartColors = chartPalettes.orange;

function getThemeCssVar(name, fallback) {
    try {
        const val = getComputedStyle(document.body).getPropertyValue(name).trim();
        return val || fallback;
    } catch (e) {
        return fallback;
    }
}

// --- DOM Elements ---
const dom = {
    totalIncomeValue: document.getElementById('totalIncomeValue'),
    totalExpensesValue: document.getElementById('totalExpensesValue'),
    effectiveNetValue: document.getElementById('effectiveNetValue'),
    
    incomeForm: document.getElementById('incomeForm'),
    incomeName: document.getElementById('incomeName'),
    incomeAmount: document.getElementById('incomeAmount'),
    incomesList: document.getElementById('incomesList'),
    emptyIncomesMsg: document.getElementById('emptyIncomesMsg'),
    
    categoryForm: document.getElementById('categoryForm'),
    newCategoryName: document.getElementById('newCategoryName'),
    categoryListContainer: document.getElementById('categoryListContainer'),
    expenseCategorySelect: document.getElementById('expenseCategory'),
    
    expenseForm: document.getElementById('expenseForm'),
    expenseName: document.getElementById('expenseName'),
    expenseAmount: document.getElementById('expenseAmount'),
    expensesList: document.getElementById('expensesList'),
    emptyExpensesMsg: document.getElementById('emptyExpensesMsg'),
    expenseSearch: document.getElementById('expenseSearch'),
    expenseSort: document.getElementById('expenseSort'),
    categoryCollapseControls: document.getElementById('categoryCollapseControls'),
    expandAllCategoriesBtn: document.getElementById('expandAllCategoriesBtn'),
    collapseAllCategoriesBtn: document.getElementById('collapseAllCategoriesBtn'),
    
    exportBtn: document.getElementById('exportBtn'),
    exportPdfBtn: document.getElementById('exportPdfBtn'),
    importInput: document.getElementById('importInput'),

    openCategoriesModalBtn: document.getElementById('openCategoriesModalBtn'),
    openDataModalBtn: document.getElementById('openDataModalBtn'),
    toggleLayoutEditBtn: document.getElementById('toggleLayoutEditBtn'),
    layoutEditBanner: document.getElementById('layoutEditBanner'),
    resetTileOrderBtn: document.getElementById('resetTileOrderBtn'),
    doneLayoutEditBtn: document.getElementById('doneLayoutEditBtn'),
    tileReorderLiveRegion: document.getElementById('tileReorderLiveRegion'),
    dashboardMain: document.getElementById('dashboardMain'),
    incomesToggleBtn: document.getElementById('incomesToggleBtn'),
    incomesCount: document.getElementById('incomesCount'),
    incomesSectionTotal: document.getElementById('incomesSectionTotal'),
    incomesCollapseBody: document.getElementById('incomesCollapseBody'),
    incomeModal: document.getElementById('incomeModal'),
    expenseModal: document.getElementById('expenseModal'),
    categoriesModal: document.getElementById('categoriesModal'),
    dataModal: document.getElementById('dataModal'),

    fabContainer: document.getElementById('fabContainer'),
    fabMainBtn: document.getElementById('fabMainBtn'),
    fabMenu: document.getElementById('fabMenu'),
    fabAddIncomeBtn: document.getElementById('fabAddIncomeBtn'),
    fabAddExpenseBtn: document.getElementById('fabAddExpenseBtn'),
    
    chartCanvas: document.getElementById('expensesChart'),
    comparisonChartCanvas: document.getElementById('comparisonChart'),
    subtitleInput: document.getElementById('subtitleInput')
};

// --- Helper Functions ---

// Generate UUID for expenses
function generateId() {
    return 'id-' + Math.random().toString(36).substr(2, 9);
}

// Format currency
function formatCurrency(amount) {
    return Number(amount).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
}

// Generate export filename: Ausgabenrechner_Untertitel_Datum_Uhrzeit
function getExportFilename(extension) {
    const subtitleNode = stateDoc.querySelector('subtitle');
    const subtitle = subtitleNode ? subtitleNode.textContent.trim() : '';
    
    const now = new Date();
    const datum = now.toLocaleDateString('de-DE', { year: 'numeric', month: '2-digit', day: '2-digit' }).replace(/\./g, '-');
    const uhrzeit = now.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }).replace(/:/g, '-');
    
    // Sonderzeichen entfernen, Leerzeichen durch Unterstriche
    const cleanSubtitle = subtitle.replace(/[^a-zA-Z0-9äöüÄÖÜß\s-]/g, '').replace(/\s+/g, '_');
    
    const parts = ['Ausgabenrechner'];
    if (cleanSubtitle) parts.push(cleanSubtitle);
    parts.push(datum);
    parts.push(uhrzeit);
    
    return parts.join('_') + '.' + extension;
}

// --- XML Data Access ---

function getIncomes() {
    const nodes = stateDoc.querySelectorAll('incomes > income');
    return Array.from(nodes).map(node => ({
        id: node.getAttribute('id'),
        name: node.querySelector('name').textContent,
        amount: parseFloat(node.querySelector('amount').textContent)
    }));
}

function addIncomeXML(name, amount) {
    // Falls <incomes> fehlt (alte XMLs), füge es hinzu
    let incNode = stateDoc.querySelector('incomes');
    if (!incNode) {
        incNode = stateDoc.createElement('incomes');
        stateDoc.documentElement.insertBefore(incNode, stateDoc.querySelector('categories'));
    }
    
    const newInc = stateDoc.createElement('income');
    newInc.setAttribute('id', generateId());
    
    const nNode = stateDoc.createElement('name');
    nNode.textContent = name;
    
    const aNode = stateDoc.createElement('amount');
    aNode.textContent = amount;
    
    newInc.appendChild(nNode);
    newInc.appendChild(aNode);
    
    incNode.appendChild(newInc);
}

function removeIncomeXML(id) {
    const node = stateDoc.querySelector(`income[id="${id}"]`);
    if (node) {
        node.parentNode.removeChild(node);
    }
}

function getCategories() {
    const nodes = stateDoc.querySelectorAll('categories > category');
    return Array.from(nodes).map(node => node.textContent);
}

function addCategoryXML(name) {
    const catsNode = stateDoc.querySelector('categories');
    const newCatNode = stateDoc.createElement('category');
    newCatNode.textContent = name;
    catsNode.appendChild(newCatNode);
}

function renameCategoryXML(oldName, newName) {
    const catNodes = stateDoc.querySelectorAll('categories > category');
    catNodes.forEach(node => {
        if (node.textContent === oldName) {
            node.textContent = newName;
        }
    });

    let updatedExpenses = 0;
    const expCatNodes = stateDoc.querySelectorAll('expenses > expense > category');
    expCatNodes.forEach(node => {
        if (node.textContent === oldName) {
            node.textContent = newName;
            updatedExpenses++;
        }
    });

    if (typeof collapsedCategories !== 'undefined' && collapsedCategories.has(oldName)) {
        collapsedCategories.delete(oldName);
        collapsedCategories.add(newName);
    }

    if (dom.expenseCategorySelect && dom.expenseCategorySelect.value === oldName) {
        dom.expenseCategorySelect.value = newName;
    }

    return updatedExpenses;
}

function removeCategoryXML(name, reassignTo = null) {
    const catNodes = stateDoc.querySelectorAll('categories > category');
    catNodes.forEach(node => {
        if (node.textContent === name) {
            node.remove();
        }
    });

    let reassignedExpenses = 0;
    if (reassignTo) {
        const expCatNodes = stateDoc.querySelectorAll('expenses > expense > category');
        expCatNodes.forEach(node => {
            if (node.textContent === name) {
                node.textContent = reassignTo;
                reassignedExpenses++;
            }
        });
    }

    if (typeof collapsedCategories !== 'undefined') {
        collapsedCategories.delete(name);
    }

    return reassignedExpenses;
}

function getExpenses() {
    const nodes = stateDoc.querySelectorAll('expenses > expense');
    return Array.from(nodes).map(node => ({
        id: node.getAttribute('id'),
        name: node.querySelector('name').textContent,
        amount: parseFloat(node.querySelector('amount').textContent),
        category: node.querySelector('category').textContent
    }));
}

function addExpenseXML(name, amount, category) {
    const expNode = stateDoc.querySelector('expenses');
    const newExp = stateDoc.createElement('expense');
    newExp.setAttribute('id', generateId());
    
    const nNode = stateDoc.createElement('name');
    nNode.textContent = name;
    
    const aNode = stateDoc.createElement('amount');
    aNode.textContent = amount;
    
    const cNode = stateDoc.createElement('category');
    cNode.textContent = category;
    
    newExp.appendChild(nNode);
    newExp.appendChild(aNode);
    newExp.appendChild(cNode);
    
    expNode.appendChild(newExp);
}

function removeExpenseXML(id) {
    const node = stateDoc.querySelector(`expense[id="${id}"]`);
    if (node) {
        node.parentNode.removeChild(node);
    }
}

function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

function escapeAttr(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

function focusEditingInput(type, id) {
    setTimeout(() => {
        const inputId = type === 'income' ? `editIncName_${id}` : `editExpName_${id}`;
        const input = document.getElementById(inputId);
        if (input) {
            input.focus();
            input.select();
            const rect = input.getBoundingClientRect();
            if (rect.top < 80 || rect.bottom > window.innerHeight - 20) {
                input.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
        }
    }, 40);
}

function renderExpenseItem(exp, categories, isGrouped) {
    const isEditing = (editingExpenseId === exp.id);
    const li = document.createElement('li');
    li.className = `expense-item ${isEditing ? 'is-editing' : ''}`;
    li.setAttribute('data-id', exp.id);
    
    let innerHtml = `
        <div class="expense-info">
            <span class="expense-name">${escapeHtml(exp.name)}</span>
            ${!isGrouped ? `<span class="expense-meta">${escapeHtml(exp.category)}</span>` : ''}
        </div>
        <div class="expense-actions">
            <span class="expense-amount" style="cursor: pointer;" title="Klicken zum Bearbeiten">${formatCurrency(exp.amount)}</span>
            <button class="btn-secondary expense-edit ${isEditing ? 'active' : ''}" data-id="${exp.id}" title="${isEditing ? 'Bearbeiten schließen' : 'Bearbeiten'}" style="padding: 0.35rem 0.6rem; font-size: 0.8rem;">
                <svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>
            </button>
            <button class="btn-danger expense-delete" data-id="${exp.id}" title="Löschen">
                <svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
        </div>
    `;
    
    if (isEditing) {
        let catOptions = '';
        categories.forEach(cat => {
            const isSelected = (cat === exp.category) ? 'selected' : '';
            catOptions += `<option value="${escapeAttr(cat)}" ${isSelected}>${escapeHtml(cat)}</option>`;
        });
        
        innerHtml += `
            <div class="inline-edit-popover">
                <div class="inline-edit-popover-header">
                    <span class="inline-edit-badge">
                        <svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>
                        Ausgabe bearbeiten
                    </span>
                </div>
                <form class="inline-edit-form" data-type="expense" data-id="${exp.id}">
                    <div class="inline-edit-grid">
                        <div class="inline-edit-field field-name">
                            <label for="editExpName_${exp.id}">Beschreibung</label>
                            <input type="text" id="editExpName_${exp.id}" class="inline-edit-input" value="${escapeAttr(exp.name)}" required autocomplete="off">
                        </div>
                        <div class="inline-edit-field field-amount">
                            <label for="editExpAmount_${exp.id}">Betrag (€)</label>
                            <input type="number" id="editExpAmount_${exp.id}" class="inline-edit-input" step="0.01" min="0.01" value="${exp.amount}" required>
                        </div>
                        <div class="inline-edit-field field-category">
                            <label for="editExpCategory_${exp.id}">Kategorie</label>
                            <select id="editExpCategory_${exp.id}" class="inline-edit-input" required>
                                ${catOptions}
                            </select>
                        </div>
                    </div>
                    <div class="inline-edit-actions">
                        <button type="submit" class="btn-primary inline-save-btn">
                            <svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>
                            Speichern
                        </button>
                        <button type="button" class="btn-secondary inline-cancel-btn" data-id="${exp.id}">
                            Abbrechen
                        </button>
                    </div>
                </form>
            </div>
        `;
    }
    
    li.innerHTML = innerHtml;
    return li;
}

// --- Render Logic ---

function render() {
    const incomes = getIncomes();
    const categories = getCategories();
    const expenses = getExpenses();
    
    // Untertitel aus XML laden (nur wenn Feld nicht gerade fokussiert ist)
    if (dom.subtitleInput && document.activeElement !== dom.subtitleInput) {
        const subtitleNode = stateDoc.querySelector('subtitle');
        dom.subtitleInput.value = subtitleNode ? subtitleNode.textContent : '';
    }

    // Sync tile order from XML when present (e.g. after cloud sync or XML import)
    if (typeof syncTileOrderFromXML === 'function') {
        syncTileOrderFromXML();
    }
    
    // Calculate totals
    // check if old netIncome is present for backward compatibility
    let oldNetIncome = 0;
    const oldNetNode = stateDoc.querySelector('netIncome');
    if (oldNetNode) {
        oldNetIncome = parseFloat(oldNetNode.textContent) || 0;
    }

    const totalIncome = incomes.reduce((sum, inc) => sum + inc.amount, 0) + oldNetIncome;
    const totalExpenses = expenses.reduce((sum, exp) => sum + exp.amount, 0);
    const effectiveNet = totalIncome - totalExpenses;
    
    // Render Totals
    dom.totalIncomeValue.textContent = formatCurrency(totalIncome);
    dom.totalExpensesValue.textContent = formatCurrency(totalExpenses);
    dom.effectiveNetValue.textContent = formatCurrency(effectiveNet);
    
    // Change color if negative
    if (effectiveNet < 0) {
        dom.effectiveNetValue.style.color = 'var(--color-danger)';
    } else {
        dom.effectiveNetValue.style.color = 'var(--color-primary)';
    }
    
    // Render Incomes Header (count + sum right behind title) & Collapse State
    const incomeEntryCount = incomes.length + (oldNetIncome > 0 ? 1 : 0);
    if (dom.incomesCount) {
        dom.incomesCount.textContent = `(${incomeEntryCount})`;
    }
    if (dom.incomesSectionTotal) {
        dom.incomesSectionTotal.textContent = formatCurrency(totalIncome);
    }
    if (typeof applyIncomesCollapsedState === 'function') {
        applyIncomesCollapsedState();
    }

    // Render Incomes List
    dom.incomesList.innerHTML = '';
    if (incomes.length === 0 && oldNetIncome === 0) {
        dom.emptyIncomesMsg.style.display = 'block';
    } else {
        dom.emptyIncomesMsg.style.display = 'none';
        
        if (oldNetIncome > 0) {
            const li = document.createElement('li');
            li.className = 'expense-item';
            li.innerHTML = `
                <div class="expense-info">
                    <span class="expense-name">Altes Nettoeinkommen</span>
                </div>
                <div class="expense-actions">
                    <span class="expense-amount" style="color: var(--color-primary);">${formatCurrency(oldNetIncome)}</span>
                </div>
            `;
            dom.incomesList.appendChild(li);
        }

        incomes.forEach(inc => {
            const isEditing = (editingIncomeId === inc.id);
            const li = document.createElement('li');
            li.className = `expense-item ${isEditing ? 'is-editing' : ''}`;
            li.setAttribute('data-id', inc.id);
            
            let innerHtml = `
                <div class="expense-info">
                    <span class="expense-name">${escapeHtml(inc.name)}</span>
                </div>
                <div class="expense-actions">
                    <span class="expense-amount" style="color: var(--color-primary); cursor: pointer;" title="Klicken zum Bearbeiten">${formatCurrency(inc.amount)}</span>
                    <button class="btn-secondary income-edit ${isEditing ? 'active' : ''}" data-id="${inc.id}" title="${isEditing ? 'Bearbeiten schließen' : 'Bearbeiten'}" style="padding: 0.35rem 0.6rem; font-size: 0.8rem;">
                        <svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>
                    </button>
                    <button class="btn-danger income-delete" data-id="${inc.id}" title="Löschen">
                        <svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                    </button>
                </div>
            `;
            
            if (isEditing) {
                innerHtml += `
                    <div class="inline-edit-popover">
                        <div class="inline-edit-popover-header">
                            <span class="inline-edit-badge" style="background: rgba(255, 179, 71, 0.2); color: #b35900;">
                                <svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>
                                Einnahme bearbeiten
                            </span>
                        </div>
                        <form class="inline-edit-form" data-type="income" data-id="${inc.id}">
                            <div class="inline-edit-grid">
                                <div class="inline-edit-field field-name">
                                    <label for="editIncName_${inc.id}">Beschreibung</label>
                                    <input type="text" id="editIncName_${inc.id}" class="inline-edit-input" value="${escapeAttr(inc.name)}" required autocomplete="off">
                                </div>
                                <div class="inline-edit-field field-amount">
                                    <label for="editIncAmount_${inc.id}">Betrag (€)</label>
                                    <input type="number" id="editIncAmount_${inc.id}" class="inline-edit-input" step="0.01" min="0.01" value="${inc.amount}" required>
                                </div>
                            </div>
                            <div class="inline-edit-actions">
                                <button type="submit" class="btn-primary inline-save-btn" style="background-color: var(--color-secondary);">
                                    <svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>
                                    Speichern
                                </button>
                                <button type="button" class="btn-secondary inline-cancel-btn" data-id="${inc.id}">
                                    Abbrechen
                                </button>
                            </div>
                        </form>
                    </div>
                `;
            }
            
            li.innerHTML = innerHtml;
            dom.incomesList.appendChild(li);
        });
    }
    
    // Render Category Management List (with inline rename & delete)
    const usageCounts = {};
    expenses.forEach(exp => {
        usageCounts[exp.category] = (usageCounts[exp.category] || 0) + 1;
    });

    dom.categoryListContainer.className = 'category-manage-list';
    dom.categoryListContainer.innerHTML = '';

    if (categories.length === 0) {
        const emptyEl = document.createElement('div');
        emptyEl.className = 'empty-msg';
        emptyEl.textContent = 'Noch keine Kategorien angelegt.';
        dom.categoryListContainer.appendChild(emptyEl);
    } else {
        categories.forEach(cat => {
            const count = usageCounts[cat] || 0;
            const item = document.createElement('div');
            item.className = 'category-manage-item';

            if (editingCategoryName === cat) {
                const form = document.createElement('form');
                form.className = 'category-edit-form';
                form.setAttribute('data-old-name', cat);

                const input = document.createElement('input');
                input.type = 'text';
                input.className = 'category-edit-input';
                input.value = cat;
                input.required = true;
                input.autocomplete = 'off';
                input.setAttribute('aria-label', 'Neuer Kategoriename');

                const actions = document.createElement('div');
                actions.className = 'category-inline-actions';

                const cancelBtn = document.createElement('button');
                cancelBtn.type = 'button';
                cancelBtn.className = 'btn-secondary btn-sm category-edit-cancel';
                cancelBtn.textContent = 'Abbrechen';

                const saveBtn = document.createElement('button');
                saveBtn.type = 'submit';
                saveBtn.className = 'btn-primary btn-sm';
                saveBtn.textContent = 'Speichern';

                actions.appendChild(cancelBtn);
                actions.appendChild(saveBtn);
                form.appendChild(input);
                form.appendChild(actions);
                item.appendChild(form);
            } else {
                const row = document.createElement('div');
                row.className = 'category-manage-row';

                const info = document.createElement('div');
                info.className = 'category-manage-info';

                const nameEl = document.createElement('span');
                nameEl.className = 'category-manage-name';
                nameEl.textContent = cat;

                const countEl = document.createElement('span');
                countEl.className = 'category-manage-count';
                countEl.textContent = count === 0 ? 'Unbenutzt' : (count === 1 ? '1 Ausgabe' : `${count} Ausgaben`);

                info.appendChild(nameEl);
                info.appendChild(countEl);

                const actions = document.createElement('div');
                actions.className = 'category-manage-actions';

                const editBtn = document.createElement('button');
                editBtn.type = 'button';
                editBtn.className = 'category-action-btn category-edit-btn';
                editBtn.setAttribute('data-category', cat);
                editBtn.title = 'Kategorie umbenennen';
                editBtn.setAttribute('aria-label', `Kategorie ${cat} umbenennen`);
                editBtn.innerHTML = '<svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>';

                const deleteBtn = document.createElement('button');
                deleteBtn.type = 'button';
                deleteBtn.className = 'category-action-btn category-delete-btn';
                deleteBtn.setAttribute('data-category', cat);
                deleteBtn.title = 'Kategorie löschen';
                deleteBtn.setAttribute('aria-label', `Kategorie ${cat} löschen`);
                deleteBtn.innerHTML = '<svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>';

                actions.appendChild(editBtn);
                actions.appendChild(deleteBtn);
                row.appendChild(info);
                row.appendChild(actions);
                item.appendChild(row);

                if (deletingCategoryName === cat && count > 0) {
                    const confirmBox = document.createElement('div');
                    confirmBox.className = 'category-delete-confirm';

                    const msg = document.createElement('div');
                    const otherCats = categories.filter(c => c !== cat);

                    if (otherCats.length > 0) {
                        msg.textContent = `Diese Kategorie wird von ${count === 1 ? '1 Ausgabe' : `${count} Ausgaben`} genutzt. Wohin sollen die Ausgaben verschoben werden?`;
                        confirmBox.appendChild(msg);

                        const select = document.createElement('select');
                        select.className = 'category-reassign-select';
                        select.setAttribute('aria-label', 'Zielkategorie wählen');
                        otherCats.forEach(other => {
                            const opt = document.createElement('option');
                            opt.value = other;
                            opt.textContent = other;
                            select.appendChild(opt);
                        });
                        confirmBox.appendChild(select);

                        const btnRow = document.createElement('div');
                        btnRow.className = 'category-inline-actions';

                        const cancelDelBtn = document.createElement('button');
                        cancelDelBtn.type = 'button';
                        cancelDelBtn.className = 'btn-secondary btn-sm category-delete-cancel';
                        cancelDelBtn.textContent = 'Abbrechen';

                        const confirmDelBtn = document.createElement('button');
                        confirmDelBtn.type = 'button';
                        confirmDelBtn.className = 'btn-primary btn-sm category-delete-confirm-btn';
                        confirmDelBtn.setAttribute('data-category', cat);
                        confirmDelBtn.textContent = 'Verschieben & löschen';

                        btnRow.appendChild(cancelDelBtn);
                        btnRow.appendChild(confirmDelBtn);
                        confirmBox.appendChild(btnRow);
                    } else {
                        msg.textContent = `Diese Kategorie wird von ${count === 1 ? '1 Ausgabe' : `${count} Ausgaben`} genutzt und ist die einzige Kategorie. Bitte lege zuerst eine weitere Kategorie an oder benenne sie um.`;
                        confirmBox.appendChild(msg);

                        const btnRow = document.createElement('div');
                        btnRow.className = 'category-inline-actions';

                        const cancelDelBtn = document.createElement('button');
                        cancelDelBtn.type = 'button';
                        cancelDelBtn.className = 'btn-secondary btn-sm category-delete-cancel';
                        cancelDelBtn.textContent = 'Schließen';

                        btnRow.appendChild(cancelDelBtn);
                        confirmBox.appendChild(btnRow);
                    }

                    item.appendChild(confirmBox);
                }
            }

            dom.categoryListContainer.appendChild(item);
        });
    }

    // Auto-focus active category edit input
    if (editingCategoryName !== null) {
        const editInput = dom.categoryListContainer.querySelector('.category-edit-input');
        if (editInput) {
            requestAnimationFrame(() => {
                editInput.focus();
                editInput.select();
            });
        }
    }
    
    // Render Category Select Dropdown
    // Preserve current selection if possible
    const currentSelection = dom.expenseCategorySelect.value;
    dom.expenseCategorySelect.innerHTML = '<option value="" disabled selected>Kategorie wählen</option>';
    categories.forEach(cat => {
        const option = document.createElement('option');
        option.value = cat;
        option.textContent = cat;
        dom.expenseCategorySelect.appendChild(option);
    });
    if (categories.includes(currentSelection)) {
        dom.expenseCategorySelect.value = currentSelection;
    }
    
    // Render Expenses List
    const searchTerm = dom.expenseSearch ? dom.expenseSearch.value.toLowerCase() : '';
    const filteredExpenses = expenses.filter(exp => 
        exp.name.toLowerCase().includes(searchTerm) || 
        exp.category.toLowerCase().includes(searchTerm) ||
        exp.amount.toString().includes(searchTerm)
    );

    dom.expensesList.innerHTML = '';
    if (filteredExpenses.length === 0) {
        dom.emptyExpensesMsg.textContent = searchTerm ? 'Keine Ausgaben gefunden.' : 'Noch keine Ausgaben erfasst.';
        dom.emptyExpensesMsg.style.display = 'block';
        if (dom.categoryCollapseControls) dom.categoryCollapseControls.style.display = 'none';
    } else {
        dom.emptyExpensesMsg.style.display = 'none';
        
        const sortMode = dom.expenseSort ? dom.expenseSort.value : 'group-category';
        const isGrouped = sortMode.startsWith('group-');
        if (dom.categoryCollapseControls) {
            dom.categoryCollapseControls.style.display = isGrouped ? 'flex' : 'none';
        }
        
        if (isGrouped) {
            // Group expenses by category
            const groupedExpenses = {};
            filteredExpenses.forEach(exp => {
                if (!groupedExpenses[exp.category]) {
                    groupedExpenses[exp.category] = [];
                }
                groupedExpenses[exp.category].push(exp);
            });
            
            // Sort categories alphabetically
            const sortedCategories = Object.keys(groupedExpenses).sort();
            
            sortedCategories.forEach(category => {
                const isCollapsed = collapsedCategories.has(category);
                // Sort expenses within category
                let categoryExpenses = groupedExpenses[category];
                
                // Calculate category total
                const categoryTotal = categoryExpenses.reduce((sum, exp) => sum + exp.amount, 0);
                
                // Create collapsible category header (sum always remains visible)
                const headerLi = document.createElement('li');
                headerLi.className = 'category-group-header';

                const toggleBtn = document.createElement('button');
                toggleBtn.type = 'button';
                toggleBtn.className = 'category-toggle-btn';
                toggleBtn.setAttribute('data-category', category);
                toggleBtn.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');

                const leftSpan = document.createElement('span');
                leftSpan.className = 'category-toggle-left';
                leftSpan.innerHTML = `<svg class="svg-icon category-chevron" viewBox="0 0 24 24" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>`;

                const nameSpan = document.createElement('span');
                nameSpan.textContent = category;
                leftSpan.appendChild(nameSpan);

                const countSpan = document.createElement('span');
                countSpan.className = 'category-count';
                countSpan.textContent = `(${categoryExpenses.length})`;
                leftSpan.appendChild(countSpan);

                const totalSpan = document.createElement('span');
                totalSpan.className = 'category-total';
                totalSpan.textContent = formatCurrency(categoryTotal);

                toggleBtn.appendChild(leftSpan);
                toggleBtn.appendChild(totalSpan);
                headerLi.appendChild(toggleBtn);
                dom.expensesList.appendChild(headerLi);

                if (sortMode === 'group-amount-desc') {
                    categoryExpenses.sort((a, b) => b.amount - a.amount);
                } else if (sortMode === 'group-name-asc') {
                    categoryExpenses.sort((a, b) => a.name.localeCompare(b.name));
                }
                
                // Add expenses for this category only when expanded
                if (!isCollapsed) {
                    categoryExpenses.forEach(exp => {
                        dom.expensesList.appendChild(renderExpenseItem(exp, categories, true));
                    });
                }
            });
        } else {
            // Flat list sorting
            let sortedExpenses = [...filteredExpenses];
            if (sortMode === 'flat-amount-desc') {
                sortedExpenses.sort((a, b) => b.amount - a.amount);
            } else if (sortMode === 'flat-amount-asc') {
                sortedExpenses.sort((a, b) => a.amount - b.amount);
            } else if (sortMode === 'flat-name-asc') {
                sortedExpenses.sort((a, b) => a.name.localeCompare(b.name));
            }
            
            sortedExpenses.forEach(exp => {
                dom.expensesList.appendChild(renderExpenseItem(exp, categories, false));
            });
        }
    }
    
    // Update Charts
    renderChart(expenses, categories, totalExpenses);
    renderComparisonChart(totalIncome, totalExpenses);
    
    // Save state to localStorage
    saveState();

    // Auto-focus editing input if in edit mode
    if (editingIncomeId) {
        focusEditingInput('income', editingIncomeId);
    } else if (editingExpenseId) {
        focusEditingInput('expense', editingExpenseId);
    }
}

function renderComparisonChart(totalIncome, totalExpenses) {
    if (!dom.comparisonChartCanvas) return;
    if (typeof Chart === 'undefined') return;
    
    const incomeColor = getThemeCssVar('--color-income-bar', '#ffb347');
    const expenseColor = getThemeCssVar('--color-expense-bar', '#ff4d4d');
    const textColor = getThemeCssVar('--color-chart-text', '#4a2500');
    const gridColor = getThemeCssVar('--color-chart-grid', 'rgba(74, 37, 0, 0.1)');

    if (comparisonChartInstance) {
        comparisonChartInstance.data.datasets[0].data = [totalIncome, totalExpenses];
        comparisonChartInstance.data.datasets[0].backgroundColor = [incomeColor, expenseColor];
        comparisonChartInstance.options.scales.x.ticks.color = textColor;
        comparisonChartInstance.options.scales.y.ticks.color = textColor;
        comparisonChartInstance.options.scales.x.grid.color = gridColor;
        comparisonChartInstance.options.scales.y.grid.color = gridColor;
        comparisonChartInstance.update();
    } else {
        const ctx = dom.comparisonChartCanvas.getContext('2d');
        comparisonChartInstance = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: ['Einnahmen', 'Ausgaben'],
                datasets: [{
                    label: 'Vergleich',
                    data: [totalIncome, totalExpenses],
                    backgroundColor: [incomeColor, expenseColor],
                    borderRadius: 4
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        callbacks: {
                            label: function(context) {
                                return formatCurrency(context.raw);
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        ticks: { color: textColor },
                        grid: { color: gridColor }
                    },
                    y: {
                        beginAtZero: true,
                        grid: { color: gridColor },
                        ticks: {
                            color: textColor,
                            callback: function(value) {
                                return value + ' €';
                            }
                        }
                    }
                }
            }
        });
    }
}

function renderChart(expenses, categories, totalExpenses) {
    // Aggregate data by category
    const categoryTotals = {};
    categories.forEach(cat => categoryTotals[cat] = 0);
    expenses.forEach(exp => {
        if (categoryTotals[exp.category] !== undefined) {
            categoryTotals[exp.category] += exp.amount;
        } else {
            // Failsafe for expenses with deleted/missing categories
            categoryTotals[exp.category] = exp.amount;
        }
    });
    
    const labels = Object.keys(categoryTotals).filter(cat => categoryTotals[cat] > 0);
    const data = labels.map(cat => categoryTotals[cat]);
    
    // Render Breakdown
    const breakdownContainer = document.getElementById('chartBreakdown');
    if (breakdownContainer) {
        breakdownContainer.innerHTML = '';
        labels.forEach((cat, index) => {
            let val = data[index];
            let percentage = totalExpenses > 0 ? ((val / totalExpenses) * 100).toFixed(1) : 0;
            const color = chartColors[index % chartColors.length];
            
            const div = document.createElement('div');
            div.className = 'breakdown-item';
            div.innerHTML = `
                <div class="breakdown-cat">
                    <span class="breakdown-color" style="background-color: ${color}"></span>
                    <span>${cat}</span>
                </div>
                <div class="breakdown-val">${formatCurrency(val)} <span style="color: var(--color-text-muted); font-weight: normal;">(${percentage}%)</span></div>
            `;
            breakdownContainer.appendChild(div);
        });
    }

    // Re-use or initialize chart
    if (typeof Chart === 'undefined') return;
    const pieBorderColor = getThemeCssVar('--color-chart-border', '#ffffff');
    if (expensesChartInstance) {
        expensesChartInstance.data.labels = labels;
        expensesChartInstance.data.datasets[0].data = data;
        expensesChartInstance.data.datasets[0].backgroundColor = chartColors;
        expensesChartInstance.data.datasets[0].borderColor = pieBorderColor;
        expensesChartInstance.update();
    } else {
        const ctx = dom.chartCanvas.getContext('2d');
        expensesChartInstance = new Chart(ctx, {
            type: 'pie',
            data: {
                labels: labels,
                datasets: [{
                    data: data,
                    backgroundColor: chartColors,
                    borderWidth: 2,
                    borderColor: pieBorderColor
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        display: false
                    },
                    tooltip: {
                        callbacks: {
                            label: function(context) {
                                let label = context.label || '';
                                let value = context.raw || 0;
                                let total = context.dataset.data.reduce((a, b) => a + b, 0);
                                let percentage = total > 0 ? ((value / total) * 100).toFixed(1) : 0;
                                
                                if (label) {
                                    label += ': ';
                                }
                                label += formatCurrency(value) + ' (' + percentage + '%)';
                                return label;
                            }
                        }
                    }
                }
            }
        });
    }
}

// --- Event Listeners ---

// --- Dialog Helpers (Native <dialog>) ---
function openDialog(dialog) {
    if (!dialog) return;
    if (typeof dialog.showModal === 'function') {
        if (!dialog.open) dialog.showModal();
    } else {
        dialog.setAttribute('open', '');
    }
}

function closeDialog(dialog) {
    if (!dialog) return;
    if (typeof dialog.close === 'function') {
        if (dialog.open) dialog.close();
    } else {
        dialog.removeAttribute('open');
    }
}

// --- FAB Quick-Add Pop-up ---
function setFabMenuOpen(open, restoreFocus = false) {
    if (!dom.fabMainBtn || !dom.fabMenu) return;
    dom.fabMainBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    dom.fabMenu.hidden = !open;
    if (open) {
        const firstItem = dom.fabMenu.querySelector('.fab-menu-item');
        if (firstItem) firstItem.focus();
    } else if (restoreFocus) {
        dom.fabMainBtn.focus();
    }
}

if (dom.fabMainBtn && dom.fabMenu) {
    dom.fabMainBtn.addEventListener('click', () => {
        const isOpen = dom.fabMainBtn.getAttribute('aria-expanded') === 'true';
        setFabMenuOpen(!isOpen);
    });

    if (dom.fabAddIncomeBtn) {
        dom.fabAddIncomeBtn.addEventListener('click', () => {
            setFabMenuOpen(false);
            openDialog(dom.incomeModal);
        });
    }

    if (dom.fabAddExpenseBtn) {
        dom.fabAddExpenseBtn.addEventListener('click', () => {
            setFabMenuOpen(false);
            openDialog(dom.expenseModal);
        });
    }

    // Arrow key navigation inside FAB menu
    dom.fabMenu.addEventListener('keydown', (e) => {
        const items = Array.from(dom.fabMenu.querySelectorAll('.fab-menu-item'));
        const idx = items.indexOf(document.activeElement);
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            items[(idx + 1) % items.length].focus();
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            items[(idx - 1 + items.length) % items.length].focus();
        } else if (e.key === 'Escape') {
            e.preventDefault();
            setFabMenuOpen(false, true);
        }
    });

    // Close FAB menu when clicking outside
    document.addEventListener('click', (e) => {
        if (dom.fabMainBtn.getAttribute('aria-expanded') !== 'true') return;
        if (dom.fabContainer && !dom.fabContainer.contains(e.target)) {
            setFabMenuOpen(false);
        }
    });
}

// Sidebar tool buttons opening dedicated modals
if (dom.openCategoriesModalBtn) {
    dom.openCategoriesModalBtn.addEventListener('click', () => {
        closeSidebar();
        openDialog(dom.categoriesModal);
    });
}

if (dom.openDataModalBtn) {
    dom.openDataModalBtn.addEventListener('click', () => {
        closeSidebar();
        openDialog(dom.dataModal);
    });
}

// Close buttons inside native <dialog> modals
document.querySelectorAll('dialog.app-dialog').forEach((dialog) => {
    dialog.querySelectorAll('[data-dialog-close]').forEach((btn) => {
        btn.addEventListener('click', () => closeDialog(dialog));
    });
});

// Fallback light-dismiss for browsers without <dialog closedby="any">
if (typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype)) {
    const isOutsideDialog = (e, dialog) => {
        const card = dialog.querySelector('.modal-card') || dialog;
        const r = card.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    document.querySelectorAll('dialog[closedby="any"]').forEach((dialog) => {
        let pressedOutside = false;
        dialog.addEventListener('pointerdown', (e) => {
            pressedOutside = isOutsideDialog(e, dialog);
        });
        dialog.addEventListener('pointerup', (e) => {
            if (pressedOutside && isOutsideDialog(e, dialog)) closeDialog(dialog);
        });
    });
}

// Add Income (über Modal)
dom.incomeForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = dom.incomeName.value.trim();
    const amount = parseFloat(dom.incomeAmount.value);
    
    if (name && !isNaN(amount)) {
        addIncomeXML(name, amount);
        dom.incomeName.value = '';
        dom.incomeAmount.value = '';
        render();
        closeDialog(dom.incomeModal);
        if (typeof showToast === 'function') showToast('Einnahme gespeichert');
    }
});

// Incomes: Klick-Steuerung (Löschen, Inline-Bearbeiten, Betrag/Name-Klick, Abbrechen)
dom.incomesList.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (btn) {
        const id = btn.getAttribute('data-id');
        if (btn.classList.contains('income-delete')) {
            if (editingIncomeId === id) editingIncomeId = null;
            removeIncomeXML(id);
            render();
            return;
        } else if (btn.classList.contains('income-edit')) {
            if (editingIncomeId === id) {
                editingIncomeId = null;
            } else {
                editingIncomeId = id;
                editingExpenseId = null;
            }
            render();
            return;
        } else if (btn.classList.contains('inline-cancel-btn')) {
            editingIncomeId = null;
            render();
            return;
        }
    }
    
    // Klick auf den Betrag oder die Beschreibung öffnet das Bearbeitungsfenster direkt unter dem Eintrag
    const item = e.target.closest('.expense-item');
    if (item && !e.target.closest('.inline-edit-popover') && !btn) {
        const trigger = e.target.closest('.expense-amount') || e.target.closest('.expense-info');
        if (trigger) {
            const editBtn = item.querySelector('.income-edit');
            if (editBtn) {
                const id = editBtn.getAttribute('data-id');
                if (id && editingIncomeId !== id) {
                    editingIncomeId = id;
                    editingExpenseId = null;
                    render();
                }
            }
        }
    }
});

// Incomes: Inline-Formular absenden (Speichern)
dom.incomesList.addEventListener('submit', (e) => {
    const form = e.target.closest('.inline-edit-form');
    if (form && form.getAttribute('data-type') === 'income') {
        e.preventDefault();
        const id = form.getAttribute('data-id');
        const nameInput = form.querySelector(`#editIncName_${id}`);
        const amountInput = form.querySelector(`#editIncAmount_${id}`);
        
        const name = nameInput ? nameInput.value.trim() : '';
        const amount = amountInput ? parseFloat(amountInput.value) : NaN;
        
        if (name && !isNaN(amount)) {
            const node = stateDoc.querySelector(`income[id="${id}"]`);
            if (node) {
                node.querySelector('name').textContent = name;
                node.querySelector('amount').textContent = amount;
            }
            editingIncomeId = null;
            render();
        }
    }
});

// Incomes: Escape bricht die Bearbeitung ab
dom.incomesList.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && editingIncomeId) {
        editingIncomeId = null;
        render();
    }
});

// --- Category Edit & Delete State ---
let editingCategoryName = null;
let deletingCategoryName = null;

// Reset category edit/delete state when modal closes
if (dom.categoriesModal) {
    dom.categoriesModal.addEventListener('close', () => {
        editingCategoryName = null;
        deletingCategoryName = null;
        render();
    });
}

// Add Category
dom.categoryForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const catName = dom.newCategoryName.value.trim();
    const exists = getCategories().some(c => c.toLowerCase() === catName.toLowerCase());
    if (catName && !exists) {
        addCategoryXML(catName);
        dom.newCategoryName.value = '';
        render();
        if (typeof showToast === 'function') showToast(`Kategorie „${catName}“ hinzugefügt`);
    } else if (exists) {
        alert("Diese Kategorie existiert bereits.");
    }
});

// Category Management: Edit, Rename, Delete & Reassign
dom.categoryListContainer.addEventListener('click', (e) => {
    const editBtn = e.target.closest('.category-edit-btn');
    if (editBtn) {
        editingCategoryName = editBtn.getAttribute('data-category');
        deletingCategoryName = null;
        render();
        return;
    }

    if (e.target.closest('.category-edit-cancel')) {
        editingCategoryName = null;
        render();
        return;
    }

    const deleteBtn = e.target.closest('.category-delete-btn');
    if (deleteBtn) {
        const cat = deleteBtn.getAttribute('data-category');
        const usageCount = getExpenses().filter(exp => exp.category === cat).length;
        if (usageCount === 0) {
            removeCategoryXML(cat);
            if (editingCategoryName === cat) editingCategoryName = null;
            deletingCategoryName = null;
            render();
            if (typeof showToast === 'function') showToast(`Kategorie „${cat}“ gelöscht`);
        } else {
            deletingCategoryName = cat;
            editingCategoryName = null;
            render();
        }
        return;
    }

    if (e.target.closest('.category-delete-cancel')) {
        deletingCategoryName = null;
        render();
        return;
    }

    const confirmDelBtn = e.target.closest('.category-delete-confirm-btn');
    if (confirmDelBtn) {
        const cat = confirmDelBtn.getAttribute('data-category');
        const item = confirmDelBtn.closest('.category-manage-item');
        const select = item ? item.querySelector('.category-reassign-select') : null;
        const targetCat = select ? select.value : null;
        if (targetCat) {
            const moved = removeCategoryXML(cat, targetCat);
            deletingCategoryName = null;
            render();
            if (typeof showToast === 'function') {
                showToast(`„${cat}“ gelöscht (${moved === 1 ? '1 Ausgabe' : `${moved} Ausgaben`} → „${targetCat}“)`);
            }
        }
    }
});

dom.categoryListContainer.addEventListener('submit', (e) => {
    const form = e.target.closest('.category-edit-form');
    if (!form) return;
    e.preventDefault();

    const oldName = form.getAttribute('data-old-name');
    const input = form.querySelector('.category-edit-input');
    const newName = input ? input.value.trim() : '';

    if (!newName) return;

    if (newName === oldName) {
        editingCategoryName = null;
        render();
        return;
    }

    const duplicate = getCategories().some(c => c !== oldName && c.toLowerCase() === newName.toLowerCase());
    if (duplicate) {
        alert("Diese Kategorie existiert bereits.");
        return;
    }

    const updatedCount = renameCategoryXML(oldName, newName);
    editingCategoryName = null;
    render();
    if (typeof showToast === 'function') {
        const suffix = updatedCount > 0 ? ` (${updatedCount === 1 ? '1 Ausgabe' : `${updatedCount} Ausgaben`} aktualisiert)` : '';
        showToast(`„${oldName}“ → „${newName}“${suffix}`);
    }
});

dom.categoryListContainer.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && editingCategoryName !== null) {
        e.stopPropagation();
        editingCategoryName = null;
        render();
    }
});

// Add Expense (über Modal)
dom.expenseForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = dom.expenseName.value.trim();
    const amount = parseFloat(dom.expenseAmount.value);
    const category = dom.expenseCategorySelect.value;
    
    if (name && !isNaN(amount) && category) {
        addExpenseXML(name, amount, category);
        dom.expenseName.value = '';
        dom.expenseAmount.value = '';
        // keep category selected for quick multi-entry
        render();
        closeDialog(dom.expenseModal);
        if (typeof showToast === 'function') showToast('Ausgabe gespeichert');
    }
});

// --- Category Collapse State (all expanded by default) ---
const collapsedCategories = new Set();

if (dom.expandAllCategoriesBtn) {
    dom.expandAllCategoriesBtn.addEventListener('click', () => {
        collapsedCategories.clear();
        render();
    });
}

if (dom.collapseAllCategoriesBtn) {
    dom.collapseAllCategoriesBtn.addEventListener('click', () => {
        getExpenses().forEach(exp => collapsedCategories.add(exp.category));
        editingExpenseId = null;
        render();
    });
}

// Expenses: Klick-Steuerung (Kategorie ein-/ausklappen, Löschen, Inline-Bearbeiten, Betrag/Name-Klick, Abbrechen)
dom.expensesList.addEventListener('click', (e) => {
    const toggleBtn = e.target.closest('.category-toggle-btn');
    if (toggleBtn) {
        const category = toggleBtn.getAttribute('data-category');
        if (category !== null) {
            if (collapsedCategories.has(category)) {
                collapsedCategories.delete(category);
            } else {
                collapsedCategories.add(category);
                if (editingExpenseId) {
                    const editingNode = stateDoc.querySelector(`expense[id="${editingExpenseId}"] category`);
                    if (editingNode && editingNode.textContent === category) {
                        editingExpenseId = null;
                    }
                }
            }
            render();
        }
        return;
    }

    const btn = e.target.closest('button');
    if (btn) {
        const id = btn.getAttribute('data-id');
        if (btn.classList.contains('expense-delete') || btn.classList.contains('btn-danger')) {
            if (editingExpenseId === id) editingExpenseId = null;
            removeExpenseXML(id);
            render();
            return;
        } else if (btn.classList.contains('expense-edit')) {
            if (editingExpenseId === id) {
                editingExpenseId = null;
            } else {
                editingExpenseId = id;
                editingIncomeId = null;
            }
            render();
            return;
        } else if (btn.classList.contains('inline-cancel-btn')) {
            editingExpenseId = null;
            render();
            return;
        }
    }
    
    // Klick auf Betrag oder Info öffnet das Bearbeitungsfenster unmittelbar unter dem Eintrag
    const item = e.target.closest('.expense-item');
    if (item && !e.target.closest('.inline-edit-popover') && !btn) {
        const trigger = e.target.closest('.expense-amount') || e.target.closest('.expense-info');
        if (trigger) {
            const editBtn = item.querySelector('.expense-edit');
            if (editBtn) {
                const id = editBtn.getAttribute('data-id');
                if (id && editingExpenseId !== id) {
                    editingExpenseId = id;
                    editingIncomeId = null;
                    render();
                }
            }
        }
    }
});

// Expenses: Inline-Formular absenden (Speichern)
dom.expensesList.addEventListener('submit', (e) => {
    const form = e.target.closest('.inline-edit-form');
    if (form && form.getAttribute('data-type') === 'expense') {
        e.preventDefault();
        const id = form.getAttribute('data-id');
        const nameInput = form.querySelector(`#editExpName_${id}`);
        const amountInput = form.querySelector(`#editExpAmount_${id}`);
        const categorySelect = form.querySelector(`#editExpCategory_${id}`);
        
        const name = nameInput ? nameInput.value.trim() : '';
        const amount = amountInput ? parseFloat(amountInput.value) : NaN;
        const category = categorySelect ? categorySelect.value : '';
        
        if (name && !isNaN(amount) && category) {
            const node = stateDoc.querySelector(`expense[id="${id}"]`);
            if (node) {
                node.querySelector('name').textContent = name;
                node.querySelector('amount').textContent = amount;
                node.querySelector('category').textContent = category;
            }
            editingExpenseId = null;
            render();
        }
    }
});

// Expenses: Escape bricht die Bearbeitung ab
dom.expensesList.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && editingExpenseId) {
        editingExpenseId = null;
        render();
    }
});

// Export PDF – nutzt die native Druckfunktion des Browsers
if (dom.exportPdfBtn) {
    dom.exportPdfBtn.addEventListener('click', () => {
        closeDialog(dom.dataModal);
        // document.title wird vom Browser als Dateiname im "Als PDF speichern"-Dialog verwendet
        const originalTitle = document.title;
        document.title = getExportFilename('pdf').replace('.pdf', '');
        setTimeout(() => {
            window.print();
            // Titel nach dem Drucken wiederherstellen
            setTimeout(() => { document.title = originalTitle; }, 500);
        }, 120);
    });
}

// Export XML
dom.exportBtn.addEventListener('click', () => {
    let xmlString = serializer.serializeToString(stateDoc);
    
    // Remove any existing XML declarations from the serialized string
    xmlString = xmlString.replace(/<\?xml[^>]*\?>\s*/g, '');
    
    // Add single XML declaration
    const finalXml = '<?xml version="1.0" encoding="UTF-8"?>\n' + xmlString;
    
    const blob = new Blob([finalXml], { type: 'application/xml' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = getExportFilename('xml');
    document.body.appendChild(a);
    a.click();
    
    // Cleanup
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
});

// Import XML
dom.importInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = (event) => {
        let xmlContent = event.target.result;
        
        // Clean up multiple XML declarations (can occur in older exports)
        xmlContent = xmlContent.replace(/(<\?xml[^>]*\?>\s*)+/g, '<?xml version="1.0" encoding="UTF-8"?>\n');
        
        try {
            const newDoc = parser.parseFromString(xmlContent, "application/xml");
            
            // Basic validation
            if (newDoc.documentElement.nodeName === "parsererror") {
                throw new Error("Invalid XML format");
            }
            if (newDoc.documentElement.nodeName !== "app") {
                throw new Error("Invalid XML structure (missing <app> root)");
            }
            
            // Overwrite state
            stateDoc = newDoc;
            render();
            closeDialog(dom.dataModal);
            if (typeof showToast === 'function') {
                showToast("Daten erfolgreich importiert!");
            } else {
                alert("Daten erfolgreich importiert!");
            }
            
        } catch (error) {
            alert("Fehler beim Importieren der Datei: " + error.message);
        }
        
        // Reset file input
        dom.importInput.value = '';
    };
    reader.readAsText(file);
});

// Untertitel: Änderungen sofort in XML speichern
if (dom.subtitleInput) {
    dom.subtitleInput.addEventListener('input', () => {
        let subtitleNode = stateDoc.querySelector('subtitle');
        if (!subtitleNode) {
            subtitleNode = stateDoc.createElement('subtitle');
            stateDoc.documentElement.insertBefore(subtitleNode, stateDoc.documentElement.firstChild);
        }
        subtitleNode.textContent = dom.subtitleInput.value;
        saveState();
    });
}

if (dom.expenseSearch) {
    dom.expenseSearch.addEventListener('input', () => {
        render();
    });
}

if (dom.expenseSort) {
    dom.expenseSort.addEventListener('change', () => {
        render();
    });
}

// --- Initialization ---
// Set current date
const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
document.getElementById('currentDate').textContent = new Date().toLocaleDateString('de-DE', options);

// Add some default categories to start
if (isFirstLoad) {
    addCategoryXML("Miete");
    addCategoryXML("Lebensmittel");
    addCategoryXML("Freizeit");
    addCategoryXML("Mobilität");
    addCategoryXML("Sparen");
}

// --- Collapsible Incomes State ---
let isIncomesCollapsed = false;
try {
    isIncomesCollapsed = localStorage.getItem('ausgabenrechner_incomes_collapsed') === 'true';
} catch (e) {
    isIncomesCollapsed = false;
}

function applyIncomesCollapsedState() {
    if (dom.incomesToggleBtn) {
        dom.incomesToggleBtn.setAttribute('aria-expanded', isIncomesCollapsed ? 'false' : 'true');
    }
    if (dom.incomesCollapseBody) {
        dom.incomesCollapseBody.hidden = isIncomesCollapsed;
    }
}

if (dom.incomesToggleBtn) {
    dom.incomesToggleBtn.addEventListener('click', () => {
        isIncomesCollapsed = !isIncomesCollapsed;
        if (isIncomesCollapsed) {
            editingIncomeId = null;
        }
        try {
            localStorage.setItem('ausgabenrechner_incomes_collapsed', String(isIncomesCollapsed));
        } catch (e) {}
        applyIncomesCollapsedState();
        if (isIncomesCollapsed) {
            render();
        }
    });
}
applyIncomesCollapsedState();

// --- Reorderable Dashboard Tiles (Drag & Drop + Keyboard + Persistenz) ---
const DEFAULT_TILE_ORDER = ['summary', 'chart', 'incomes', 'expenses'];
const TILE_ORDER_STORAGE_KEY = 'ausgabenrechner_tile_order';
let currentTileOrder = [...DEFAULT_TILE_ORDER];
let tileAnnounceTimer = null;
let grabbedTile = null;
let grabbedOriginalIndex = -1;
let ignoringBlurDuringMove = false;
let activeDrag = null;

function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function getTileElements() {
    if (!dom.dashboardMain) return [];
    return Array.from(dom.dashboardMain.querySelectorAll(':scope > .tile-card[data-tile-id]'));
}

function normalizeTileOrder(rawList) {
    const validSet = new Set(DEFAULT_TILE_ORDER);
    const cleaned = [];
    if (Array.isArray(rawList)) {
        rawList.forEach((id) => {
            const trimmed = String(id || '').trim();
            if (validSet.has(trimmed) && !cleaned.includes(trimmed)) {
                cleaned.push(trimmed);
            }
        });
    }
    DEFAULT_TILE_ORDER.forEach((id) => {
        if (!cleaned.includes(id)) cleaned.push(id);
    });
    return cleaned;
}

function getTileOrderFromDOM() {
    return getTileElements().map((el) => el.getAttribute('data-tile-id'));
}

function getTileFooterAnchor() {
    if (!dom.dashboardMain) return null;
    return dom.dashboardMain.querySelector(':scope > .app-footer');
}

function moveNodeBefore(container, node, refNode) {
    if (!container || !node) return;
    if ('moveBefore' in Element.prototype) {
        try {
            container.moveBefore(node, refNode || null);
            return;
        } catch (err) {
            // Fall through to standard DOM insertion
        }
    }
    if (refNode) {
        refNode.before(node);
    } else {
        container.append(node);
    }
}

function applyTileOrderToDOM(orderList, animate = false) {
    if (!dom.dashboardMain) return;
    const normalized = normalizeTileOrder(orderList);
    const tiles = getTileElements();
    if (tiles.length === 0) return;

    const current = tiles.map((el) => el.getAttribute('data-tile-id'));
    const sameOrder = current.length === normalized.length && current.every((id, i) => id === normalized[i]);
    if (sameOrder) {
        currentTileOrder = normalized;
        updateTileMoveButtonStates();
        return;
    }

    const oldRects = new Map();
    if (animate && !prefersReducedMotion()) {
        tiles.forEach((el) => {
            el.getAnimations().forEach((a) => a.finish());
            oldRects.set(el, el.getBoundingClientRect());
        });
    }

    const byId = new Map(tiles.map((el) => [el.getAttribute('data-tile-id'), el]));
    const footer = getTileFooterAnchor();
    normalized.forEach((id) => {
        const el = byId.get(id);
        if (el) {
            moveNodeBefore(dom.dashboardMain, el, footer);
        }
    });

    currentTileOrder = normalized;
    updateTileMoveButtonStates();

    if (animate && !prefersReducedMotion()) {
        tiles.forEach((el) => {
            const oldRect = oldRects.get(el);
            if (!oldRect) return;
            const newRect = el.getBoundingClientRect();
            const dy = oldRect.top - newRect.top;
            const dx = oldRect.left - newRect.left;
            if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
                el.animate(
                    [{ translate: `${dx}px ${dy}px` }, { translate: '0px 0px' }],
                    { duration: 240, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
                );
            }
        });
    }
}

function updateTileMoveButtonStates() {
    const tiles = getTileElements();
    tiles.forEach((tile, idx) => {
        const upBtn = tile.querySelector('.tile-move-up');
        const downBtn = tile.querySelector('.tile-move-down');
        if (upBtn) upBtn.disabled = idx === 0;
        if (downBtn) downBtn.disabled = idx === tiles.length - 1;
    });
}

function saveTileOrder(orderList, syncXML = true) {
    const normalized = normalizeTileOrder(orderList);
    currentTileOrder = normalized;
    try {
        localStorage.setItem(TILE_ORDER_STORAGE_KEY, JSON.stringify(normalized));
    } catch (e) {}

    if (syncXML && stateDoc && stateDoc.documentElement) {
        let orderNode = stateDoc.querySelector('tileOrder');
        const serialized = normalized.join(',');
        if (!orderNode) {
            orderNode = stateDoc.createElement('tileOrder');
            stateDoc.documentElement.appendChild(orderNode);
        }
        if (orderNode.textContent !== serialized) {
            orderNode.textContent = serialized;
            saveState();
        }
    }
}

function syncTileOrderFromXML() {
    if (!stateDoc) return;
    const orderNode = stateDoc.querySelector('tileOrder');
    if (orderNode && orderNode.textContent.trim()) {
        const fromXml = normalizeTileOrder(orderNode.textContent.split(','));
        const serializedXml = fromXml.join(',');
        if (serializedXml !== currentTileOrder.join(',')) {
            applyTileOrderToDOM(fromXml, false);
            try {
                localStorage.setItem(TILE_ORDER_STORAGE_KEY, JSON.stringify(fromXml));
            } catch (e) {}
        }
    }
}

function loadInitialTileOrder() {
    let initialOrder = null;
    const xmlNode = stateDoc ? stateDoc.querySelector('tileOrder') : null;
    if (xmlNode && xmlNode.textContent.trim()) {
        initialOrder = normalizeTileOrder(xmlNode.textContent.split(','));
    } else {
        try {
            const raw = localStorage.getItem(TILE_ORDER_STORAGE_KEY);
            if (raw) {
                initialOrder = normalizeTileOrder(JSON.parse(raw));
            }
        } catch (e) {}
    }
    if (initialOrder) {
        applyTileOrderToDOM(initialOrder, false);
    } else {
        currentTileOrder = getTileOrderFromDOM();
        updateTileMoveButtonStates();
    }
}

function announceTileMove(message) {
    if (!dom.tileReorderLiveRegion) return;
    clearTimeout(tileAnnounceTimer);
    dom.tileReorderLiveRegion.textContent = '';
    tileAnnounceTimer = setTimeout(() => {
        dom.tileReorderLiveRegion.textContent = message;
    }, 120);
}

function setLayoutEditMode(enabled) {
    document.body.classList.toggle('layout-edit-mode', enabled);
    if (dom.layoutEditBanner) {
        dom.layoutEditBanner.hidden = !enabled;
    }
    if (dom.toggleLayoutEditBtn) {
        dom.toggleLayoutEditBtn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    }
    updateTileMoveButtonStates();
}

function moveTileByOffset(tile, delta, restoreSelector = null) {
    if (!dom.dashboardMain || !tile) return false;
    const tiles = getTileElements();
    const oldIndex = tiles.indexOf(tile);
    const newIndex = oldIndex + delta;
    if (oldIndex < 0 || newIndex < 0 || newIndex >= tiles.length) return false;

    const oldRects = new Map();
    if (!prefersReducedMotion()) {
        tiles.forEach((el) => {
            el.getAnimations().forEach((a) => a.finish());
            oldRects.set(el, el.getBoundingClientRect());
        });
    }

    const refNode = delta < 0 ? tiles[newIndex] : (tiles[newIndex + 1] || getTileFooterAnchor());
    ignoringBlurDuringMove = true;
    moveNodeBefore(dom.dashboardMain, tile, refNode);
    const newOrder = getTileOrderFromDOM();
    saveTileOrder(newOrder, true);
    updateTileMoveButtonStates();

    tile.scrollIntoView({ block: 'nearest', inline: 'nearest' });

    if (restoreSelector) {
        let targetBtn = tile.querySelector(restoreSelector);
        if (targetBtn && targetBtn.disabled) {
            targetBtn = tile.querySelector(delta < 0 ? '.tile-move-down' : '.tile-move-up');
        }
        if (targetBtn) targetBtn.focus({ preventScroll: true });
    }
    setTimeout(() => { ignoringBlurDuringMove = false; }, 0);

    if (!prefersReducedMotion()) {
        tiles.forEach((el) => {
            const oldRect = oldRects.get(el);
            if (!oldRect) return;
            const newRect = el.getBoundingClientRect();
            const dy = oldRect.top - newRect.top;
            if (Math.abs(dy) > 0.5) {
                el.animate(
                    [{ translate: `0px ${dy}px` }, { translate: '0px 0px' }],
                    { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
                );
            }
        });
    }

    const label = tile.getAttribute('data-tile-label') || 'Kachel';
    announceTileMove(`${label} auf Position ${newIndex + 1} von ${tiles.length} verschoben.`);
    return true;
}

function releaseGrabbedTile(announce = true) {
    if (!grabbedTile) return;
    const handle = grabbedTile.querySelector('.tile-drag-handle');
    if (handle) handle.setAttribute('aria-pressed', 'false');
    grabbedTile.classList.remove('is-grabbed');
    if (announce) {
        const label = grabbedTile.getAttribute('data-tile-label') || 'Kachel';
        const pos = getTileElements().indexOf(grabbedTile) + 1;
        announceTileMove(`${label} auf Position ${pos} abgelegt.`);
    }
    grabbedTile = null;
    grabbedOriginalIndex = -1;
}

function clearDropMarker() {
    if (!dom.dashboardMain) return;
    dom.dashboardMain.removeAttribute('data-drop');
    dom.dashboardMain.style.removeProperty('--drop-x');
    dom.dashboardMain.style.removeProperty('--drop-y');
    dom.dashboardMain.style.removeProperty('--drop-w');
    dom.dashboardMain.style.removeProperty('--drop-h');
}

function findTileDropSpot(clientY, draggedTile) {
    const tiles = getTileElements();
    const draggedIndex = tiles.indexOf(draggedTile);
    let dropIndex = tiles.length;

    for (let i = 0; i < tiles.length; i++) {
        const rect = tiles[i].getBoundingClientRect();
        const midpoint = rect.top + rect.height / 2;
        if (clientY < midpoint) {
            dropIndex = i;
            break;
        }
    }

    const isNoOp = dropIndex === draggedIndex || dropIndex === draggedIndex + 1;
    if (isNoOp) {
        clearDropMarker();
        return { dropIndex, isNoOp: true, refNode: null };
    }

    const prevTile = dropIndex > 0 ? tiles[dropIndex - 1] : null;
    const nextTile = dropIndex < tiles.length ? tiles[dropIndex] : null;
    let lineY = 0;
    let lineX = 0;
    let lineW = 0;

    if (prevTile && nextTile) {
        const prevRect = prevTile.getBoundingClientRect();
        const nextRect = nextTile.getBoundingClientRect();
        lineY = (prevRect.bottom + nextRect.top) / 2;
        lineX = Math.min(prevRect.left, nextRect.left);
        lineW = Math.max(prevRect.width, nextRect.width);
    } else if (nextTile) {
        const nextRect = nextTile.getBoundingClientRect();
        lineY = Math.max(8, nextRect.top - 10);
        lineX = nextRect.left;
        lineW = nextRect.width;
    } else if (prevTile) {
        const prevRect = prevTile.getBoundingClientRect();
        lineY = Math.min(window.innerHeight - 8, prevRect.bottom + 10);
        lineX = prevRect.left;
        lineW = prevRect.width;
    }

    dom.dashboardMain.setAttribute('data-drop', 'true');
    dom.dashboardMain.style.setProperty('--drop-x', `${lineX}px`);
    dom.dashboardMain.style.setProperty('--drop-y', `${lineY}px`);
    dom.dashboardMain.style.setProperty('--drop-w', `${lineW}px`);

    const refNode = nextTile || getTileFooterAnchor();
    return { dropIndex, isNoOp: false, refNode };
}

function updateDragPosition() {
    if (!activeDrag) return;
    const { tile, startClientY, startScrollY, lastClientY } = activeDrag;
    const dy = (lastClientY - startClientY) + (window.scrollY - startScrollY);
    tile.style.translate = `0px ${dy}px`;
    activeDrag.dropInfo = findTileDropSpot(lastClientY, tile);
}

function stopDragAutoScroll() {
    if (activeDrag && activeDrag.rafId) {
        cancelAnimationFrame(activeDrag.rafId);
        activeDrag.rafId = null;
    }
}

function startDragAutoScroll() {
    if (!activeDrag || activeDrag.rafId) return;
    let lastTime = performance.now();

    const step = (now) => {
        if (!activeDrag) return;
        const dt = Math.min(48, now - lastTime) / 1000;
        lastTime = now;

        const y = activeDrag.lastClientY;
        const edgeZone = 90;
        let speed = 0;

        if (y < edgeZone) {
            const factor = Math.min(2, (edgeZone - y) / edgeZone);
            speed = -factor * 680;
        } else if (y > window.innerHeight - edgeZone) {
            const factor = Math.min(2, (y - (window.innerHeight - edgeZone)) / edgeZone);
            speed = factor * 680;
        }

        if (speed !== 0) {
            const before = window.scrollY;
            window.scrollBy(0, speed * dt);
            if (window.scrollY !== before) {
                updateDragPosition();
            }
        }
        activeDrag.rafId = requestAnimationFrame(step);
    };

    activeDrag.rafId = requestAnimationFrame(step);
}

function finishPointerDrag(cancelled = false) {
    if (!activeDrag) return;
    const drag = activeDrag;
    activeDrag = null;
    stopDragAutoScroll();
    clearDropMarker();
    document.documentElement.classList.remove('is-dragging-tile');

    const { tile, handle, pointerId, dropInfo } = drag;
    try {
        if (handle.hasPointerCapture(pointerId)) {
            handle.releasePointerCapture(pointerId);
        }
    } catch (e) {}

    document.removeEventListener('pointermove', onTilePointerMove);
    document.removeEventListener('pointerup', onTilePointerUp);
    document.removeEventListener('pointercancel', onTilePointerCancel);
    document.removeEventListener('keydown', onTileDragKeyCancel);

    const releasedRect = tile.getBoundingClientRect();
    const tiles = getTileElements();
    const oldRects = new Map();
    if (!prefersReducedMotion()) {
        tiles.forEach((el) => {
            if (el !== tile) {
                el.getAnimations().forEach((a) => a.finish());
                oldRects.set(el, el.getBoundingClientRect());
            }
        });
    }

    tile.style.translate = '';

    let moved = false;
    if (!cancelled && dropInfo && !dropInfo.isNoOp) {
        moveNodeBefore(dom.dashboardMain, tile, dropInfo.refNode);
        const newOrder = getTileOrderFromDOM();
        saveTileOrder(newOrder, true);
        updateTileMoveButtonStates();
        moved = true;

        const label = tile.getAttribute('data-tile-label') || 'Kachel';
        const pos = getTileElements().indexOf(tile) + 1;
        announceTileMove(`${label} auf Position ${pos} von ${tiles.length} verschoben.`);
    } else if (cancelled) {
        const label = tile.getAttribute('data-tile-label') || 'Kachel';
        announceTileMove(`Verschieben von ${label} abgebrochen.`);
    }

    const finalRect = tile.getBoundingClientRect();
    const deltaY = releasedRect.top - finalRect.top;

    if (!prefersReducedMotion() && Math.abs(deltaY) > 0.5) {
        const anim = tile.animate(
            [{ translate: `0px ${deltaY}px` }, { translate: '0px 0px' }],
            { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
        );
        anim.onfinish = () => {
            if (!activeDrag || activeDrag.tile !== tile) {
                tile.classList.remove('is-dragging');
            }
        };
    } else {
        tile.classList.remove('is-dragging');
    }

    if (moved && !prefersReducedMotion()) {
        tiles.forEach((el) => {
            if (el === tile) return;
            const oldRect = oldRects.get(el);
            if (!oldRect) return;
            const newRect = el.getBoundingClientRect();
            const dy = oldRect.top - newRect.top;
            if (Math.abs(dy) > 0.5) {
                el.animate(
                    [{ translate: `0px ${dy}px` }, { translate: '0px 0px' }],
                    { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
                );
            }
        });
    }
}

function onTilePointerMove(e) {
    if (!activeDrag || e.pointerId !== activeDrag.pointerId) return;
    activeDrag.lastClientY = e.clientY;
    updateDragPosition();
}

function onTilePointerUp(e) {
    if (!activeDrag || e.pointerId !== activeDrag.pointerId) return;
    finishPointerDrag(false);
}

function onTilePointerCancel(e) {
    if (!activeDrag || e.pointerId !== activeDrag.pointerId) return;
    finishPointerDrag(true);
}

function onTileDragKeyCancel(e) {
    if (e.key === 'Escape' && activeDrag) {
        e.preventDefault();
        finishPointerDrag(true);
    }
}

if (dom.dashboardMain) {
    // Explicit Up / Down buttons inside each tile
    dom.dashboardMain.addEventListener('click', (e) => {
        const moveBtn = e.target.closest('.tile-move-btn');
        if (!moveBtn || moveBtn.disabled) return;
        const tile = moveBtn.closest('.tile-card');
        if (!tile) return;
        const isUp = moveBtn.classList.contains('tile-move-up');
        moveTileByOffset(tile, isUp ? -1 : 1, isUp ? '.tile-move-up' : '.tile-move-down');
    });

    // Pointer drag start on dedicated drag handle
    dom.dashboardMain.addEventListener('pointerdown', (e) => {
        const handle = e.target.closest('.tile-drag-handle');
        if (!handle || e.button !== 0 || activeDrag) return;
        const tile = handle.closest('.tile-card');
        if (!tile) return;

        releaseGrabbedTile(false);
        e.preventDefault();
        tile.getAnimations().forEach((a) => a.finish());

        activeDrag = {
            tile,
            handle,
            pointerId: e.pointerId,
            startClientY: e.clientY,
            lastClientY: e.clientY,
            startScrollY: window.scrollY,
            dropInfo: null,
            rafId: null
        };

        try {
            handle.setPointerCapture(e.pointerId);
        } catch (err) {}

        tile.classList.add('is-dragging');
        document.documentElement.classList.add('is-dragging-tile');

        document.addEventListener('pointermove', onTilePointerMove);
        document.addEventListener('pointerup', onTilePointerUp);
        document.addEventListener('pointercancel', onTilePointerCancel);
        document.addEventListener('keydown', onTileDragKeyCancel);

        updateDragPosition();
        startDragAutoScroll();
    });

    dom.dashboardMain.addEventListener('lostpointercapture', (e) => {
        if (!activeDrag || e.pointerId !== activeDrag.pointerId) return;
        finishPointerDrag(true);
    });

    // Keyboard grab-move-drop mode on drag handle
    dom.dashboardMain.addEventListener('keydown', (e) => {
        const handle = e.target.closest('.tile-drag-handle');
        if (!handle) return;
        const tile = handle.closest('.tile-card');
        if (!tile) return;

        if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault();
            if (grabbedTile === tile) {
                releaseGrabbedTile(true);
            } else {
                releaseGrabbedTile(false);
                grabbedTile = tile;
                grabbedOriginalIndex = getTileElements().indexOf(tile);
                handle.setAttribute('aria-pressed', 'true');
                tile.classList.add('is-grabbed');
                const label = tile.getAttribute('data-tile-label') || 'Kachel';
                announceTileMove(`${label} aufgenommen (Position ${grabbedOriginalIndex + 1}). Pfeiltasten hoch/runter zum Verschieben, Leertaste zum Ablegen, Escape zum Abbrechen.`);
            }
            return;
        }

        if (grabbedTile !== tile) return;

        if (e.key === 'ArrowUp') {
            e.preventDefault();
            moveTileByOffset(tile, -1, '.tile-drag-handle');
        } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            moveTileByOffset(tile, 1, '.tile-drag-handle');
        } else if (e.key === 'Escape') {
            e.preventDefault();
            const currentIdx = getTileElements().indexOf(tile);
            if (grabbedOriginalIndex >= 0 && currentIdx !== grabbedOriginalIndex) {
                moveTileByOffset(tile, grabbedOriginalIndex - currentIdx, '.tile-drag-handle');
            }
            const label = tile.getAttribute('data-tile-label') || 'Kachel';
            releaseGrabbedTile(false);
            announceTileMove(`Verschieben von ${label} abgebrochen.`);
        }
    });

    dom.dashboardMain.addEventListener('focusout', (e) => {
        if (ignoringBlurDuringMove || !grabbedTile) return;
        const handle = e.target.closest('.tile-drag-handle');
        if (handle && grabbedTile.contains(handle)) {
            releaseGrabbedTile(true);
        }
    });
}

if (dom.toggleLayoutEditBtn) {
    dom.toggleLayoutEditBtn.addEventListener('click', () => {
        closeSidebar();
        const nextState = !document.body.classList.contains('layout-edit-mode');
        setLayoutEditMode(nextState);
        if (nextState && dom.layoutEditBanner) {
            dom.layoutEditBanner.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
    });
}

if (dom.doneLayoutEditBtn) {
    dom.doneLayoutEditBtn.addEventListener('click', () => {
        releaseGrabbedTile(false);
        setLayoutEditMode(false);
        if (typeof showToast === 'function') showToast('Kachel-Reihenfolge gespeichert');
    });
}

if (dom.resetTileOrderBtn) {
    dom.resetTileOrderBtn.addEventListener('click', () => {
        applyTileOrderToDOM(DEFAULT_TILE_ORDER, true);
        saveTileOrder(DEFAULT_TILE_ORDER, true);
        announceTileMove('Standard-Reihenfolge wiederhergestellt.');
        if (typeof showToast === 'function') showToast('Standard-Reihenfolge wiederhergestellt');
    });
}

loadInitialTileOrder();

// Initial Render
render();

// Falls Chart.js asynchron lädt (z. B. auf mobilen Browsern oder ohne Blockierung des Erst-Renderings)
window.__renderChartsIfReady = function () {
    if (typeof Chart !== 'undefined' && (!expensesChartInstance || !comparisonChartInstance)) {
        render();
    }
};
window.addEventListener('load', window.__renderChartsIfReady);

// --- Authentifizierung & der Cloud Sync Controller ---

const authDom = {
    authModal: document.getElementById('authModal'),
    openAuthModalBtn: document.getElementById('openAuthModalBtn'),
    closeAuthModalBtn: document.getElementById('closeAuthModalBtn'),
    modalTabsHeader: document.getElementById('modalTabsHeader'),
    tabLoginBtn: document.getElementById('tabLoginBtn'),
    tabRegisterBtn: document.getElementById('tabRegisterBtn'),
    
    // Forms
    loginForm: document.getElementById('loginForm'),
    registerForm: document.getElementById('registerForm'),
    forgotPasswordForm: document.getElementById('forgotPasswordForm'),
    resetPasswordForm: document.getElementById('resetPasswordForm'),
    
    // Login
    loginUsername: document.getElementById('loginUsername'),
    loginPassword: document.getElementById('loginPassword'),
    loginSubmitBtn: document.getElementById('loginSubmitBtn'),
    forgotPasswordLink: document.getElementById('forgotPasswordLink'),
    
    // Register
    regUsername: document.getElementById('regUsername'),
    regEmail: document.getElementById('regEmail'),
    regPassword: document.getElementById('regPassword'),
    regPasswordConfirm: document.getElementById('regPasswordConfirm'),
    regSubmitBtn: document.getElementById('regSubmitBtn'),
    
    // Forgot / Reset
    forgotEmail: document.getElementById('forgotEmail'),
    forgotSubmitBtn: document.getElementById('forgotSubmitBtn'),
    backToLoginFromForgot: document.getElementById('backToLoginFromForgot'),
    resetCode: document.getElementById('resetCode'),
    resetNewPassword: document.getElementById('resetNewPassword'),
    resetNewPasswordConfirm: document.getElementById('resetNewPasswordConfirm'),
    resetSubmitBtn: document.getElementById('resetSubmitBtn'),
    backToLoginFromReset: document.getElementById('backToLoginFromReset'),
    
    // Messages & State
    authErrorMsg: document.getElementById('authErrorMsg'),
    authSuccessMsg: document.getElementById('authSuccessMsg'),
    authStateLoggedOut: document.getElementById('authStateLoggedOut'),
    authStateLoggedIn: document.getElementById('authStateLoggedIn'),
    authUsername: document.getElementById('authUsername'),
    syncStatusBadge: document.getElementById('syncStatusBadge'),
    manualSyncBtn: document.getElementById('manualSyncBtn'),
    logoutBtn: document.getElementById('logoutBtn'),
    toast: document.getElementById('appToast'),

    // Sidebar & Header Burger
    openSidebarBtn: document.getElementById('openSidebarBtn'),
    closeSidebarBtn: document.getElementById('closeSidebarBtn'),
    sidebarBackdrop: document.getElementById('sidebarBackdrop'),
    appSidebar: document.getElementById('appSidebar'),
    headerQuickAuthBtn: document.getElementById('headerQuickAuthBtn'),
    headerAccountName: document.getElementById('headerAccountName'),
    burgerStatusDot: document.getElementById('burgerStatusDot'),

    // Scenario Bar & Modals
    scenarioBar: document.getElementById('scenarioBar'),
    scenarioSelect: document.getElementById('scenarioSelect'),
    newScenarioBtn: document.getElementById('newScenarioBtn'),
    renameScenarioBtn: document.getElementById('renameScenarioBtn'),
    deleteScenarioBtn: document.getElementById('deleteScenarioBtn'),
    
    newScenarioModal: document.getElementById('newScenarioModal'),
    closeNewScenarioModalBtn: document.getElementById('closeNewScenarioModalBtn'),
    newScenarioForm: document.getElementById('newScenarioForm'),
    newScenarioName: document.getElementById('newScenarioName'),
    cancelNewScenarioBtn: document.getElementById('cancelNewScenarioBtn'),
    submitNewScenarioBtn: document.getElementById('submitNewScenarioBtn'),
    
    renameScenarioModal: document.getElementById('renameScenarioModal'),
    closeRenameScenarioModalBtn: document.getElementById('closeRenameScenarioModalBtn'),
    renameScenarioForm: document.getElementById('renameScenarioForm'),
    renameScenarioInput: document.getElementById('renameScenarioInput'),
    cancelRenameScenarioBtn: document.getElementById('cancelRenameScenarioBtn'),
    submitRenameScenarioBtn: document.getElementById('submitRenameScenarioBtn')
};

// Toast notification helper
function showToast(message, duration = 3000) {
    if (!authDom.toast) return;
    authDom.toast.textContent = message;
    authDom.toast.classList.add('visible');
    setTimeout(() => {
        authDom.toast.classList.remove('visible');
    }, duration);
}

// ===== Theme Controller (Standard Orange + alle 7 Lerntoolbox-Themes) =====
const THEME_META_COLORS = {
    orange: '#ff8c00',
    light: '#ffffff',
    dark: '#00255e',
    gray: '#f0f0f0',
    'dark-gray': '#333333',
    webuntis: '#f8fafc',
    'mrgoldsmitt-light': '#f8f9fa',
    'mrgoldsmitt-dark': '#000000'
};

function applyTheme(theme, persist = true) {
    const validTheme = Object.prototype.hasOwnProperty.call(THEME_META_COLORS, theme) ? theme : 'orange';
    document.documentElement.setAttribute('data-theme', validTheme);
    document.body.setAttribute('data-theme', validTheme);

    // Theme-Color Meta-Tag für PWA / Browser-Statusleiste aktualisieren
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
        themeMeta.setAttribute('content', THEME_META_COLORS[validTheme] || '#ff8c00');
    }

    // Aktiven Button im Theme-Grid markieren
    document.querySelectorAll('.theme-option-btn').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-theme-choice') === validTheme);
    });

    // Diagrammfarben an das Theme anpassen
    chartColors = chartPalettes[validTheme] || chartPalettes.orange;

    if (persist) {
        try {
            localStorage.setItem('ausgabenrechner_theme', validTheme);
        } catch (e) {}
    }

    // Charts & Legende sofort neu einfärben
    if (typeof render === 'function' && (expensesChartInstance || comparisonChartInstance)) {
        render();
    }
}

function initThemeController() {
    let savedTheme = 'orange';
    try {
        const stored = localStorage.getItem('ausgabenrechner_theme');
        if (stored && Object.prototype.hasOwnProperty.call(THEME_META_COLORS, stored)) {
            savedTheme = stored;
        }
    } catch (e) {}

    applyTheme(savedTheme, false);

    document.querySelectorAll('.theme-option-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const chosen = btn.getAttribute('data-theme-choice');
            if (chosen) applyTheme(chosen, true);
        });
    });
}

// ===== Sidebar Controller inkl. Finger-Wischgeste (PWA) =====
let isSidebarOpen = false;
let sidebarSnapping = false;
let sidebarSnapTimer = null;
let sidebarSnapCleanup = null;
let lastSidebarDragEndTime = 0;

const SIDEBAR_EDGE_ZONE_PX = 48;
const SIDEBAR_STRICT_EDGE_PX = 18;
const SIDEBAR_LOCK_DISTANCE_PX = 8;
const SIDEBAR_DIRECTION_RATIO = 1.15;
const SIDEBAR_OPEN_THRESHOLD = 0.35;
const SIDEBAR_CLOSE_THRESHOLD = 0.65;
const SIDEBAR_FLICK_VELOCITY = 0.35; // px/ms
const SIDEBAR_SNAP_DURATION_MS = 280;

const sidebarDrag = {
    active: false,
    isDragging: false,
    caughtMidSnap: false,
    touchId: null,
    mode: 'open',
    startX: 0,
    startY: 0,
    lastX: 0,
    lastTime: 0,
    velocityX: 0,
    hasVelocitySample: false,
    sidebarWidth: 320,
    initialProgress: 0,
    currentProgress: 0
};

function clearSidebarSnapTimer() {
    if (sidebarSnapTimer) {
        clearTimeout(sidebarSnapTimer);
        sidebarSnapTimer = null;
    }
    if (sidebarSnapCleanup) {
        sidebarSnapCleanup();
        sidebarSnapCleanup = null;
    }
}

function resetSidebarInlineStyles() {
    const sidebar = authDom.appSidebar;
    const backdrop = authDom.sidebarBackdrop;
    if (sidebar) {
        sidebar.classList.remove('is-dragging', 'is-snapping');
        sidebar.style.transform = '';
        sidebar.style.transition = '';
        sidebar.style.pointerEvents = '';
    }
    if (backdrop) {
        backdrop.classList.remove('is-dragging', 'is-snapping');
        backdrop.style.opacity = '';
        backdrop.style.visibility = '';
        backdrop.style.transition = '';
        backdrop.style.pointerEvents = '';
    }
}

function applySidebarDragProgress(progress, width) {
    const clamped = Math.max(0, Math.min(1, progress));
    const tx = -width * (1 - clamped);
    if (authDom.appSidebar) {
        authDom.appSidebar.style.transform = `translate3d(${tx}px, 0, 0)`;
    }
    if (authDom.sidebarBackdrop) {
        authDom.sidebarBackdrop.style.opacity = String(clamped);
        authDom.sidebarBackdrop.style.visibility = clamped > 0.001 ? 'visible' : 'hidden';
    }
}

function setSidebarOpenState(open, { keepSnap = false } = {}) {
    isSidebarOpen = Boolean(open);
    if (authDom.appSidebar) {
        authDom.appSidebar.classList.toggle('open', isSidebarOpen);
    }
    if (authDom.sidebarBackdrop) {
        authDom.sidebarBackdrop.classList.toggle('active', isSidebarOpen);
    }
    if (!keepSnap) {
        resetSidebarInlineStyles();
    }
}

function openSidebar() {
    clearSidebarSnapTimer();
    sidebarSnapping = false;
    setSidebarOpenState(true);
}

function closeSidebar() {
    clearSidebarSnapTimer();
    sidebarSnapping = false;
    setSidebarOpenState(false);
}

function startSidebarSnapAnimation(targetOpen, width) {
    const sidebar = authDom.appSidebar;
    const backdrop = authDom.sidebarBackdrop;
    if (!sidebar || !backdrop) {
        setSidebarOpenState(targetOpen);
        return;
    }

    clearSidebarSnapTimer();
    sidebarSnapping = true;

    const prefersReduced = typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
        sidebarSnapping = false;
        setSidebarOpenState(targetOpen);
        return;
    }

    sidebar.classList.remove('is-dragging');
    backdrop.classList.remove('is-dragging');
    sidebar.classList.add('is-snapping');
    backdrop.classList.add('is-snapping');
    sidebar.style.transition = '';
    backdrop.style.transition = '';
    sidebar.style.transform = '';
    backdrop.style.opacity = '';
    backdrop.style.visibility = '';
    sidebar.style.pointerEvents = '';
    backdrop.style.pointerEvents = '';

    // Reflow für sauberen Übergang
    void sidebar.offsetWidth;

    const finishSnap = () => {
        clearSidebarSnapTimer();
        sidebarSnapping = false;
        resetSidebarInlineStyles();
    };

    const onTransitionEnd = (ev) => {
        if (ev.target === sidebar && ev.propertyName === 'transform') {
            finishSnap();
        }
    };

    sidebar.addEventListener('transitionend', onTransitionEnd);
    sidebarSnapCleanup = () => sidebar.removeEventListener('transitionend', onTransitionEnd);
    sidebarSnapTimer = setTimeout(finishSnap, SIDEBAR_SNAP_DURATION_MS + 60);

    setSidebarOpenState(targetOpen, { keepSnap: true });
}

function isSidebarGestureBlocked(target) {
    // Keine Wischgeste öffnen, wenn ein Modal offen ist
    const anyModalOpen = [authDom.authModal, authDom.newScenarioModal, authDom.renameScenarioModal]
        .some(el => el && el.classList.contains('active'));
    if (anyModalOpen) return true;

    // Nicht auf Formulareingaben starten
    const el = target && target.nodeType === 1 ? target : target?.parentElement;
    if (el && el.closest('input, textarea, select')) return true;
    return false;
}

function hasScrolledHorizontalAncestor(target) {
    let el = target && target.nodeType === 1 ? target : target?.parentElement;
    while (el && el !== document.body && el !== document.documentElement) {
        if (el.scrollWidth > el.clientWidth + 2 && el.scrollLeft > 0) {
            const ox = window.getComputedStyle(el).overflowX;
            if (ox === 'auto' || ox === 'scroll') return true;
        }
        el = el.parentElement;
    }
    return false;
}

function handleSidebarTouchStart(e) {
    if (!e.touches || e.touches.length !== 1) return;
    const sidebar = authDom.appSidebar;
    const backdrop = authDom.sidebarBackdrop;
    if (!sidebar || !backdrop) return;

    const touch = e.touches[0];
    const sidebarWidth = sidebar.offsetWidth || Math.min(320, Math.round(window.innerWidth * 0.85));
    const rectLeft = sidebar.getBoundingClientRect().left;
    const visualProgress = Math.max(0, Math.min(1, 1 + rectLeft / sidebarWidth));

    let mode = 'open';
    let caughtMidSnap = false;

    if (isSidebarOpen || sidebarSnapping) {
        const insideDrawer = sidebar.contains(e.target) || backdrop.contains(e.target) ||
            (sidebarSnapping && touch.clientX <= sidebarWidth + 40);
        if (!insideDrawer) return;

        if (sidebarSnapping) {
            caughtMidSnap = true;
            clearSidebarSnapTimer();
            sidebarSnapping = false;
            sidebar.classList.remove('is-snapping');
            backdrop.classList.remove('is-snapping');
            sidebar.style.transition = 'none';
            backdrop.style.transition = 'none';
            applySidebarDragProgress(visualProgress, sidebarWidth);
        }

        mode = visualProgress > 0.5 ? 'close' : 'open';
    } else {
        if (isSidebarGestureBlocked(e.target)) return;
        // Vom linken Rand oder bei horizontaler Wischgeste (ohne gescrollten Bereich)
        if (touch.clientX > SIDEBAR_EDGE_ZONE_PX) return;
        if (touch.clientX > SIDEBAR_STRICT_EDGE_PX && hasScrolledHorizontalAncestor(e.target)) return;
        mode = 'open';
    }

    sidebarDrag.active = true;
    sidebarDrag.isDragging = false;
    sidebarDrag.caughtMidSnap = caughtMidSnap;
    sidebarDrag.touchId = touch.identifier;
    sidebarDrag.mode = mode;
    sidebarDrag.startX = touch.clientX;
    sidebarDrag.startY = touch.clientY;
    sidebarDrag.lastX = touch.clientX;
    sidebarDrag.lastTime = performance.now();
    sidebarDrag.velocityX = 0;
    sidebarDrag.hasVelocitySample = false;
    sidebarDrag.sidebarWidth = sidebarWidth;
    sidebarDrag.initialProgress = isSidebarOpen || caughtMidSnap ? visualProgress : 0;
    sidebarDrag.currentProgress = sidebarDrag.initialProgress;
}

function handleSidebarTouchMove(e) {
    if (!sidebarDrag.active) return;

    if (e.touches.length > 1) {
        finishSidebarDrag(e, true);
        return;
    }

    const touch = Array.from(e.touches).find(t => t.identifier === sidebarDrag.touchId);
    if (!touch) return;

    const dx = touch.clientX - sidebarDrag.startX;
    const dy = touch.clientY - sidebarDrag.startY;

    if (!sidebarDrag.isDragging) {
        if (Math.hypot(dx, dy) < SIDEBAR_LOCK_DISTANCE_PX) return;

        if (Math.abs(dx) < Math.abs(dy) * SIDEBAR_DIRECTION_RATIO) {
            sidebarDrag.active = false;
            sidebarDrag.touchId = null;
            if (sidebarDrag.caughtMidSnap) {
                sidebarDrag.caughtMidSnap = false;
                startSidebarSnapAnimation(isSidebarOpen, sidebarDrag.sidebarWidth);
            }
            return;
        }

        if (sidebarDrag.initialProgress === 0 && dx <= 0) {
            sidebarDrag.active = false;
            sidebarDrag.touchId = null;
            return;
        }
        if (sidebarDrag.initialProgress === 1 && dx >= 0) {
            sidebarDrag.active = false;
            sidebarDrag.touchId = null;
            return;
        }

        sidebarDrag.isDragging = true;

        const activeEl = document.activeElement;
        if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'SELECT')) {
            activeEl.blur?.();
        }

        if (authDom.appSidebar) {
            authDom.appSidebar.classList.remove('is-snapping');
            authDom.appSidebar.classList.add('is-dragging');
            authDom.appSidebar.style.transition = 'none';
            authDom.appSidebar.style.pointerEvents = 'auto';
        }
        if (authDom.sidebarBackdrop) {
            authDom.sidebarBackdrop.classList.remove('is-snapping');
            authDom.sidebarBackdrop.classList.add('is-dragging');
            authDom.sidebarBackdrop.style.transition = 'none';
            authDom.sidebarBackdrop.style.visibility = 'visible';
            authDom.sidebarBackdrop.style.pointerEvents = 'auto';
        }
    }

    if (e.cancelable) {
        e.preventDefault();
    }

    const now = performance.now();
    const dt = now - sidebarDrag.lastTime;
    if (dt > 0) {
        const instantV = (touch.clientX - sidebarDrag.lastX) / dt;
        sidebarDrag.velocityX = sidebarDrag.hasVelocitySample
            ? sidebarDrag.velocityX * 0.4 + instantV * 0.6
            : instantV;
        sidebarDrag.hasVelocitySample = true;
        sidebarDrag.lastX = touch.clientX;
        sidebarDrag.lastTime = now;
    }

    const progress = Math.max(0, Math.min(1, sidebarDrag.initialProgress + dx / sidebarDrag.sidebarWidth));
    sidebarDrag.currentProgress = progress;
    applySidebarDragProgress(progress, sidebarDrag.sidebarWidth);
}

function finishSidebarDrag(e, isCancelled) {
    if (!sidebarDrag.active) return;

    if (e && (e.type === 'touchend' || e.type === 'touchcancel')) {
        const changed = e.changedTouches
            ? Array.from(e.changedTouches).find(t => t.identifier === sidebarDrag.touchId)
            : null;
        if (!changed) return;
    }

    const wasDragging = sidebarDrag.isDragging;
    const caughtMidSnap = sidebarDrag.caughtMidSnap;
    const mode = sidebarDrag.mode;
    const lastTime = sidebarDrag.lastTime;
    const velocityX = sidebarDrag.velocityX;
    const sidebarWidth = sidebarDrag.sidebarWidth;
    const currentProgress = sidebarDrag.currentProgress;

    sidebarDrag.active = false;
    sidebarDrag.isDragging = false;
    sidebarDrag.caughtMidSnap = false;
    sidebarDrag.touchId = null;

    if (!wasDragging) {
        if (caughtMidSnap) {
            startSidebarSnapAnimation(isSidebarOpen, sidebarWidth);
        }
        return;
    }

    lastSidebarDragEndTime = performance.now();
    const effectiveVelocityX = performance.now() - lastTime > 120 ? 0 : velocityX;

    let targetOpen;
    if (isCancelled) {
        targetOpen = isSidebarOpen;
    } else if (effectiveVelocityX > SIDEBAR_FLICK_VELOCITY && currentProgress > 0.08) {
        targetOpen = true;
    } else if (effectiveVelocityX < -SIDEBAR_FLICK_VELOCITY && currentProgress < 0.92) {
        targetOpen = false;
    } else if (mode === 'open') {
        targetOpen = currentProgress >= SIDEBAR_OPEN_THRESHOLD;
    } else {
        targetOpen = currentProgress > SIDEBAR_CLOSE_THRESHOLD;
    }

    const alreadyAtTarget =
        (targetOpen && currentProgress >= 0.999) ||
        (!targetOpen && currentProgress <= 0.001);

    if (alreadyAtTarget) {
        if (targetOpen === isSidebarOpen) {
            resetSidebarInlineStyles();
        } else {
            sidebarSnapping = false;
            setSidebarOpenState(targetOpen);
        }
        return;
    }

    startSidebarSnapAnimation(targetOpen, sidebarWidth);
}

window.addEventListener('touchstart', handleSidebarTouchStart, { passive: true });
window.addEventListener('touchmove', handleSidebarTouchMove, { passive: false });
window.addEventListener('touchend', (e) => finishSidebarDrag(e, false), { passive: true });
window.addEventListener('touchcancel', (e) => finishSidebarDrag(e, true), { passive: true });
window.addEventListener('click', (e) => {
    if (performance.now() - lastSidebarDragEndTime < 100) {
        e.preventDefault();
        e.stopPropagation();
    }
}, { capture: true });

// Theme-Controller initialisieren
initThemeController();

// Event Listeners for Sidebar
if (authDom.openSidebarBtn) {
    authDom.openSidebarBtn.addEventListener('click', openSidebar);
}
if (authDom.headerQuickAuthBtn) {
    authDom.headerQuickAuthBtn.addEventListener('click', openSidebar);
}
if (authDom.closeSidebarBtn) {
    authDom.closeSidebarBtn.addEventListener('click', closeSidebar);
}
if (authDom.sidebarBackdrop) {
    authDom.sidebarBackdrop.addEventListener('click', closeSidebar);
}

// Close sidebar / modals / inline edit on Escape key
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        setFabMenuOpen(false);
        closeSidebar();
        if (authDom.authModal) authDom.authModal.classList.remove('active');
        if (authDom.newScenarioModal) authDom.newScenarioModal.classList.remove('active');
        if (authDom.renameScenarioModal) authDom.renameScenarioModal.classList.remove('active');
        if (editingIncomeId || editingExpenseId) {
            editingIncomeId = null;
            editingExpenseId = null;
            render();
        }
    }
});

// Update UI based on authentication state
function updateAuthUI(user) {
    if (user) {
        if (authDom.authStateLoggedOut) authDom.authStateLoggedOut.style.display = 'none';
        if (authDom.authStateLoggedIn) authDom.authStateLoggedIn.style.display = 'block';
        if (authDom.authUsername) authDom.authUsername.textContent = user.username;
        if (authDom.openAuthModalBtn) authDom.openAuthModalBtn.style.display = 'none';
        if (authDom.manualSyncBtn) authDom.manualSyncBtn.style.display = 'block';
        if (authDom.logoutBtn) authDom.logoutBtn.style.display = 'block';
        if (authDom.scenarioBar) authDom.scenarioBar.style.display = 'block';

        if (authDom.headerAccountName) authDom.headerAccountName.textContent = user.username;
        if (authDom.headerQuickAuthBtn) authDom.headerQuickAuthBtn.title = 'Konto: ' + user.username;
        if (authDom.burgerStatusDot) {
            authDom.burgerStatusDot.style.display = 'block';
            authDom.burgerStatusDot.style.backgroundColor = '#28a745';
        }
    } else {
        if (authDom.authStateLoggedOut) authDom.authStateLoggedOut.style.display = 'block';
        if (authDom.authStateLoggedIn) authDom.authStateLoggedIn.style.display = 'none';
        if (authDom.openAuthModalBtn) authDom.openAuthModalBtn.style.display = 'block';
        if (authDom.manualSyncBtn) authDom.manualSyncBtn.style.display = 'none';
        if (authDom.logoutBtn) authDom.logoutBtn.style.display = 'none';
        if (authDom.scenarioBar) authDom.scenarioBar.style.display = 'none';

        if (authDom.headerAccountName) authDom.headerAccountName.textContent = 'Anmelden';
        if (authDom.headerQuickAuthBtn) authDom.headerQuickAuthBtn.title = 'Konto & Menü';
        if (authDom.burgerStatusDot) {
            authDom.burgerStatusDot.style.display = 'none';
        }
    }
}

function showAuthError(msg) {
    if (authDom.authErrorMsg) {
        authDom.authErrorMsg.textContent = msg;
        authDom.authErrorMsg.style.display = 'block';
    }
    if (authDom.authSuccessMsg) {
        authDom.authSuccessMsg.style.display = 'none';
    }
}

function showAuthSuccess(msg) {
    if (authDom.authSuccessMsg) {
        authDom.authSuccessMsg.textContent = msg;
        authDom.authSuccessMsg.style.display = 'block';
    }
    if (authDom.authErrorMsg) {
        authDom.authErrorMsg.style.display = 'none';
    }
}

function clearAuthMessages() {
    if (authDom.authErrorMsg) authDom.authErrorMsg.style.display = 'none';
    if (authDom.authSuccessMsg) authDom.authSuccessMsg.style.display = 'none';
}

function resetAuthModalViews() {
    clearAuthMessages();
    if (authDom.modalTabsHeader) authDom.modalTabsHeader.style.display = 'flex';
    if (authDom.loginForm) authDom.loginForm.style.display = 'flex';
    if (authDom.registerForm) authDom.registerForm.style.display = 'none';
    if (authDom.forgotPasswordForm) authDom.forgotPasswordForm.style.display = 'none';
    if (authDom.resetPasswordForm) authDom.resetPasswordForm.style.display = 'none';
    if (authDom.tabLoginBtn) authDom.tabLoginBtn.classList.add('active');
    if (authDom.tabRegisterBtn) authDom.tabRegisterBtn.classList.remove('active');
}

// Modal open / close
if (authDom.openAuthModalBtn) {
    authDom.openAuthModalBtn.addEventListener('click', () => {
        closeSidebar();
        resetAuthModalViews();
        authDom.authModal.classList.add('active');
        authDom.loginUsername.focus();
    });
}

if (authDom.closeAuthModalBtn) {
    authDom.closeAuthModalBtn.addEventListener('click', () => {
        authDom.authModal.classList.remove('active');
    });
}

if (authDom.authModal) {
    authDom.authModal.addEventListener('click', (e) => {
        if (e.target === authDom.authModal) {
            authDom.authModal.classList.remove('active');
        }
    });
}

// Tab Switching
if (authDom.tabLoginBtn && authDom.tabRegisterBtn) {
    authDom.tabLoginBtn.addEventListener('click', () => {
        authDom.tabLoginBtn.classList.add('active');
        authDom.tabRegisterBtn.classList.remove('active');
        authDom.loginForm.style.display = 'flex';
        authDom.registerForm.style.display = 'none';
        authDom.forgotPasswordForm.style.display = 'none';
        authDom.resetPasswordForm.style.display = 'none';
        clearAuthMessages();
    });

    authDom.tabRegisterBtn.addEventListener('click', () => {
        authDom.tabRegisterBtn.classList.add('active');
        authDom.tabLoginBtn.classList.remove('active');
        authDom.registerForm.style.display = 'flex';
        authDom.loginForm.style.display = 'none';
        authDom.forgotPasswordForm.style.display = 'none';
        authDom.resetPasswordForm.style.display = 'none';
        clearAuthMessages();
    });
}

// Password Reset Views
if (authDom.forgotPasswordLink) {
    authDom.forgotPasswordLink.addEventListener('click', (e) => {
        e.preventDefault();
        clearAuthMessages();
        authDom.modalTabsHeader.style.display = 'none';
        authDom.loginForm.style.display = 'none';
        authDom.registerForm.style.display = 'none';
        authDom.forgotPasswordForm.style.display = 'flex';
        authDom.resetPasswordForm.style.display = 'none';
        authDom.forgotEmail.focus();
    });
}

if (authDom.backToLoginFromForgot) {
    authDom.backToLoginFromForgot.addEventListener('click', (e) => {
        e.preventDefault();
        resetAuthModalViews();
    });
}

if (authDom.backToLoginFromReset) {
    authDom.backToLoginFromReset.addEventListener('click', (e) => {
        e.preventDefault();
        resetAuthModalViews();
    });
}

// Forgot Password Request Code
if (authDom.forgotPasswordForm) {
    authDom.forgotPasswordForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        clearAuthMessages();
        const email = authDom.forgotEmail.value.trim();
        if (!email) {
            showAuthError("Bitte E-Mail-Adresse eingeben.");
            return;
        }

        authDom.forgotSubmitBtn.disabled = true;
        authDom.forgotSubmitBtn.textContent = "Code wird angefordert...";

        try {
            const res = await window.CryptoSync.requestPasswordReset(email);
            showAuthSuccess(res.message);
            authDom.forgotPasswordForm.style.display = 'none';
            authDom.resetPasswordForm.style.display = 'flex';
            authDom.resetNewPassword.focus();
        } catch (err) {
            showAuthError(err.message || "Fehler beim Anfordern des Codes.");
        } finally {
            authDom.forgotSubmitBtn.disabled = false;
            authDom.forgotSubmitBtn.textContent = "Reset-Code anfordern";
        }
    });
}

// Reset Password with Code
if (authDom.resetPasswordForm) {
    authDom.resetPasswordForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        clearAuthMessages();

        const email = authDom.forgotEmail.value.trim();
        const code = authDom.resetCode.value.trim();
        const newPass = authDom.resetNewPassword.value;
        const confirmPass = authDom.resetNewPasswordConfirm.value;

        if (newPass !== confirmPass) {
            showAuthError("Die Passwörter stimmen nicht überein.");
            return;
        }

        if (newPass.length < 6) {
            showAuthError("Das Passwort muss mindestens 6 Zeichen lang sein.");
            return;
        }

        authDom.resetSubmitBtn.disabled = true;
        authDom.resetSubmitBtn.textContent = "Passwort wird geändert...";

        try {
            const user = await window.CryptoSync.resetPassword(email, code, newPass);
            updateAuthUI(user);
            await loadActiveScenarioIntoApp();
            authDom.authModal.classList.remove('active');
            showToast("Passwort erfolgreich geändert! Sie sind nun angemeldet.");
        } catch (err) {
            showAuthError(err.message || "Passwort-Reset fehlgeschlagen.");
        } finally {
            authDom.resetSubmitBtn.disabled = false;
            authDom.resetSubmitBtn.textContent = "Passwort ändern & Anmelden";
        }
    });
}

// Login Handler
if (authDom.loginForm) {
    authDom.loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        clearAuthMessages();

        const username = authDom.loginUsername.value.trim();
        const password = authDom.loginPassword.value;

        if (!username || !password) {
            showAuthError("Bitte Benutzername/E-Mail und Passwort eingeben.");
            return;
        }

        authDom.loginSubmitBtn.disabled = true;
        authDom.loginSubmitBtn.textContent = "Wird angemeldet & entschlüsselt...";

        try {
            const user = await window.CryptoSync.login(username, password);
            updateAuthUI(user);

            await loadActiveScenarioIntoApp();

            authDom.authModal.classList.remove('active');
            authDom.loginPassword.value = '';
            showToast(`Willkommen, ${user.username}!`);
        } catch (err) {
            showAuthError(err.message || "Anmeldung fehlgeschlagen.");
        } finally {
            authDom.loginSubmitBtn.disabled = false;
            authDom.loginSubmitBtn.textContent = "Anmelden & Daten laden";
        }
    });
}

// Register Handler
if (authDom.registerForm) {
    authDom.registerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        clearAuthMessages();

        const username = authDom.regUsername.value.trim();
        const email = authDom.regEmail ? authDom.regEmail.value.trim() : null;
        const password = authDom.regPassword.value;
        const confirm = authDom.regPasswordConfirm.value;

        if (password !== confirm) {
            showAuthError("Die Passwörter stimmen nicht überein.");
            return;
        }

        if (password.length < 6) {
            showAuthError("Das Passwort muss mindestens 6 Zeichen lang sein.");
            return;
        }

        authDom.regSubmitBtn.disabled = true;
        authDom.regSubmitBtn.textContent = "Verschlüsselung wird eingerichtet...";

        try {
            const currentXml = serializer.serializeToString(stateDoc);
            const user = await window.CryptoSync.register(username, password, email, currentXml);
            updateAuthUI(user);

            await window.CryptoSync.loadScenarios();

            authDom.authModal.classList.remove('active');
            authDom.regPassword.value = '';
            authDom.regPasswordConfirm.value = '';
            showToast(`Konto erfolgreich erstellt! Verschlüsselung aktiv.`);
        } catch (err) {
            showAuthError(err.message || "Registrierung fehlgeschlagen.");
        } finally {
            authDom.regSubmitBtn.disabled = false;
            authDom.regSubmitBtn.textContent = "Konto erstellen & Verschlüsselung aktivieren";
        }
    });
}

// Logout Handler
if (authDom.logoutBtn) {
    authDom.logoutBtn.addEventListener('click', async () => {
        if (!confirm("Möchten Sie sich wirklich abmelden?")) return;

        await window.CryptoSync.logout();
        updateAuthUI(null);

        // Bildschirm leeren / auf Ausgangszustand zurücksetzen
        stateDoc = parser.parseFromString(initialStateXML, "application/xml");
        localStorage.removeItem('ausgabenrechner_state');
        addCategoryXML("Miete");
        addCategoryXML("Lebensmittel");
        addCategoryXML("Freizeit");
        addCategoryXML("Mobilität");
        addCategoryXML("Sparen");
        render();

        showToast("Erfolgreich abgemeldet.");
    });
}

// Manual Sync Button
if (authDom.manualSyncBtn) {
    authDom.manualSyncBtn.addEventListener('click', async () => {
        const currentXml = serializer.serializeToString(stateDoc);
        const success = await window.CryptoSync.saveCloudData(currentXml);
        if (success) {
            showToast("Daten erfolgreich verschlüsselt in der Cloud gesichert.");
        } else {
            showToast("Fehler beim Synchronisieren.");
        }
    });
}

// --- Szenarien-Steuerung (UI & Interaktion) ---

function updateScenarioSelect(scenarios, activeId) {
    if (!authDom.scenarioSelect) return;
    authDom.scenarioSelect.innerHTML = '';

    scenarios.forEach(sc => {
        const opt = document.createElement('option');
        opt.value = sc.id;
        opt.textContent = sc.name;
        if (sc.id === activeId) opt.selected = true;
        authDom.scenarioSelect.appendChild(opt);
    });

    if (authDom.deleteScenarioBtn) {
        authDom.deleteScenarioBtn.disabled = (scenarios.length <= 1);
        authDom.deleteScenarioBtn.style.opacity = (scenarios.length <= 1) ? "0.5" : "1";
    }
}

// Aktives Szenario in den DOM laden & rendern (parallel für schnellen Start)
async function loadActiveScenarioIntoApp() {
    const [scenariosResult, activeResult] = await Promise.allSettled([
        window.CryptoSync.loadScenarios(),
        window.CryptoSync.loadActiveScenario()
    ]);

    if (activeResult.status === 'fulfilled') {
        const active = activeResult.value;
        if (active && active.xmlString) {
            try {
                const parsedDoc = parser.parseFromString(active.xmlString, "application/xml");
                if (parsedDoc.documentElement.nodeName !== "parsererror" && parsedDoc.documentElement.nodeName === "app") {
                    stateDoc = parsedDoc;
                    // Letzten Server-Stand lokal zwischenspeichern (für sofortigen Start & Offline-Nutzung)
                    try {
                        localStorage.setItem('ausgabenrechner_state', active.xmlString);
                    } catch (_) {}
                    render();
                }
            } catch (pe) {
                console.error("Fehler beim Parsen des aktiven Szenarios:", pe);
            }
        }
    } else if (scenariosResult.status === 'rejected') {
        // Beide Anfragen fehlgeschlagen (z. B. Offline) -> lokalen Stand behalten
        throw activeResult.reason;
    } else {
        throw activeResult.reason;
    }
}

// Szenario wechseln
if (authDom.scenarioSelect) {
    authDom.scenarioSelect.addEventListener('change', async (e) => {
        const targetId = e.target.value;
        if (!targetId || targetId === window.CryptoSync.activeScenarioId) return;

        // Vorheriges Szenario zuerst sichern
        const currentXml = serializer.serializeToString(stateDoc);
        await window.CryptoSync.saveCloudData(currentXml);

        showToast("Szenario wird gewechselt & entschlüsselt...");
        try {
            const res = await window.CryptoSync.switchScenario(targetId);
            if (res && res.xmlString) {
                const parsedDoc = parser.parseFromString(res.xmlString, "application/xml");
                if (parsedDoc.documentElement.nodeName !== "parsererror" && parsedDoc.documentElement.nodeName === "app") {
                    stateDoc = parsedDoc;
                    render();
                }
            } else {
                // Leeres Szenario
                stateDoc = parser.parseFromString(initialStateXML, "application/xml");
                addCategoryXML("Miete");
                addCategoryXML("Lebensmittel");
                addCategoryXML("Freizeit");
                addCategoryXML("Mobilität");
                addCategoryXML("Sparen");
                render();
            }
            showToast(`Szenario "${res.name}" geladen.`);
        } catch (err) {
            showToast("Fehler beim Wechseln des Szenarios: " + err.message);
        }
    });
}

// Neues Szenario Modal
if (authDom.newScenarioBtn) {
    authDom.newScenarioBtn.addEventListener('click', () => {
        closeSidebar();
        authDom.newScenarioName.value = '';
        authDom.newScenarioModal.classList.add('active');
        authDom.newScenarioName.focus();
    });
}

if (authDom.closeNewScenarioModalBtn) {
    authDom.closeNewScenarioModalBtn.addEventListener('click', () => {
        authDom.newScenarioModal.classList.remove('active');
    });
}

if (authDom.cancelNewScenarioBtn) {
    authDom.cancelNewScenarioBtn.addEventListener('click', () => {
        authDom.newScenarioModal.classList.remove('active');
    });
}

if (authDom.newScenarioForm) {
    authDom.newScenarioForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = authDom.newScenarioName.value.trim();
        if (!name) return;

        const sourceRadio = authDom.newScenarioForm.querySelector('input[name="scenarioSource"]:checked');
        const isCopy = sourceRadio && sourceRadio.value === 'copy';

        let xmlToSave = '';
        if (isCopy) {
            xmlToSave = serializer.serializeToString(stateDoc);
        } else {
            const tempDoc = parser.parseFromString(initialStateXML, "application/xml");
            const catsNode = tempDoc.querySelector('categories');
            ['Miete', 'Lebensmittel', 'Freizeit', 'Mobilität', 'Sparen'].forEach(c => {
                const node = tempDoc.createElement('category');
                node.textContent = c;
                catsNode.appendChild(node);
            });
            xmlToSave = serializer.serializeToString(tempDoc);
        }

        authDom.submitNewScenarioBtn.disabled = true;
        authDom.submitNewScenarioBtn.textContent = "Erstellen...";

        try {
            const created = await window.CryptoSync.createScenario(name, xmlToSave);
            stateDoc = parser.parseFromString(xmlToSave, "application/xml");
            render();
            authDom.newScenarioModal.classList.remove('active');
            showToast(`Szenario "${created.name}" erfolgreich erstellt.`);
        } catch (err) {
            alert("Fehler beim Erstellen: " + err.message);
        } finally {
            authDom.submitNewScenarioBtn.disabled = false;
            authDom.submitNewScenarioBtn.textContent = "Erstellen";
        }
    });
}

// Szenario Umbenennen Modal
if (authDom.renameScenarioBtn) {
    authDom.renameScenarioBtn.addEventListener('click', () => {
        closeSidebar();
        const currentSc = window.CryptoSync.scenarios.find(s => s.id === window.CryptoSync.activeScenarioId);
        authDom.renameScenarioInput.value = currentSc ? currentSc.name : '';
        authDom.renameScenarioModal.classList.add('active');
        authDom.renameScenarioInput.focus();
    });
}

if (authDom.closeRenameScenarioModalBtn) {
    authDom.closeRenameScenarioModalBtn.addEventListener('click', () => {
        authDom.renameScenarioModal.classList.remove('active');
    });
}

if (authDom.cancelRenameScenarioBtn) {
    authDom.cancelRenameScenarioBtn.addEventListener('click', () => {
        authDom.renameScenarioModal.classList.remove('active');
    });
}

if (authDom.renameScenarioForm) {
    authDom.renameScenarioForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const newName = authDom.renameScenarioInput.value.trim();
        if (!newName) return;

        authDom.submitRenameScenarioBtn.disabled = true;
        authDom.submitRenameScenarioBtn.textContent = "Speichern...";

        try {
            await window.CryptoSync.renameScenario(window.CryptoSync.activeScenarioId, newName);
            authDom.renameScenarioModal.classList.remove('active');
            showToast(`Szenario umbenannt in "${newName}".`);
        } catch (err) {
            alert("Fehler beim Umbenennen: " + err.message);
        } finally {
            authDom.submitRenameScenarioBtn.disabled = false;
            authDom.submitRenameScenarioBtn.textContent = "Speichern";
        }
    });
}

// Szenario Löschen
if (authDom.deleteScenarioBtn) {
    authDom.deleteScenarioBtn.addEventListener('click', async () => {
        const currentSc = window.CryptoSync.scenarios.find(s => s.id === window.CryptoSync.activeScenarioId);
        const name = currentSc ? currentSc.name : 'dieses Szenario';

        if (!confirm(`Möchten Sie das Szenario "${name}" wirklich unwiderruflich löschen?`)) {
            return;
        }

        try {
            await window.CryptoSync.deleteScenario(window.CryptoSync.activeScenarioId);
            await loadActiveScenarioIntoApp();
            showToast(`Szenario "${name}" gelöscht.`);
        } catch (err) {
            alert("Löschen fehlgeschlagen: " + err.message);
        }
    });
}

// Szenarien Listener
if (window.CryptoSync) {
    window.CryptoSync.onScenariosChange((scenarios, activeId) => {
        updateScenarioSelect(scenarios, activeId);
    });

    window.CryptoSync.onStatusChange((status, lastSync, message) => {
        if (!authDom.syncStatusBadge) return;
        authDom.syncStatusBadge.className = 'badge-sync ' + status;

        if (status === 'saving') {
            authDom.syncStatusBadge.innerHTML = '<svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24" style="animation: spin 1s linear infinite;"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg> Wird verschlüsselt & gespeichert...';
            if (authDom.burgerStatusDot) {
                authDom.burgerStatusDot.style.display = 'block';
                authDom.burgerStatusDot.style.backgroundColor = '#ff9900';
            }
        } else if (status === 'pending') {
            authDom.syncStatusBadge.innerHTML = '<svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg> Synchronisation ausstehend...';
            if (authDom.burgerStatusDot) {
                authDom.burgerStatusDot.style.display = 'block';
                authDom.burgerStatusDot.style.backgroundColor = '#ffaa00';
            }
        } else if (status === 'synced') {
            const timeStr = lastSync ? lastSync.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : '';
            authDom.syncStatusBadge.innerHTML = `<svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24" style="color: #28a745;"><path d="M20 6 9 17l-5-5"/></svg> Gespeichert (${timeStr} Uhr)`;
            if (authDom.burgerStatusDot) {
                authDom.burgerStatusDot.style.display = 'block';
                authDom.burgerStatusDot.style.backgroundColor = '#28a745';
            }
        } else if (status === 'error') {
            authDom.syncStatusBadge.innerHTML = `<svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24" style="color: #ff4d4d;"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg> Sync-Fehler (${message || 'Offline'})`;
            if (authDom.burgerStatusDot) {
                authDom.burgerStatusDot.style.display = 'block';
                authDom.burgerStatusDot.style.backgroundColor = '#ff4d4d';
            }
        }
    });
}

// Initiale Sitzungsprüfung beim Laden der Seite
(async function initSession() {
    if (!window.CryptoSync) return;

    try {
        const restoredUser = await window.CryptoSync.restoreSession();
        if (restoredUser) {
            updateAuthUI(restoredUser);
            if (!navigator.onLine) {
                window.CryptoSync.notifyStatus('error', 'Offline');
                return;
            }
            await loadActiveScenarioIntoApp();
        }
    } catch (err) {
        console.warn("Sitzung / Server-Daten konnten nicht geladen werden (lokaler Stand bleibt aktiv):", err);
        if (window.CryptoSync.currentUser) {
            window.CryptoSync.notifyStatus('error', navigator.onLine ? 'Verbindungsfehler' : 'Offline');
        }
    }
})();


// PWA Service Worker Registrierung
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js')
            .then(reg => console.log('PWA Service Worker registriert:', reg.scope))
            .catch(err => console.warn('PWA Service Worker Fehler:', err));
    });
}

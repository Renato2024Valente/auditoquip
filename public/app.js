'use strict';

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const esc = (value) => String(value ?? '').replace(/[&<>'"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]));
const formatDate = (value, withTime = false) => {
  if (!value) return '—';
  const raw = String(value);
  const date = !withTime && /^\d{4}-\d{2}-\d{2}/.test(raw) ? new Date(`${raw.slice(0, 10)}T12:00:00`) : new Date(value);
  return withTime ? date.toLocaleString('pt-BR') : date.toLocaleDateString('pt-BR');
};
const number = (value) => Math.max(0, Number(value) || 0);

let token = localStorage.getItem('auditaequip_token') || '';
let user = JSON.parse(localStorage.getItem('auditaequip_user') || 'null');
let locations = [];
let groups = [];
let counts = [];
let activities = [];
let currentCountSnapshot = null;

async function api(url, options = {}, autoLogout = true) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`/api${url}`, { ...options, headers });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && autoLogout) logout();
    throw new Error(data.error || 'Não foi possível concluir a operação.');
  }
  return data;
}

function toast(message, error = false) {
  const element = $('#toast');
  element.textContent = message;
  element.className = error ? 'show error' : 'show';
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { element.className = ''; }, 3200);
}

function badge(value) {
  const normalized = String(value || '');
  const css = ['Ativo', 'CONCLUIDA', 'CONCLUÍDA'].includes(normalized)
    ? 'green'
    : ['Baixado', 'FALTA'].includes(normalized)
      ? 'red'
      : ['Em manutenção', 'EM_ANDAMENTO'].includes(normalized)
        ? 'orange'
        : '';
  return `<span class="badge ${css}">${esc(normalized.replaceAll('_', ' '))}</span>`;
}

function logout() {
  localStorage.removeItem('auditaequip_token');
  localStorage.removeItem('auditaequip_user');
  token = '';
  user = null;
  $('#app').classList.add('hidden');
  $('#login').classList.remove('hidden');
  $('#loginPassword').value = '';
}

$('#loginForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    const result = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: $('#loginEmail').value, password: $('#loginPassword').value })
    }, false);
    token = result.token;
    user = result.user;
    localStorage.setItem('auditaequip_token', token);
    localStorage.setItem('auditaequip_user', JSON.stringify(user));
    await openApp();
  } catch (error) {
    toast(error.message, true);
  }
});

$('#logout').onclick = logout;

const pageTitles = {
  dashboard: 'Visão geral',
  inventory: 'Inventário',
  count: 'Fazer contagem',
  audits: 'Auditorias',
  locations: 'Áreas',
  history: 'Histórico',
  settings: 'Configurações'
};

async function showPage(name) {
  $$('.page').forEach((page) => page.classList.add('hidden'));
  $(`#${name}`).classList.remove('hidden');
  $$('nav button').forEach((button) => button.classList.toggle('active', button.dataset.page === name));
  $('#pageTitle').textContent = pageTitles[name];
  $('aside').classList.remove('open');
  if (name === 'history') await loadActivities();
  if (name === 'settings') checkDatabase();
}

$$('nav button').forEach((button) => { button.onclick = () => showPage(button.dataset.page); });
$$('[data-go]').forEach((button) => { button.onclick = () => showPage(button.dataset.go); });
$('#menu').onclick = () => $('aside').classList.toggle('open');

async function openApp() {
  try {
    const [config, me] = await Promise.all([api('/config', {}, false), api('/auth/me')]);
    user = me.user;
    localStorage.setItem('auditaequip_user', JSON.stringify(user));
    $('#schoolName').textContent = config.school;
    $('#userName').textContent = user.name;
    $('#userRole').textContent = user.role;
    $('#countAuditor').value = user.name;
    $('#login').classList.add('hidden');
    $('#app').classList.remove('hidden');
    await loadCore();
  } catch (error) {
    toast(error.message, true);
  }
}

async function loadCore() {
  const [locationData, groupData, countData, dashboard] = await Promise.all([
    api('/locations'), api('/groups'), api('/counts'), api('/dashboard')
  ]);
  locations = locationData;
  groups = groupData;
  counts = countData;
  fillLocationSelects();
  renderDashboard(dashboard);
  renderGroups();
  renderCounts();
  renderLocations();
}

function fillLocationSelects() {
  const options = locations.map((location) => `<option value="${location._id}">${esc(location.name)}</option>`).join('');
  $('#inventoryLocation').innerHTML = `<option value="">Todas as áreas</option>${options}`;
  $('#countLocation').innerHTML = `<option value="">Todas as áreas</option>${options}`;
  $('#groupLocation').innerHTML = `<option value="">Selecione...</option>${options}`;
}

function renderDashboard(data) {
  const cards = [
    ['Grupos cadastrados', data.groups, 'Carrinhos e desktops'],
    ['Equipamentos esperados', data.expectedUnits, 'Total de unidades'],
    ['Áreas', data.locations, 'Salas e laboratórios'],
    ['Contagens', data.sessionCount, 'Auditorias registradas']
  ];
  $('#cards').innerHTML = cards.map((item) => `<div class="card"><small>${item[0]}</small><strong>${item[1]}</strong><em>${item[2]}</em></div>`).join('');
  const max = Math.max(1, ...data.locationSummary.map((item) => item.expected));
  $('#locationSummary').innerHTML = data.locationSummary.map((item) => `<div class="summary-row"><div class="summary-meta"><b>${esc(item.name)}</b><span>${item.expected} equipamento(s) • ${item.groups} grupo(s)</span></div><div class="bar"><span style="width:${item.expected / max * 100}%"></span></div></div>`).join('') || '<div class="empty">Nenhuma área cadastrada.</div>';
  $('#recentCounts').innerHTML = data.recent.map((item) => `<div class="recent-row"><div><b>${esc(item.title)}</b><br><small>${esc(item.locationName)} • ${formatDate(item.date)}</small></div>${badge(item.status)}</div>`).join('') || '<div class="empty">Nenhuma contagem realizada.</div>';
}

function groupLocationName(group) {
  return group.location?.name || locations.find((item) => item._id === group.location)?.name || '—';
}

function filteredGroups() {
  const query = $('#inventorySearch').value.trim().toLowerCase();
  const locationId = $('#inventoryLocation').value;
  return groups.filter((group) => {
    const sameLocation = !locationId || String(group.location?._id || group.location) === locationId;
    const haystack = [group.code, group.name, group.category, group.brand, group.model, group.container, group.responsible, groupLocationName(group)].join(' ').toLowerCase();
    return sameLocation && (!query || haystack.includes(query));
  });
}

function renderGroups() {
  const list = filteredGroups();
  $('#groupRows').innerHTML = list.map((group) => `<tr><td><b>${esc(group.code)}</b><br><small>${esc(group.category)}</small></td><td><b>${esc(group.name)}</b><br><small>${esc([group.brand, group.model].filter(Boolean).join(' ') || '—')}</small></td><td><b>${esc(groupLocationName(group))}</b><br><small>${esc(group.container || 'Sem carrinho informado')}</small></td><td><b>${number(group.expectedQty)}</b></td><td>${badge(group.status)}</td><td class="no-print"><div class="actions"><button class="action" data-edit-group="${group._id}" title="Editar">✎</button><button class="action delete" data-delete-group="${group._id}" title="Excluir">⌫</button></div></td></tr>`).join('') || '<tr><td colspan="6" class="empty">Nenhum grupo encontrado.</td></tr>';
  $$('[data-edit-group]').forEach((button) => { button.onclick = () => openGroup(groups.find((group) => group._id === button.dataset.editGroup)); });
  $$('[data-delete-group]').forEach((button) => { button.onclick = () => deleteGroup(button.dataset.deleteGroup); });
}

$('#inventorySearch').oninput = renderGroups;
$('#inventoryLocation').onchange = renderGroups;

function openGroup(group = {}) {
  $('#groupId').value = group._id || '';
  $('#groupCode').value = group.code || '';
  $('#groupName').value = group.name || '';
  $('#groupCategory').value = group.category || 'Notebook';
  $('#groupBrand').value = group.brand || '';
  $('#groupModel').value = group.model || '';
  $('#groupLocation').value = group.location?._id || group.location || '';
  $('#groupContainer').value = group.container || '';
  $('#groupExpected').value = number(group.expectedQty);
  $('#groupResponsible').value = group.responsible || '';
  $('#groupStatus').value = group.status || 'Ativo';
  $('#groupNotes').value = group.notes || '';
  $('#groupDialogTitle').textContent = group._id ? 'Editar grupo de equipamentos' : 'Novo grupo de equipamentos';
  $('#groupDialog').showModal();
}

$('#addGroup').onclick = () => openGroup();

$('#groupForm').onsubmit = async (event) => {
  event.preventDefault();
  const id = $('#groupId').value;
  const body = {
    code: $('#groupCode').value,
    name: $('#groupName').value,
    category: $('#groupCategory').value,
    brand: $('#groupBrand').value,
    model: $('#groupModel').value,
    location: $('#groupLocation').value,
    container: $('#groupContainer').value,
    expectedQty: number($('#groupExpected').value),
    responsible: $('#groupResponsible').value,
    status: $('#groupStatus').value,
    notes: $('#groupNotes').value
  };
  try {
    await api(`/groups${id ? `/${id}` : ''}`, { method: id ? 'PUT' : 'POST', body: JSON.stringify(body) });
    $('#groupDialog').close();
    toast(id ? 'Grupo atualizado.' : 'Grupo cadastrado.');
    await loadCore();
  } catch (error) { toast(error.message, true); }
};

async function deleteGroup(id) {
  const group = groups.find((item) => item._id === id);
  if (!group || !confirm(`Excluir ${group.code} - ${group.name}?`)) return;
  try { await api(`/groups/${id}`, { method: 'DELETE' }); toast('Grupo excluído.'); await loadCore(); } catch (error) { toast(error.message, true); }
}

function locationGroupCount(id) {
  const list = groups.filter((group) => String(group.location?._id || group.location) === id);
  return { groups: list.length, expected: list.reduce((sum, group) => sum + number(group.expectedQty), 0) };
}

function renderLocations() {
  $('#locationCards').innerHTML = locations.map((location) => {
    const total = locationGroupCount(location._id);
    return `<div class="location-card"><h3>${esc(location.name)}</h3><p>${esc(location.description || location.type)}</p><footer><span class="location-count">${total.expected} equipamento(s) • ${total.groups} grupo(s)</span><div class="actions no-print"><button class="action" data-edit-location="${location._id}">✎</button><button class="action delete" data-delete-location="${location._id}">⌫</button></div></footer></div>`;
  }).join('') || '<div class="empty">Nenhuma área cadastrada.</div>';
  $$('[data-edit-location]').forEach((button) => { button.onclick = () => openLocation(locations.find((location) => location._id === button.dataset.editLocation)); });
  $$('[data-delete-location]').forEach((button) => { button.onclick = () => deleteLocation(button.dataset.deleteLocation); });
}

function openLocation(location = {}) {
  $('#locationId').value = location._id || '';
  $('#locationName').value = location.name || '';
  $('#locationType').value = location.type || 'Sala';
  $('#locationDescription').value = location.description || '';
  $('#locationDialogTitle').textContent = location._id ? 'Editar área' : 'Nova área';
  $('#locationDialog').showModal();
}

$('#addLocation').onclick = () => openLocation();

$('#locationForm').onsubmit = async (event) => {
  event.preventDefault();
  const id = $('#locationId').value;
  try {
    await api(`/locations${id ? `/${id}` : ''}`, { method: id ? 'PUT' : 'POST', body: JSON.stringify({ name: $('#locationName').value, type: $('#locationType').value, description: $('#locationDescription').value }) });
    $('#locationDialog').close();
    toast(id ? 'Área atualizada.' : 'Área cadastrada.');
    await loadCore();
  } catch (error) { toast(error.message, true); }
};

async function deleteLocation(id) {
  const location = locations.find((item) => item._id === id);
  if (!location || !confirm(`Excluir a área ${location.name}?`)) return;
  try { await api(`/locations/${id}`, { method: 'DELETE' }); toast('Área excluída.'); await loadCore(); } catch (error) { toast(error.message, true); }
}

function startCount(session = null) {
  currentCountSnapshot = session;
  $('#countId').value = session?._id || '';
  $('#countTitle').value = session?.title || `Contagem de equipamentos - ${new Date().toLocaleDateString('pt-BR')}`;
  $('#countDate').value = session?.date ? new Date(session.date).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);
  $('#countLocation').value = session?.location || '';
  $('#countAuditor').value = session?.auditorName || user.name;
  $('#countNotes').value = session?.notes || '';
  $('#countHeading').textContent = session ? 'Editar contagem física' : 'Nova contagem física';
  $('#countStatus').outerHTML = session?.status === 'CONCLUIDA' ? '<span id="countStatus" class="badge green">CONCLUÍDA</span>' : '<span id="countStatus" class="badge orange">EM ANDAMENTO</span>';
  renderCountRows(session?.items || []);
  showPage('count');
}

function countGroups() {
  const locationId = $('#countLocation').value;
  return groups.filter((group) => group.status !== 'Baixado' && (!locationId || String(group.location?._id || group.location) === locationId));
}

function renderCountRows(savedItems = []) {
  const savedMap = new Map(savedItems.map((item) => [String(item.group), item]));
  const list = countGroups();
  $('#countRows').innerHTML = list.map((group) => {
    const saved = savedMap.get(group._id) || {};
    const expected = number(group.expectedQty);
    const found = saved.foundQty ?? expected;
    return `<tr data-count-group="${group._id}"><td><b>${esc(group.code)}</b><br><small>${esc(group.name)}</small></td><td><b>${esc(groupLocationName(group))}</b><br><small>${esc(group.container || '—')}</small></td><td class="expected"><b>${expected}</b></td><td><input class="found" type="number" min="0" max="9999" value="${number(found)}"></td><td><input class="damaged" type="number" min="0" max="9999" value="${number(saved.damagedQty)}"></td><td><input class="maintenance" type="number" min="0" max="9999" value="${number(saved.maintenanceQty)}"></td><td class="difference"></td><td><textarea class="observation" rows="1">${esc(saved.observation || '')}</textarea></td></tr>`;
  }).join('') || '<tr><td colspan="8" class="empty">Nenhum equipamento ativo nesta área.</td></tr>';
  $$('#countRows input').forEach((input) => { input.oninput = updateCountTotals; });
  updateCountTotals();
}

function collectCountItems() {
  return $$('#countRows [data-count-group]').map((row) => ({
    group: row.dataset.countGroup,
    foundQty: number(row.querySelector('.found').value),
    damagedQty: number(row.querySelector('.damaged').value),
    maintenanceQty: number(row.querySelector('.maintenance').value),
    observation: row.querySelector('.observation').value
  }));
}

function updateCountTotals() {
  const rows = $$('#countRows [data-count-group]');
  let expected = 0, found = 0, damaged = 0, maintenance = 0;
  rows.forEach((row) => {
    const exp = number(row.querySelector('.expected').textContent);
    const value = number(row.querySelector('.found').value);
    const difference = value - exp;
    expected += exp;
    found += value;
    damaged += number(row.querySelector('.damaged').value);
    maintenance += number(row.querySelector('.maintenance').value);
    const cell = row.querySelector('.difference');
    cell.textContent = `${difference > 0 ? '+' : ''}${difference}`;
    cell.className = `difference ${difference === 0 ? 'ok' : 'bad'}`;
  });
  const totals = [
    ['Esperado', expected, 'Quantidade oficial'],
    ['Encontrado', found, 'Contagem física'],
    ['Faltando', Math.max(0, expected - found), 'Não localizado'],
    ['Sobrando', Math.max(0, found - expected), 'Acima do cadastro'],
    ['Danificado', damaged, 'Com avaria'],
    ['Manutenção', maintenance, 'Fora de uso']
  ];
  $('#countTotals').innerHTML = totals.map((item) => `<div class="card"><small>${item[0]}</small><strong>${item[1]}</strong><em>${item[2]}</em></div>`).join('');
}

$('#countLocation').onchange = () => renderCountRows([]);
$('#quickCount').onclick = $('#newCount').onclick = () => startCount();
$('#cancelCount').onclick = () => showPage('audits');

function countPayload(status) {
  return {
    title: $('#countTitle').value,
    date: $('#countDate').value,
    location: $('#countLocation').value || null,
    notes: $('#countNotes').value,
    status,
    items: collectCountItems()
  };
}

async function saveCount(status) {
  if (!$('#countForm').reportValidity()) return;
  const items = collectCountItems();
  if (!items.length) return toast('A contagem não possui equipamentos.', true);
  const id = $('#countId').value;
  try {
    await api(`/counts${id ? `/${id}` : ''}`, { method: id ? 'PUT' : 'POST', body: JSON.stringify(countPayload(status)) });
    toast(status === 'CONCLUIDA' ? 'Contagem concluída.' : 'Andamento salvo.');
    await loadCore();
    await showPage('audits');
  } catch (error) { toast(error.message, true); }
}

$('#saveDraft').onclick = () => saveCount('EM_ANDAMENTO');
$('#countForm').onsubmit = (event) => { event.preventDefault(); saveCount('CONCLUIDA'); };

function filteredCounts() {
  const query = $('#auditSearch').value.trim().toLowerCase();
  const status = $('#auditStatus').value;
  return counts.filter((item) => (!status || item.status === status) && (!query || `${item.title} ${item.locationName} ${item.auditorName}`.toLowerCase().includes(query)));
}

function renderCounts() {
  const list = filteredCounts();
  $('#auditList').innerHTML = list.map((item) => `<div class="audit-card">${badge(item.status)}<h3>${esc(item.title)}</h3><p>${esc(item.locationName)} • ${formatDate(item.date)}<br>Auditor: ${esc(item.auditorName)}</p><div class="audit-stats"><div><b>${number(item.totals?.expected)}</b><small>Esperado</small></div><div><b>${number(item.totals?.found)}</b><small>Encontrado</small></div><div><b class="${number(item.totals?.missing) ? 'difference bad' : 'difference ok'}">${number(item.totals?.missing)}</b><small>Faltando</small></div></div><footer class="no-print"><button class="secondary" data-report="${item._id}">Relatório</button><button class="action" data-edit-count="${item._id}">✎</button><button class="action delete" data-delete-count="${item._id}">⌫</button></footer></div>`).join('') || '<div class="empty">Nenhuma contagem encontrada.</div>';
  $$('[data-report]').forEach((button) => { button.onclick = () => openReport(counts.find((item) => item._id === button.dataset.report)); });
  $$('[data-edit-count]').forEach((button) => { button.onclick = () => startCount(counts.find((item) => item._id === button.dataset.editCount)); });
  $$('[data-delete-count]').forEach((button) => { button.onclick = () => deleteCount(button.dataset.deleteCount); });
}

$('#auditSearch').oninput = renderCounts;
$('#auditStatus').onchange = renderCounts;

async function deleteCount(id) {
  const count = counts.find((item) => item._id === id);
  if (!count || !confirm(`Excluir a contagem "${count.title}"?`)) return;
  try { await api(`/counts/${id}`, { method: 'DELETE' }); toast('Contagem excluída.'); await loadCore(); } catch (error) { toast(error.message, true); }
}

function openReport(count) {
  if (!count) return;
  const totals = count.totals || {};
  $('#reportContent').innerHTML = `<div class="report-title"><h2>${esc($('#schoolName').textContent)}</h2><h3>Relatório de Contagem Física de Equipamentos</h3></div><div class="report-meta"><div><b>Título:</b> ${esc(count.title)}</div><div><b>Data:</b> ${formatDate(count.date)}</div><div><b>Área:</b> ${esc(count.locationName)}</div><div><b>Auditor:</b> ${esc(count.auditorName)}</div><div><b>Status:</b> ${esc(count.status.replaceAll('_', ' '))}</div><div><b>Gerado em:</b> ${new Date().toLocaleString('pt-BR')}</div></div><div class="report-summary"><div><b>${number(totals.expected)}</b><small>Esperado</small></div><div><b>${number(totals.found)}</b><small>Encontrado</small></div><div><b>${number(totals.missing)}</b><small>Faltando</small></div><div><b>${number(totals.extra)}</b><small>Sobrando</small></div><div><b>${number(totals.damaged)}</b><small>Danificado</small></div><div><b>${number(totals.maintenance)}</b><small>Manutenção</small></div></div><table><thead><tr><th>Código/equipamento</th><th>Área/carrinho</th><th>Esperado</th><th>Encontrado</th><th>Falta/sobra</th><th>Danificado</th><th>Manutenção</th><th>Observação</th></tr></thead><tbody>${count.items.map((item) => { const diff = number(item.foundQty) - number(item.expectedQty); return `<tr><td><b>${esc(item.code)}</b><br><small>${esc(item.name)}</small></td><td>${esc(item.locationName)}<br><small>${esc(item.container || '—')}</small></td><td>${number(item.expectedQty)}</td><td>${number(item.foundQty)}</td><td>${diff > 0 ? '+' : ''}${diff}</td><td>${number(item.damagedQty)}</td><td>${number(item.maintenanceQty)}</td><td>${esc(item.observation || '—')}</td></tr>`; }).join('')}</tbody></table><p><b>Observações gerais:</b> ${esc(count.notes || 'Nenhuma.')}</p><div style="margin-top:55px;display:grid;grid-template-columns:1fr 1fr;gap:60px;text-align:center"><div style="border-top:1px solid;padding-top:7px">Assinatura do auditor</div><div style="border-top:1px solid;padding-top:7px">Responsável / gestão</div></div>`;
  document.body.classList.add('report-mode');
  $('#reportDialog').showModal();
}

$('#closeReport').onclick = () => { $('#reportDialog').close(); document.body.classList.remove('report-mode'); };
$('#printReport').onclick = () => window.print();
$('#reportDialog').addEventListener('close', () => document.body.classList.remove('report-mode'));

async function loadActivities() {
  try {
    activities = await api('/activities');
    $('#activityRows').innerHTML = activities.map((item) => `<tr><td>${formatDate(item.createdAt, true)}</td><td><b>${esc(item.userName)}</b><br><small>${esc(item.userEmail)}</small></td><td>${badge(item.action)}</td><td>${esc(item.entity)}</td><td>${esc(item.details)}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Nenhuma movimentação registrada.</td></tr>';
  } catch (error) { toast(error.message, true); }
}

$('#exportInventory').onclick = () => {
  const headers = ['Código', 'Equipamento', 'Categoria', 'Marca', 'Modelo', 'Área', 'Carrinho/local', 'Quantidade esperada', 'Responsável', 'Status', 'Observações'];
  const rows = groups.map((group) => [group.code, group.name, group.category, group.brand, group.model, groupLocationName(group), group.container, group.expectedQty, group.responsible, group.status, group.notes]);
  const csv = [headers, ...rows].map((row) => row.map((value) => `"${String(value ?? '').replaceAll('"', '""')}"`).join(';')).join('\r\n');
  downloadFile('inventario-auditaequip.csv', `\ufeff${csv}`, 'text/csv;charset=utf-8');
};

function downloadFile(name, content, type) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([content], { type }));
  link.download = name;
  document.body.appendChild(link);
  link.click();
  setTimeout(() => { URL.revokeObjectURL(link.href); link.remove(); }, 600);
}

$('#printInventory').onclick = () => { showPage('inventory'); window.print(); };
$('#printHistory').onclick = async () => { await showPage('history'); window.print(); };

$('#passwordForm').onsubmit = async (event) => {
  event.preventDefault();
  if ($('#newPassword').value !== $('#confirmPassword').value) return toast('As novas senhas não conferem.', true);
  try {
    await api('/auth/password', { method: 'PUT', body: JSON.stringify({ currentPassword: $('#currentPassword').value, newPassword: $('#newPassword').value }) });
    event.target.reset();
    toast('Senha alterada com sucesso.');
  } catch (error) { toast(error.message, true); }
};

async function checkDatabase() {
  const dot = $('#dbDot');
  $('#dbStatus').textContent = 'Verificando banco...';
  dot.className = 'status-dot';
  try {
    const health = await api('/health', {}, false);
    $('#dbStatus').textContent = 'MongoDB conectado';
    $('#dbDetail').textContent = `${health.school} • banco ${health.database}`;
    dot.className = 'status-dot ok';
  } catch (error) {
    $('#dbStatus').textContent = 'MongoDB indisponível';
    $('#dbDetail').textContent = error.message;
    dot.className = 'status-dot bad';
  }
}

$('#checkDb').onclick = checkDatabase;

$('#downloadBackup').onclick = async () => {
  try {
    const response = await fetch('/api/backup', { headers: { Authorization: `Bearer ${token}` } });
    if (!response.ok) throw new Error((await response.json()).error || 'Falha no backup.');
    const blob = await response.blob();
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `backup-auditaequip-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 600);
  } catch (error) { toast(error.message, true); }
};

$$('dialog .close').forEach((button) => { button.onclick = () => button.closest('dialog').close(); });
$('#today').textContent = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });

if (token && user) openApp();

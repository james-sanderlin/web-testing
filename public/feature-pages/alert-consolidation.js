var acFileTypes = ['txt', 'csv', 'html', 'json', 'pdf', 'zip'];
var acDefaultDlp = 'ISLANDDLPREPROTEST';
var acRows = [];
var acEachAlertRows = [
  { type: 'txt' },
  { type: 'csv' },
  { type: 'html' },
  { type: 'json' },
  { type: 'pdf', eicar: true },
  { type: 'pdf', dlp: true },
  { type: 'zip', password: true }
];

function acLog(text) {
  var log = document.getElementById('ac-log');
  log.textContent += new Date().toISOString().slice(11, 23) + '  ' + text + '\n';
  log.scrollTop = log.scrollHeight;
}

function acDefaultRow(gap, index) {
  return { delay: gap, type: acFileTypes[index % acFileTypes.length], password: false, eicar: false, dlp: false };
}

function acResizeRows() {
  var count = Math.max(1, Math.min(50, Number(document.getElementById('ac-count').value) || 1));
  var gap = Number(document.getElementById('ac-gap').value) || 0;
  while (acRows.length < count) acRows.push(acDefaultRow(gap, acRows.length));
  acRows.length = count;
  acRenderRows();
}

function acFillTypeSelect(select) {
  select.innerHTML = '';
  acFileTypes.forEach(function (type) {
    var option = document.createElement('option');
    option.value = type;
    option.textContent = type;
    select.appendChild(option);
  });
}

function acCell(row, element) {
  var cell = document.createElement('td');
  cell.appendChild(element);
  row.appendChild(cell);
}

function acInput(type, value, onChange) {
  var input = document.createElement('input');
  input.type = type;
  if (type === 'checkbox') input.checked = value;
  else input.value = value;
  if (type === 'number') { input.min = '0'; input.step = '100'; }
  input.addEventListener(type === 'checkbox' ? 'change' : 'input', function () {
    onChange(type === 'checkbox' ? input.checked : input.value);
  });
  return input;
}

function acRenderRows() {
  var body = document.getElementById('ac-rows');
  body.innerHTML = '';
  acRows.forEach(function (rowState, index) {
    var row = document.createElement('tr');
    var number = document.createElement('td');
    number.textContent = String(index + 1);
    row.appendChild(number);

    acCell(row, acInput('number', index === 0 ? 0 : rowState.delay, function (value) { rowState.delay = Number(value) || 0; }));
    if (index === 0) row.lastChild.firstChild.disabled = true;

    var select = document.createElement('select');
    acFillTypeSelect(select);
    select.value = rowState.type;
    select.addEventListener('change', function () { rowState.type = select.value; });
    acCell(row, select);

    acCell(row, acInput('checkbox', rowState.password, function (value) { rowState.password = value; }));
    acCell(row, acInput('checkbox', rowState.eicar, function (value) { rowState.eicar = value; }));

    acCell(row, acInput('checkbox', rowState.dlp, function (value) { rowState.dlp = value; }));

    body.appendChild(row);
  });
}

function acLoadEachAlertPreset(copies, gap) {
  acRows = [];
  for (var copy = 0; copy < copies; copy++) {
    acEachAlertRows.forEach(function (preset) {
      acRows.push(Object.assign(acDefaultRow(gap, 0), preset));
    });
  }
  document.getElementById('ac-count').value = acRows.length;
  document.getElementById('ac-gap').value = gap;
  acRenderRows();
}

function acApplyToAll(field, value) {
  acRows.forEach(function (rowState) { rowState[field] = value; });
  acRenderRows();
}

function acBindAllRow() {
  var allRow = document.querySelector('#ac-all-row-body .ac-all-row');
  acFillTypeSelect(allRow.querySelector('[data-field="type"]'));
  allRow.querySelector('[data-field="type"]').selectedIndex = -1;
  allRow.querySelectorAll('[data-field]').forEach(function (control) {
    var field = control.dataset.field;
    var isCheckbox = control.type === 'checkbox';
    var eventName = isCheckbox || control.tagName === 'SELECT' ? 'change' : 'input';
    control.addEventListener(eventName, function () {
      if (isCheckbox) acApplyToAll(field, control.checked);
      else if (field === 'delay') acApplyToAll(field, Number(control.value) || 0);
      else acApplyToAll(field, control.value);
    });
  });
}

function acDlpString() {
  return document.getElementById('ac-dlp-string').value || acDefaultDlp;
}

function acFileUrl(rowState, index, stamp) {
  var name = 'file-' + String(index + 1).padStart(2, '0') + '-' + stamp;
  var params = new URLSearchParams({
    type: rowState.type,
    name: name,
    password: String(rowState.password),
    eicar: String(rowState.eicar),
    dlp: rowState.dlp ? acDlpString() : ''
  });
  return '/api/generate-file?' + params.toString();
}

function acDescribe(rowState) {
  var parts = [rowState.type];
  if (rowState.password) parts.push('password');
  if (rowState.eicar) parts.push('eicar');
  if (rowState.dlp) parts.push('dlp');
  return parts.join('+');
}

function acDownload(url, label) {
  var anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = '';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  acLog('started ' + label);
}

function acBundleUrl() {
  var stamp = Date.now();
  var rows = acRows.map(function (rowState, index) {
    return {
      type: rowState.type,
      name: 'file-' + String(index + 1).padStart(2, '0') + '-' + stamp,
      password: rowState.password,
      eicar: rowState.eicar,
      dlp: rowState.dlp ? acDlpString() : ''
    };
  });
  var params = new URLSearchParams({
    rows: JSON.stringify(rows),
    name: 'upload-bundle-' + stamp,
    password: document.getElementById('ac-bundle-password').value
  });
  return '/api/generate-bundle?' + params.toString();
}

function acStart() {
  var stamp = Date.now();
  var at = 0;
  acLog('burst: ' + acRows.length + ' files');
  acRows.forEach(function (rowState, index) {
    if (index > 0) at += rowState.delay;
    var label = '#' + (index + 1) + ' ' + acDescribe(rowState) + ' at +' + at + ' ms';
    setTimeout(acDownload.bind(null, acFileUrl(rowState, index, stamp), label), at);
  });
}

function onNavigate_alert_consolidation() {
  var countInput = document.getElementById('ac-count');
  if (!countInput) return;
  acRows = [];

  countInput.addEventListener('input', acResizeRows);
  document.getElementById('ac-gap').addEventListener('input', function () {
    acApplyToAll('delay', Number(this.value) || 0);
  });
  document.getElementById('ac-each-alert').addEventListener('click', function () {
    acLoadEachAlertPreset(2, 200);
  });
  document.querySelectorAll('.ac-presets button[data-count]').forEach(function (button) {
    button.addEventListener('click', function () {
      countInput.value = button.dataset.count;
      document.getElementById('ac-gap').value = button.dataset.gap;
      acResizeRows();
      acApplyToAll('delay', Number(button.dataset.gap));
    });
  });
  document.getElementById('ac-start').addEventListener('click', acStart);
  document.getElementById('ac-bundle').addEventListener('click', function () {
    acDownload(acBundleUrl(), 'bundle of ' + acRows.length + ' files');
  });
  document.getElementById('ac-upload').addEventListener('change', function () {
    acLog('selected ' + this.files.length + ' files for upload');
  });
  document.getElementById('ac-clear-log').addEventListener('click', function () {
    document.getElementById('ac-log').textContent = '';
  });

  document.getElementById('ac-dlp-string').placeholder = acDefaultDlp;
  acBindAllRow();
  acResizeRows();
}

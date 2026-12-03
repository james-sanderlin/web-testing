function onNavigate_dynamic_scanner_files() {
  var notice = document.getElementById('dsf-unavailable');
  if (!notice) return;

  var items = Array.prototype.slice.call(document.querySelectorAll('.dsf-file[data-filename]'));
  var checks = items.map(function (item) {
    var button = renderDisabledButton(item);
    return isHosted(item.getAttribute('data-filename')).then(function (hosted) {
      if (hosted) enableButton(button, item);
      return hosted;
    });
  });

  Promise.all(checks).then(function (results) {
    if (results.indexOf(true) === -1) showUnavailable(notice);
  });

  function isHosted(filename) {
    return fetch(downloadUrl(filename), { method: 'HEAD' })
      .then(function (resp) { return resp.ok; })
      .catch(function () { return false; });
  }

  function renderDisabledButton(item) {
    var status = item.querySelector('.dsf-status');
    var button = document.createElement('a');
    button.className = 'dsf-btn dsf-btn-disabled';
    button.textContent = 'Download';
    button.setAttribute('aria-disabled', 'true');
    status.innerHTML = '';
    status.appendChild(button);
    return button;
  }

  function enableButton(button, item) {
    button.classList.remove('dsf-btn-disabled');
    button.removeAttribute('aria-disabled');
    button.href = downloadUrl(item.getAttribute('data-filename')) +
      '&disposition=attachment&saveAs=' + encodeURIComponent(item.getAttribute('data-save-as'));
  }

  function downloadUrl(filename) {
    return '/api/download-test?filename=' + encodeURIComponent(filename);
  }

  function showUnavailable(notice) {
    Array.prototype.forEach.call(notice.parentElement.children, function (el) {
      if (el !== notice && el.tagName !== 'H2' && el.tagName !== 'STYLE') el.hidden = true;
    });
    notice.hidden = false;
  }
}

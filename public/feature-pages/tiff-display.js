function downloadTiff(filename) {
  var url = new URL('/api/download-test', window.location.origin);
  url.searchParams.set('filename', filename);

  var forceUnique = document.getElementById('tiff-force-unique');
  if (forceUnique && forceUnique.checked) {
    url.searchParams.set('unique', '1');
  }

  var a = document.createElement('a');
  a.href = url.toString();
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function onNavigate_tiff_display() {
  var rows = document.querySelectorAll('.tiff-table tr[data-filename]');
  if (!rows.length) return;

  rows.forEach(function (row) {
    var filename = row.getAttribute('data-filename');
    var status = row.querySelector('.tiff-status');

    fetch('/api/download-test?filename=' + encodeURIComponent(filename), { method: 'HEAD' })
      .then(function (resp) {
        if (!resp.ok) return showMissing(status);
        status.innerHTML = '';
        var btn = document.createElement('button');
        btn.className = 'tiff-download-btn';
        btn.innerHTML = '<span class="material-icons">download</span>Download';
        btn.addEventListener('click', function () {
          downloadTiff(filename);
        });
        status.appendChild(btn);
      })
      .catch(function () {
        showMissing(status);
      });
  });

  function showMissing(status) {
    status.className = 'tiff-missing';
    status.textContent = 'Not on this host. Ask file-protection-private for information.';
  }
}

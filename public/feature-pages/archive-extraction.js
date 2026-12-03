function downloadArchive(filename) {
  var url = new URL('/api/download-test', window.location.origin);
  url.searchParams.set('filename', filename);

  var forceUnique = document.getElementById('force-unique');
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

function onNavigate_archive_extraction() {
  var items = document.querySelectorAll('#archive-grid [data-filename]');
  if (!items.length) return;

  items.forEach(function (item) {
    var filename = item.getAttribute('data-filename');
    var label = item.getAttribute('data-label');
    var displayName = filename.split('/').pop();
    var status = item.querySelector('.archive-status');

    fetch('/api/download-test?filename=' + encodeURIComponent(filename), { method: 'HEAD' })
      .then(function (resp) {
        if (resp.ok) {
          status.innerHTML = '';
          var btn = document.createElement('button');
          btn.className = 'archive-download-btn';
          btn.innerHTML = '<span class="material-icons">download</span>' + (label || 'Download');
          btn.addEventListener('click', function () {
            downloadArchive(filename);
          });
          status.appendChild(btn);
        } else {
          showMissing(status, displayName);
        }
      })
      .catch(function () {
        showMissing(status, displayName);
      });
  });

  function showMissing(status, displayName) {
    status.className = 'archive-missing';
    status.textContent = displayName + ' is not on this host. Talk to Matthew Saari to get archive scan test fixtures.';
  }
}

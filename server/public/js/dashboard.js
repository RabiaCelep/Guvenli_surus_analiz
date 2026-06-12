/* ============================================================
   Güvenli Sürüş Platformu — Dashboard
   Gerçek zamanlı sensör izleme, alarm yönetimi, GPS harita
   ============================================================ */
(function () {
  'use strict';

  // ─── Auth kontrolü ─────────────────────────────────────────
  const token = localStorage.getItem('gsp_token');
  const user  = JSON.parse(localStorage.getItem('gsp_user') || 'null');

  if (!token || !user) { window.location.href = '/'; return; }

  document.getElementById('navUsername').textContent = user.fullName || user.username;
  document.getElementById('navRole').textContent     = user.role === 'admin' ? 'Admin' : 'Sürücü';
  document.getElementById('logoutBtn').addEventListener('click', () => {
    localStorage.clear();
    window.location.href = '/';
  });

  // Admin panelini göster
  if (user.role === 'admin') {
    document.getElementById('deviceMgmtPanel').style.display = 'block';
  }

  // ─── API yardımcısı ────────────────────────────────────────
  async function api(path, opts = {}) {
    try {
      const res = await fetch(path, {
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        ...opts
      });
      if (res.status === 401) { localStorage.clear(); window.location.href = '/'; return null; }
      const data = await res.json();
      return data;
    } catch (err) {
      console.error('API hatası:', path, err.message);
      return null;
    }
  }

  // Dizi olduğunu garantile
  function ensureArray(data) { return Array.isArray(data) ? data : []; }

  // ─── Socket.io bağlantısı ──────────────────────────────────
  const socket = io();

  socket.on('connect', () => {
    document.getElementById('liveStatus').textContent = 'Canlı';
    if (selectedDeviceId) socket.emit('join-device', selectedDeviceId);
  });

  socket.on('disconnect', () => {
    document.getElementById('liveStatus').textContent = 'Bağlantı kesildi';
  });

  socket.on('sensor-update', onSensorUpdate);
  socket.on('new-alarm',     onNewAlarm);
  socket.on('global-update', (payload) => {
    if (!selectedDeviceId) return;
    if (payload.sensorData?.deviceId === selectedDeviceId) onSensorUpdate(payload);
  });

  // ─── Harita kurulumu ───────────────────────────────────────
  const map = L.map('map', { zoomControl: true }).setView([40.1885, 29.0610], 14);

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap',
    maxZoom: 19
  }).addTo(map);

  const routePolyline = L.polyline([], { color: '#0d6efd', weight: 3, opacity: .8 }).addTo(map);
  let   vehicleMarker = null;
  const alarmMarkers  = [];

  function updateMap(lat, lng, speed) {
    const latlng = [lat, lng];
    routePolyline.addLatLng(latlng);

    const pts = routePolyline.getLatLngs();
    if (pts.length > 300) routePolyline.setLatLngs(pts.slice(-300));

    if (!vehicleMarker) {
      vehicleMarker = L.marker(latlng, {
        icon: L.divIcon({
          html: '<div style="background:#0d6efd;color:#fff;border-radius:50%;width:28px;height:28px;display:flex;align-items:center;justify-content:center;font-size:14px;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.4)">🚗</div>',
          iconSize: [28, 28], iconAnchor: [14, 14]
        })
      }).addTo(map).bindPopup(`Hız: ${speed?.toFixed(0) ?? '—'} km/h`);
    } else {
      vehicleMarker.setLatLng(latlng);
      vehicleMarker.setPopupContent(`Hız: ${speed?.toFixed(0) ?? '—'} km/h`);
    }

    map.panTo(latlng, { animate: true, duration: 0.5 });
  }

  function addAlarmMarker(lat, lng, type, severity) {
    const colors = { CRITICAL: '#9b59b6', HIGH: '#e74c3c', MEDIUM: '#f39c12', LOW: '#2ecc71' };
    const marker = L.circleMarker([lat, lng], {
      radius: 8, fillColor: colors[severity] || '#e74c3c',
      color: '#fff', weight: 1, opacity: 1, fillOpacity: .85
    }).addTo(map).bindPopup(`<b>${type}</b><br>Önem: ${severity}`);
    alarmMarkers.push(marker);
  }

  // ─── Chart.js grafikleri ──────────────────────────────────
  const MAXPTS = 50;

  const chartDefaults = (label, color, borderDash) => ({
    label,
    data: [],
    borderColor: color,
    backgroundColor: color + '22',
    borderWidth: 1.5,
    pointRadius: 0,
    tension: 0.3,
    fill: true,
    ...(borderDash ? { borderDash } : {})
  });

  const baseChartOpts = (unit = '') => ({
    responsive: true,
    maintainAspectRatio: true,
    animation: false,
    plugins: { legend: { labels: { color: '#8b8fa8', boxWidth: 12, font: { size: 11 } } } },
    scales: {
      x: { ticks: { color: '#8b8fa8', font: { size: 10 }, maxTicksLimit: 8 },
           grid: { color: '#2a2d3a' } },
      y: { ticks: { color: '#8b8fa8', font: { size: 10 },
                    callback: v => v.toFixed(1) + (unit ? ' ' + unit : '') },
           grid: { color: '#2a2d3a' } }
    }
  });

  const accelChart = new Chart(document.getElementById('accelChart'), {
    type: 'line',
    data: {
      labels:   [],
      datasets: [
        chartDefaults('X (ileri/geri)', '#e74c3c'),
        chartDefaults('Y (sol/sağ)',    '#f39c12'),
        chartDefaults('Z (dikey)',      '#2ecc71', [4, 2])
      ]
    },
    options: baseChartOpts('m/s²')
  });

  const gyroChart = new Chart(document.getElementById('gyroChart'), {
    type: 'line',
    data: { labels: [], datasets: [chartDefaults('Jiro Z (dönüş)', '#74b9ff')] },
    options: baseChartOpts('rad/s')
  });

  const speedChart = new Chart(document.getElementById('speedChart'), {
    type: 'line',
    data: { labels: [], datasets: [chartDefaults('Hız', '#0d6efd')] },
    options: baseChartOpts('km/h')
  });

  function pushToChart(chart, label, ...values) {
    chart.data.labels.push(label);
    values.forEach((v, i) => chart.data.datasets[i].data.push(v));

    if (chart.data.labels.length > MAXPTS) {
      chart.data.labels.shift();
      chart.data.datasets.forEach(ds => ds.shift?.() ?? ds.data.shift());
    }
    chart.update('none');
  }

  // Alarm türü & önem dağılımı pie chart'ları
  const pieOpts = {
    responsive: true, maintainAspectRatio: true, animation: false,
    plugins: {
      legend: { position: 'right', labels: { color: '#8b8fa8', font: { size: 11 }, boxWidth: 12 } }
    }
  };

  const alarmTypeChart = new Chart(document.getElementById('alarmTypeChart'), {
    type: 'doughnut',
    data: { labels: [], datasets: [{ data: [], backgroundColor: ['#e74c3c','#f39c12','#2ecc71','#3498db','#9b59b6','#1abc9c'] }] },
    options: pieOpts
  });

  const alarmSevChart = new Chart(document.getElementById('alarmSevChart'), {
    type: 'doughnut',
    data: { labels: [], datasets: [{ data: [], backgroundColor: ['#2ecc71','#f39c12','#e74c3c','#9b59b6'] }] },
    options: pieOpts
  });

  // ─── Cihaz seçimi ──────────────────────────────────────────
  let selectedDeviceId = null;

  async function loadDevices() {
    const devices = ensureArray(await api('/api/devices'));
    const select  = document.getElementById('deviceSelect');

    select.innerHTML = '<option value="">— Cihaz seçin —</option>';
    devices.forEach(d => {
      const opt = document.createElement('option');
      opt.value       = d.deviceId;
      opt.textContent = `${d.name} (${d.deviceId})${d.vehicle?.plate ? ' — ' + d.vehicle.plate : ''}`;
      select.appendChild(opt);
    });

    document.getElementById('statDevices').textContent = devices.length;

    if (user.role === 'admin') renderDeviceTable(devices);
  }

  document.getElementById('deviceSelect').addEventListener('change', async (e) => {
    const id = e.target.value;
    if (!id) return;

    if (selectedDeviceId) socket.emit('leave-device', selectedDeviceId);
    selectedDeviceId = id;
    socket.emit('join-device', id);

    // Güzergahı temizle
    routePolyline.setLatLngs([]);
    alarmMarkers.forEach(m => map.removeLayer(m));
    alarmMarkers.length = 0;
    if (vehicleMarker) { map.removeLayer(vehicleMarker); vehicleMarker = null; }

    // Geçmiş veri yükle
    await Promise.all([
      loadHistory(id),
      loadRoute(id),
      loadAlarms(),
      loadStats(id),
      loadAlarmStats()
    ]);
  });

  async function loadHistory(deviceId) {
    const data = ensureArray(await api(`/api/sensor/data/${deviceId}?limit=50`));
    // Grafikleri sıfırla
    [accelChart, gyroChart, speedChart].forEach(c => {
      c.data.labels = [];
      c.data.datasets.forEach(ds => { ds.data = []; });
    });

    data.forEach(d => {
      const t = new Date(d.timestamp).toLocaleTimeString('tr-TR');
      if (d.accelerometer) {
        accelChart.data.labels.push(t);
        accelChart.data.datasets[0].data.push(d.accelerometer.x);
        accelChart.data.datasets[1].data.push(d.accelerometer.y);
        accelChart.data.datasets[2].data.push(d.accelerometer.z);
      }
      if (d.gyroscope) {
        gyroChart.data.labels.push(t);
        gyroChart.data.datasets[0].data.push(d.gyroscope.z);
      }
      if (d.speed != null) {
        speedChart.data.labels.push(t);
        speedChart.data.datasets[0].data.push(d.speed);
      }
    });

    accelChart.update('none');
    gyroChart.update('none');
    speedChart.update('none');
  }

  async function loadRoute(deviceId) {
    const pts = ensureArray(await api(`/api/sensor/route/${deviceId}?limit=200`));
    if (!pts.length) return;

    const latlngs = pts.map(p => [p.lat, p.lng]);
    routePolyline.setLatLngs(latlngs);

    const last = pts[pts.length - 1];
    updateMap(last.lat, last.lng, last.speed);
    map.fitBounds(routePolyline.getBounds(), { padding: [30, 30] });
  }

  async function loadStats(deviceId) {
    const s = await api(`/api/sensor/stats/${deviceId}`);
    document.getElementById('statAvgSpeed').innerHTML =
      `${s.avgSpeed} <span style="font-size:1rem">km/h</span>`;
    document.getElementById('statMaxSpeed').innerHTML =
      `${s.maxSpeed} <span style="font-size:1rem">km/h</span>`;
  }

  // ─── Gerçek zamanlı sensör güncellemesi ────────────────────
  function onSensorUpdate({ sensorData, alarms, tsAnalysis }) {
    const t  = new Date().toLocaleTimeString('tr-TR');
    const sd = sensorData;

    // Cihaz durumu
    const statusEl = document.getElementById('deviceStatus');
    statusEl.textContent = 'Aktif';
    statusEl.className   = 'badge bg-success';

    // Grafik güncellemesi
    if (sd.accelerometer) {
      pushToChart(accelChart, t, sd.accelerometer.x, sd.accelerometer.y, sd.accelerometer.z);
    }
    if (sd.gyroscope) {
      pushToChart(gyroChart, t, sd.gyroscope.z);
    }
    if (sd.speed != null) {
      pushToChart(speedChart, t, sd.speed);
    }

    // Harita
    if (sd.gps?.latitude) {
      updateMap(sd.gps.latitude, sd.gps.longitude, sd.speed);
    }

    // Zaman serisi analiz kutusu
    if (tsAnalysis) {
      const msg   = document.getElementById('tsMsg');
      const badge = document.getElementById('tsBadge');
      const zsEl  = document.getElementById('tsZScore');
      msg.textContent   = tsAnalysis.message;
      zsEl.textContent  = `Z-skor: ${tsAnalysis.zScore}  |  Ort: ${tsAnalysis.mean} m/s²`;
      badge.innerHTML   = tsAnalysis.anomaly
        ? '<span class="anomaly-badge">ANOMALİ</span>'
        : '<span class="normal-badge">NORMAL</span>';
    }
  }

  // ─── Yeni alarm bildirimi ──────────────────────────────────
  function onNewAlarm(alarms) {
    alarms.forEach(alarm => {
      showToast(alarm);
      // Haritaya alarm marker ekle
      const loc = alarm.sensorSnapshot?.location;
      if (loc?.latitude) {
        addAlarmMarker(loc.latitude, loc.longitude, alarm.type, alarm.severity);
      }
    });
    loadAlarms();
    loadAlarmStats();

    const unresolved = parseInt(document.getElementById('statAlarms').textContent) + alarms.length;
    document.getElementById('statAlarms').textContent = unresolved;
  }

  // ─── Toast bildirimi ───────────────────────────────────────
  const typeLabels = {
    SUDDEN_BRAKE:        '🛑 Ani Fren',
    SUDDEN_ACCELERATION: '🚀 Ani Hızlanma',
    SHARP_TURN:          '↩️ Sert Dönüş',
    VIBRATION_THRESHOLD: '⚡ Sarsıntı',
    SPEEDING:            '⚠️ Hız Aşımı',
    OFF_ROUTE:           '🗺️ Güzergah Dışı'
  };

  function showToast(alarm) {
    const container = document.getElementById('toastContainer');
    const el = document.createElement('div');
    el.className = `toast-alarm ${alarm.severity}`;
    el.innerHTML = `
      <div style="font-weight:700;font-size:.85rem">${typeLabels[alarm.type] || alarm.type}</div>
      <div style="font-size:.78rem;color:#8b8fa8;margin-top:3px">${alarm.description}</div>
      <div style="font-size:.72rem;color:#8b8fa8;margin-top:2px">Önem: ${alarm.severity}</div>
    `;
    container.appendChild(el);
    setTimeout(() => el.remove(), 5000);
  }

  // ─── Alarm tablosu ─────────────────────────────────────────
  async function loadAlarms() {
    const resolved = document.getElementById('alarmFilter').value;
    let   url      = '/api/alarms?limit=30';
    if (resolved !== '') url += `&resolved=${resolved}`;

    const alarms = ensureArray(await api(url));
    renderAlarmTable(alarms);
  }

  function renderAlarmTable(alarms) {
    const tbody = document.getElementById('alarmTableBody');
    if (!alarms.length) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:#8b8fa8;padding:24px">Alarm bulunamadı.</td></tr>';
      return;
    }

    tbody.innerHTML = alarms.map(a => `
      <tr>
        <td style="white-space:nowrap">${new Date(a.timestamp).toLocaleString('tr-TR')}</td>
        <td>${a.device?.name || '—'}<br><small style="color:#8b8fa8">${a.device?.deviceId || ''}</small></td>
        <td><span class="alarm-type-badge">${typeLabels[a.type] || a.type}</span></td>
        <td><span class="badge-severity sev-${a.severity}">${a.severity}</span></td>
        <td style="font-size:.8rem;max-width:220px">${a.description || '—'}</td>
        <td>${a.sensorSnapshot?.speed != null ? a.sensorSnapshot.speed.toFixed(0) + ' km/h' : '—'}</td>
        <td>${a.resolved
          ? '<span style="color:#2ecc71;font-size:.8rem">✓ Çözümlendi</span>'
          : '<span style="color:#e74c3c;font-size:.8rem">● Aktif</span>'}</td>
        <td>${!a.resolved
          ? `<button class="btn-resolve" onclick="resolveAlarm('${a._id}')">Çöz</button>`
          : ''}</td>
      </tr>
    `).join('');
  }

  window.resolveAlarm = async (id) => {
    await api(`/api/alarms/${id}/resolve`, { method: 'PUT' });
    loadAlarms();
    loadAlarmStats();
  };

  document.getElementById('alarmFilter').addEventListener('change', loadAlarms);
  document.getElementById('refreshAlarmsBtn').addEventListener('click', loadAlarms);

  // ─── Alarm istatistikleri ──────────────────────────────────
  async function loadAlarmStats() {
    const stats = await api('/api/alarms/stats');
    document.getElementById('statAlarms').textContent = stats.unresolved || 0;

    // Tür dağılımı
    if (!stats) return;
    const typeData  = stats.byType  || [];
    const typeNames = { SUDDEN_BRAKE:'Ani Fren', SUDDEN_ACCELERATION:'Ani Hızlanma',
                        SHARP_TURN:'Sert Dönüş', VIBRATION_THRESHOLD:'Sarsıntı',
                        SPEEDING:'Hız Aşımı', OFF_ROUTE:'Güzergah Dışı' };

    alarmTypeChart.data.labels   = typeData.map(t => typeNames[t._id] || t._id);
    alarmTypeChart.data.datasets[0].data = typeData.map(t => t.count);
    alarmTypeChart.update('none');

    // Önem dağılımı
    const sevData = stats.bySeverity || [];
    alarmSevChart.data.labels   = sevData.map(s => s._id);
    alarmSevChart.data.datasets[0].data = sevData.map(s => s.count);
    alarmSevChart.update('none');
  }

  // ─── Cihaz tablosu (admin) ────────────────────────────────
  function renderDeviceTable(devices) {
    const tbody = document.getElementById('deviceTableBody');
    tbody.innerHTML = devices.map(d => `
      <tr>
        <td><code style="color:#74b9ff">${d.deviceId}</code></td>
        <td>${d.name}</td>
        <td>${d.vehicle?.plate || '—'}</td>
        <td>${d.owner?.fullName || d.owner?.username || '—'}</td>
        <td style="font-size:.8rem">${d.lastSeen
          ? new Date(d.lastSeen).toLocaleString('tr-TR')
          : 'Henüz bağlanmadı'}</td>
        <td><span class="badge ${d.isActive ? 'bg-success' : 'bg-secondary'}">
          ${d.isActive ? 'Aktif' : 'Pasif'}
        </span></td>
        <td><button class="btn-resolve" style="border-color:#dc3545;color:#dc3545"
          onclick="deleteDevice('${d._id}')">Sil</button></td>
      </tr>
    `).join('');
  }

  window.deleteDevice = async (id) => {
    if (!confirm('Bu cihazı silmek istediğinizden emin misiniz?')) return;
    await api(`/api/devices/${id}`, { method: 'DELETE' });
    loadDevices();
  };

  // ─── Cihaz ekleme modal ───────────────────────────────────
  const modal     = document.getElementById('addDeviceModal');
  const showModal = () => { modal.style.display = 'flex'; };
  const hideModal = () => { modal.style.display = 'none'; };

  document.getElementById('addDeviceBtn').addEventListener('click',   showModal);
  document.getElementById('closeModalBtn').addEventListener('click',  hideModal);
  modal.addEventListener('click', (e) => { if (e.target === modal) hideModal(); });

  document.getElementById('saveDeviceBtn').addEventListener('click', async () => {
    const deviceId = document.getElementById('newDeviceId').value.trim();
    const name     = document.getElementById('newDeviceName').value.trim();
    const plate    = document.getElementById('newPlate').value.trim();
    const vehicle  = document.getElementById('newVehicle').value.trim();
    const errEl    = document.getElementById('modalError');

    if (!deviceId || !name) { errEl.textContent = 'Cihaz ID ve isim zorunludur.'; return; }
    errEl.textContent = '';

    try {
      const [brand, ...modelParts] = vehicle.split(' ');
      await api('/api/devices', {
        method: 'POST',
        body: JSON.stringify({
          deviceId, name,
          vehicle: { plate, brand, model: modelParts.join(' ') }
        })
      });
      hideModal();
      loadDevices();
    } catch {
      errEl.textContent = 'Cihaz eklenemedi. Bu ID zaten kullanılıyor olabilir.';
    }
  });

  // ─── İlk yükleme ──────────────────────────────────────────
  async function init() {
    await loadDevices();
    await loadAlarms();
    await loadAlarmStats();
  }

  init();
})();

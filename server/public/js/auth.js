/* Login / Register sayfası */
(function () {
  const API = '';

  // Zaten giriş yapılmışsa dashboard'a yönlendir
  if (localStorage.getItem('gsp_token')) {
    window.location.href = '/dashboard';
    return;
  }

  // Tab geçişi
  const tabs = document.querySelectorAll('[data-tab]');
  const loginForm    = document.getElementById('loginForm');
  const registerForm = document.getElementById('registerForm');

  tabs.forEach(btn => {
    btn.addEventListener('click', () => {
      tabs.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const tab = btn.dataset.tab;
      loginForm.classList.toggle('d-none', tab !== 'login');
      registerForm.classList.toggle('d-none', tab !== 'register');
      hideAlert();
    });
  });

  function showAlert(msg, type = 'danger') {
    const box = document.getElementById('alertBox');
    box.className = `alert alert-${type} py-2 mb-3`;
    box.textContent = msg;
    box.classList.remove('d-none');
  }

  function hideAlert() {
    document.getElementById('alertBox').classList.add('d-none');
  }

  async function apiPost(path, body) {
    const res = await fetch(`${API}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || data.errors?.[0]?.msg || 'Hata oluştu.');
    return data;
  }

  // Login
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideAlert();
    try {
      const data = await apiPost('/api/auth/login', {
        email:    document.getElementById('loginEmail').value.trim(),
        password: document.getElementById('loginPassword').value
      });
      localStorage.setItem('gsp_token', data.token);
      localStorage.setItem('gsp_user',  JSON.stringify(data.user));
      window.location.href = '/dashboard';
    } catch (err) {
      showAlert(err.message);
    }
  });

  // Register
  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideAlert();
    try {
      const data = await apiPost('/api/auth/register', {
        username: document.getElementById('regUsername').value.trim(),
        fullName: document.getElementById('regFullName').value.trim(),
        email:    document.getElementById('regEmail').value.trim(),
        password: document.getElementById('regPassword').value,
        role:     document.getElementById('regRole').value
      });
      localStorage.setItem('gsp_token', data.token);
      localStorage.setItem('gsp_user',  JSON.stringify(data.user));
      window.location.href = '/dashboard';
    } catch (err) {
      showAlert(err.message);
    }
  });
})();

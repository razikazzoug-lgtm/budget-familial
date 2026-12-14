// Branche l'application sur Firebase : connexion Google, base Firestore partagée,
// import de sauvegarde et installation sur le téléphone. Aucun réglage ici : voir config.js.
(function () {
  const C = window.BF_CONFIG || {};
  const people = C.people || {};
  // Les adresses sont stockées sous forme d'empreinte SHA-256 (ou en clair, si on préfère).
  const norm = e => String(e || '').trim().toLowerCase();
  async function sha(s) {
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  }
  async function whoIs(email) {
    const em = norm(email), h = await sha(em);
    return Object.keys(people).find(k => norm(people[k]) === em || norm(people[k]) === h) || null;
  }
  const configured = !!(window.firebase && C.firebase && C.firebase.apiKey && !/COLLER/.test(C.firebase.apiKey));
  let resolveDb;
  const dbP = new Promise(r => (resolveDb = r));
  // L'application demande sa base avec window.claude.use('db') : on lui donne Firestore.
  window.claude = { use: async n => (n === 'db' ? dbP : null) };

  const domReady = new Promise(r => (document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', r) : r()));
  let gate = null;
  async function showGate(kind, info) {
    await domReady;
    if (!gate) {
      gate = document.createElement('dialog');
      gate.className = 'dlg';
      gate.addEventListener('cancel', e => e.preventDefault());
      document.body.appendChild(gate);
    }
    const msg = {
      login: `<p class="mute" style="margin:0">Connectez-vous avec votre compte Google pour voir le budget du couple.</p>
        <button class="btn pri" id="gLogin" type="button" style="min-height:56px;font-size:18px">Se connecter avec Google</button>`,
      denied: `<p style="margin:0">Le compte <b>${String(info || '').replace(/[<>&]/g, '')}</b> n’a pas accès à ce budget.</p>
        <button class="btn" id="gOut" type="button">Changer de compte</button>`,
      wait: `<p class="mute" style="margin:0">Connexion…</p>`
    }[kind];
    gate.innerHTML = `<form method="dialog" style="text-align:center"><h3>Budget familial</h3>${msg}<p id="gErr" class="out" style="margin:0;font-size:14px"></p></form>`;
    const b = gate.querySelector('#gLogin'); if (b) b.onclick = login;
    const o = gate.querySelector('#gOut'); if (o) o.onclick = () => firebase.auth().signOut();
    if (gate.open) gate.close();
    gate.showModal(); // ouvert en dernier : passe devant le choix du profil
  }
  function hideGate() { if (gate && gate.open) gate.close(); }
  function showErr(e) {
    const el = gate && gate.querySelector('#gErr');
    const t = e && e.code === 'auth/unauthorized-domain'
      ? 'Ce site n’est pas autorisé dans Firebase (Authentication > Paramètres > Domaines autorisés).'
      : 'Connexion impossible : ' + ((e && (e.code || e.message)) || 'erreur inconnue');
    if (el) el.textContent = t; else alert(t);
  }

  async function login() {
    const auth = firebase.auth();
    const p = new firebase.auth.GoogleAuthProvider();
    p.setCustomParameters({ prompt: 'select_account' });
    try { await auth.signInWithPopup(p); }
    catch (e) {
      if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/cancelled-popup-request'].includes(e.code)) {
        try { await auth.signInWithRedirect(p); } catch (e2) { showErr(e2); }
      } else if (e.code !== 'auth/popup-closed-by-user') showErr(e);
    }
  }

  if (!configured) {
    // Sans config.js rempli, l'application fonctionne seule sur cet appareil.
    resolveDb(null);
  } else {
    firebase.initializeApp(C.firebase);
    const auth = firebase.auth();
    const fs = firebase.firestore();
    try { fs.settings({ ignoreUndefinedProperties: true, merge: true }); } catch (e) {}
    fs.enablePersistence({ synchronizeTabs: true }).catch(() => {}); // marche aussi sans réseau

    auth.getRedirectResult().catch(e => { showGate('login').then(() => showErr(e)); });

    auth.onAuthStateChanged(async u => {
      if (!u) return showGate('login');
      // Le profil (Razik ou Kahina) se choisit tout seul selon le compte Google.
      const who = await whoIs(u.email);
      if (!who) return showGate('denied', norm(u.email));
      hideGate();
      await domReady;
      let cur = null; try { cur = localStorage.getItem('bf-me'); } catch (e) {}
      const d = document.getElementById('dWho');
      if (who && d) {
        try { localStorage.setItem('bf-me', who); } catch (e) {}
        if (d.open) d.close(who);
        else if (cur !== who) { d.showModal(); d.close(who); }
      }
      resolveDb(fs);
    });

    window.bfLogout = () => {
      if (!confirm('Se déconnecter de ce téléphone ?')) return;
      try { localStorage.removeItem('bf-me'); } catch (e) {}
      auth.signOut().then(() => location.reload());
    };

    // Import d'une sauvegarde JSON (celle du bouton « Copier / Télécharger une sauvegarde »).
    window.bfImport = async () => {
      await domReady;
      const d = document.createElement('dialog');
      d.className = 'dlg';
      d.innerHTML = `<form method="dialog"><h3>Importer une sauvegarde</h3>
        <p class="mute" style="margin:0">Choisissez le fichier .json, ou collez le texte de la sauvegarde.</p>
        <label>Fichier<input type="file" id="iFile" accept=".json,application/json"></label>
        <label>Ou texte collé<textarea id="iTxt" rows="6" style="border:1px solid var(--line);border-radius:8px;padding:8px;background:var(--bg);color:var(--ink);font-size:14px"></textarea></label>
        <div class="acts"><button class="btn" value="no">Annuler</button><button class="btn pri" id="iGo" type="button">Importer</button></div></form>`;
      document.body.appendChild(d);
      d.addEventListener('close', () => d.remove());
      d.querySelector('#iGo').onclick = async () => {
        const f = d.querySelector('#iFile').files[0];
        const txt = f ? await f.text() : d.querySelector('#iTxt').value;
        let data; try { data = JSON.parse(txt); } catch (e) { alert('Ce texte n’est pas une sauvegarde valide.'); return; }
        if (!data || !data.settings) { alert('Sauvegarde incomplète : les réglages sont absents.'); return; }
        const ops = [['settings/main', data.settings]];
        (data.recurring || []).forEach(x => x && x.id && ops.push(['recurring/' + x.id, x]));
        (data.transactions || []).forEach(x => x && x.id && ops.push(['transactions/' + x.id, x]));
        (data.marks || []).forEach(m => Array.isArray(m) && m[0] && ops.push(['marks/' + m[0], m[1]]));
        if (!confirm(`Importer ${ops.length} éléments ? Les éléments du même nom seront remplacés.`)) return;
        try {
          for (let i = 0; i < ops.length; i += 400) {
            const b = fs.batch();
            ops.slice(i, i + 400).forEach(([p, v]) => b.set(fs.doc(p), v));
            await b.commit();
          }
          d.close();
          alert('Import terminé : ' + ops.length + ' éléments.');
        } catch (e) { alert('Import impossible : ' + (e.code || e.message)); }
      };
      d.showModal();
    };
  }

  // Installation sur l'écran d'accueil et fonctionnement hors ligne.
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})();

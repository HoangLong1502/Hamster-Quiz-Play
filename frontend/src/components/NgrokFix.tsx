const script = `(function(){
  var host = location.hostname;
  if (!/\\.ngrok(-free)?\\.(dev|app|io)$/.test(host)) return;
  document.cookie = 'abuse_interstitial=' + host + '; path=/; max-age=604800; Secure; SameSite=Lax';
  var originalFetch = window.fetch;
  if (originalFetch) {
    window.fetch = function(input, init){
      var raw = typeof input === 'string' ? input : (input && input.url) || '';
      var same = false;
      try { same = new URL(raw, location.href).origin === location.origin; } catch (e) { same = false; }
      if (!same) return originalFetch(input, init);
      var next = init ? Object.assign({}, init) : {};
      var headers = new Headers(next.headers || (typeof input !== 'string' && input ? input.headers : undefined) || {});
      if (!headers.has('ngrok-skip-browser-warning')) headers.set('ngrok-skip-browser-warning', '1');
      next.headers = headers;
      return originalFetch(input, next);
    };
  }
  var originalOpen = XMLHttpRequest.prototype.open;
  var originalSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function(method, url){
    try { this.__qpSame = new URL(url, location.href).origin === location.origin; } catch (e) { this.__qpSame = false; }
    return originalOpen.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function(){
    if (this.__qpSame) { try { this.setRequestHeader('ngrok-skip-browser-warning', '1'); } catch (e) {} }
    return originalSend.apply(this, arguments);
  };
  function rescueStyles(){
    var links = document.querySelectorAll('link[rel="stylesheet"]');
    Array.prototype.forEach.call(links, function(link){
      if (!link.href || link.dataset.qp) return;
      var broken = false;
      try { broken = !link.sheet || link.sheet.cssRules.length === 0; } catch (e) { broken = true; }
      if (!broken) return;
      link.dataset.qp = '1';
      window.fetch(link.href).then(function(response){ return response.text(); }).then(function(css){
        if (!css || css.indexOf('<html') !== -1) return;
        var style = document.createElement('style');
        style.setAttribute('data-qp', 'rescued');
        style.textContent = css;
        document.head.appendChild(style);
      }).catch(function(){});
    });
  }
  try {
    var url = new URL(location.href);
    if (url.searchParams.get('ns') !== '1') {
      document.documentElement.style.visibility = 'hidden';
      url.searchParams.set('ns', '1');
      location.replace(url.toString());
      return;
    }
  } catch (e) {}
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function(){ rescueStyles(); bootJoin(); });
  else { rescueStyles(); bootJoin(); }
})();
function bootJoin(){
  var form = document.querySelector('form.join-sheet');
  if (!form || form.dataset.qpJoin) return;
  form.dataset.qpJoin = '1';
  var parts = location.pathname.split('/').filter(Boolean);
  var code = (parts[parts.length - 1] || '').toUpperCase();
  if (!code) return;
  form.addEventListener('submit', function(event){
    if (window.__qpReact) return;
    event.preventDefault();
    event.stopPropagation();
    var input = document.getElementById('player-name');
    var name = input ? input.value : '';
    var button = form.querySelector('button[type="submit"]');
    if (button) button.textContent = 'Joining…';
    window.fetch('/api/join/' + encodeURIComponent(code), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayName: name })
    }).then(function(response){
      return response.json().then(function(body){ return { ok: response.ok, body: body }; });
    }).then(function(result){
      if (!result.ok) {
        if (button) button.textContent = 'Join game';
        var message = result.body && (result.body.message || result.body.error) || 'Could not join.';
        if (Array.isArray(message)) message = message.join(' ');
        var err = form.querySelector('[data-join-error]');
        if (!err) {
          err = document.createElement('p');
          err.setAttribute('data-join-error', '1');
          err.style.cssText = 'margin:12px 0 0;border-radius:14px;background:#fff1f2;color:#be123c;padding:10px 12px;font-size:14px;font-weight:800';
          if (button) form.insertBefore(err, button);
        }
        err.textContent = String(message);
        return;
      }
      localStorage.setItem('quizplay-player:' + code, JSON.stringify({
        token: result.body.sessionToken,
        displayName: result.body.displayName,
        playerId: result.body.playerId
      }));
      window.__qpPendingPlay = code;
      window.dispatchEvent(new Event('qp-joined'));
    }).catch(function(){
      if (button) button.textContent = 'Join game';
    });
  });
}`;

export function NgrokFix() {
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: 'html,body{margin:0;padding:0;background:#7ec8ff}button,input,textarea{font-family:inherit}' }} />
      <script dangerouslySetInnerHTML={{ __html: script }} />
    </>
  );
}

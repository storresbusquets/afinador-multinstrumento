// Registro del Service Worker (funcionamiento sin conexión) y aviso de
// versión nueva.

// En desarrollo local el Service Worker se desactiva para no ver archivos
// viejos de la caché mientras se programa. Para probarlo en local, abrir la
// página con `?sw` al final de la dirección.
function isLocalDevelopment() {
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  return local && !new URLSearchParams(location.search).has('sw');
}

export async function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || isLocalDevelopment()) {
    return;
  }

  const banner = document.getElementById('update-banner');
  const button = document.getElementById('update-button');
  let updateAccepted = false;

  // Cuando la versión nueva toma el control, se recarga la página, pero solo
  // si el usuario lo pidió. (En la primera instalación también cambia el
  // control y ahí no hay que recargar.)
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (updateAccepted) {
      updateAccepted = false;
      location.reload();
    }
  });

  function offerUpdate(worker) {
    banner.hidden = false;
    button.disabled = false;
    button.onclick = () => {
      updateAccepted = true;
      button.disabled = true;
      worker.postMessage({ type: 'SKIP_WAITING' });
    };
  }

  let registration;
  try {
    registration = await navigator.serviceWorker.register('./service-worker.js');
  } catch (error) {
    console.error('No se pudo registrar el Service Worker:', error);
    return;
  }

  // Una versión nueva que ya estaba descargada de una visita anterior.
  if (registration.waiting && navigator.serviceWorker.controller) {
    offerUpdate(registration.waiting);
  }

  registration.addEventListener('updatefound', () => {
    const worker = registration.installing;
    worker?.addEventListener('statechange', () => {
      // Con un controlador previo, "installed" significa versión nueva en espera.
      if (worker.state === 'installed' && navigator.serviceWorker.controller) {
        offerUpdate(worker);
      }
    });
  });

  // Las apps instaladas pueden quedar abiertas días: al volver a ellas se
  // busca si hay una versión nueva.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      registration.update().catch(() => {});
    }
  });
}

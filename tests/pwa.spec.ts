import { expect, test, type Page, type TestInfo } from '@playwright/test';

// Los nombres del catálogo provienen de la API y pueden cambiar. Este texto
// fijo identifica la vista de Servicios sin acoplar la prueba a datos semilla.
const textoCatalogo = /servicios disponibles para reservar en sucursal/i;
const textoSinConexion = /sin conexión|conexión perdida|estás desconectado/i;
const textoConexionRestablecida = /conexión(?: a internet)? restablecida|de nuevo en línea|conexión recuperada/i;

async function abrir(page: Page, ruta: string) {
  const respuesta = await page.goto(ruta);
  expect(respuesta?.ok(), `La ruta ${ruta} debe responder correctamente`).toBe(true);
}

async function captura(page: Page, info: TestInfo, nombre: string) {
  await info.attach(nombre, {
    body: await page.screenshot(),
    contentType: 'image/png',
  });
}

async function esperarServiceWorker(page: Page) {
  return page.evaluate(async () => {
    if (!navigator.serviceWorker) {
      throw new Error('La página no tiene acceso a la API de Service Worker.');
    }

    const registro = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error('El Service Worker no quedó listo en 15 s.')), 15_000);
      }),
    ]);

    return {
      scope: registro.scope,
      script: registro.active?.scriptURL,
    };
  });
}

test('PW-01 Cargar Inicio', async ({ page }, info) => {
  await abrir(page, '/');
  await expect(page.getByText('Barbería Carlyn', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: /servicios/i }).first()).toBeVisible();
  await captura(page, info, 'C1 - Página de Inicio');
});

test('PW-02 Navegar a Servicios', async ({ page }) => {
  await abrir(page, '/');
  // En escritorio, la navegación principal expone "Servicios" como botón y
  // dirige al catálogo. El enlace homónimo del footer apunta a #servicios.
  await page.getByRole('button', { name: /^servicios$/i }).click();
  await expect(page).toHaveURL(/\/servicios\/?(?:[?#].*)?$/);
  await expect(page.getByRole('heading', { name: /servicios/i }).first()).toBeVisible();
  await expect(page.getByText(textoCatalogo).first()).toBeVisible();
});

test('PW-03 Abrir Login', async ({ page }) => {
  await abrir(page, '/login');
  const identificador = page.locator(
    'input[type="email"], input[autocomplete="username"], input[name="username"], input[name="email"]'
  );

  await expect(identificador.first()).toBeVisible();
  await expect(page.locator('input[type="password"]').first()).toBeVisible();
});

test('PW-04 Registrar Service Worker', async ({ page }, info) => {
  await abrir(page, '/');
  const registro = await esperarServiceWorker(page);
  expect(registro.script).toBeTruthy();

  await info.attach('C2 - Service Worker', {
    body: JSON.stringify(registro, null, 2),
    contentType: 'application/json',
  });
});

test('PW-05 Validar manifest', async ({ page }, info) => {
  await abrir(page, '/');
  const enlace = page.locator('link[rel~="manifest"]');
  await expect(enlace).toHaveAttribute('href', /manifest\.webmanifest(?:[?#].*)?$/);

  const url = new URL((await enlace.getAttribute('href'))!, page.url());
  const respuesta = await page.request.get(url.href);
  expect(respuesta.ok()).toBe(true);

  const manifest = await respuesta.json();
  expect(manifest.name).toMatch(/\S/);
  expect(manifest.display).toBe('standalone');

  await info.attach('C2 - Manifest', {
    body: JSON.stringify({ url: url.href, name: manifest.name, display: manifest.display }, null, 2),
    contentType: 'application/json',
  });
});

test('PW-06 Recargar Servicios sin conexión', async ({ page, context }, info) => {
  await abrir(page, '/servicios');
  await esperarServiceWorker(page);

  // Recarga con conexión para que el Service Worker controle la página.
  await page.reload();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await expect(page.getByText(textoCatalogo).first()).toBeVisible();

  await context.setOffline(true);
  await page.reload();

  const catalogo = page.getByText(textoCatalogo);
  const aviso = page.getByText(textoSinConexion);
  await expect(catalogo.or(aviso).filter({ visible: true }).first()).toBeVisible();
  await captura(page, info, 'C3 - Servicios después de recargar sin conexión');
});

test('PW-07 Mostrar y ocultar avisos de conectividad', async ({ page, context }, info) => {
  await abrir(page, '/');
  await expect(page.getByRole('link', { name: /servicios/i }).first()).toBeVisible();

  const avisoOffline = page.getByText(textoSinConexion).first();
  const avisoOnline = page.getByText(textoConexionRestablecida).first();

  await context.setOffline(true);
  await expect(avisoOffline).toBeVisible();
  await captura(page, info, 'C3 - Aviso sin conexión');
  await expect(avisoOffline).toBeHidden({ timeout: 10_000 });

  await context.setOffline(false);
  await expect(avisoOnline).toBeVisible();
  await captura(page, info, 'C3 - Aviso de conexión restablecida');
  await expect(avisoOnline).toBeHidden({ timeout: 10_000 });
});

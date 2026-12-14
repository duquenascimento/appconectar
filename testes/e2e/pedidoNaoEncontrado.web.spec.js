import { expect } from '@wdio/globals';
import { criarApiFalsa, PORTA_API_FALSA } from './apiFalsa.js';

/**
 * Detalhe do pedido que não carrega: o modal "Pedido não encontrado" tem que
 * levar à lista de pedidos e sumir. Usa a API falsa (testes/e2e/apiFalsa.js),
 * que lista o pedido 46361_C757 mas responde 404 em /v2/orders/:id.
 *
 *   terminal 1:  npm run web:e2e
 *   terminal 2:  npx wdio run wdio.web.conf.js --spec testes/e2e/pedidoNaoEncontrado.web.spec.js
 *
 * Variáveis opcionais: E2E_APP_URL (padrão http://localhost:8081) e
 * E2E_PORTA_API_FALSA (padrão 3333, tem que ser a mesma do web).
 */
describe('Detalhe do pedido não encontrado - Web', () => {
  const APP_URL = process.env.E2E_APP_URL || 'http://localhost:8081';
  const ID_INEXISTENTE = '46361_C757';
  const BOTAO_OK = '//*[normalize-space(text())="Ok"]';
  const api = criarApiFalsa();

  before(async () => {
    await api.iniciar();
  });

  after(async () => {
    await api.parar();
  });

  async function entrarComoCliente() {
    await browser.url(APP_URL);
    await browser.deleteCookies();
    await browser.execute(() => localStorage.clear());
    await browser.url(APP_URL);
    // O app limpa os dados locais na primeira abertura (troca de versão); só depois
    // disso a sessão pode ser gravada.
    await $('[data-testid="botao-entrar"]').waitForDisplayed({ timeout: 60000 });
    await browser.pause(1500);
    const token = api.criarSessaoCliente();
    await browser.execute((valor) => {
      document.cookie = `token=${valor}; path=/`;
      localStorage.setItem('userRoles', JSON.stringify(['client']));
    }, token);
  }

  async function abrirDetalhePelaUrl() {
    await browser.url(`${APP_URL}/orderDetailsScreen?orderId=${ID_INEXISTENTE}`);
    await $('[data-testid="alerta-titulo"]').waitForDisplayed({ timeout: 30000 });
  }

  async function esperarListaSemModal() {
    await browser.waitUntil(async () => (await browser.getUrl()).includes('/ordersScreen'), {
      timeout: 15000,
      timeoutMsg: 'Não navegou para /ordersScreen depois do Ok',
    });
    await $('[data-testid="lista-pedidos"]').waitForExist({
      timeout: 30000,
      timeoutMsg: 'A lista de pedidos não apareceu',
    });
    await browser.pause(1500);

    expect(await $$('[data-testid="alerta-titulo"]').length).toBe(0);
    expect(await $$(BOTAO_OK).length).toBe(0);
    expect(await browser.getUrl()).toContain('/ordersScreen');
  }

  it('mostra o modal com título e Ok, sem mensagem', async function () {
    this.timeout(180000);
    await entrarComoCliente();
    await abrirDetalhePelaUrl();

    expect(await $('[data-testid="alerta-titulo"]').getText()).toBe('Pedido não encontrado');
    expect(await $('[data-testid="alerta-mensagem"]').getText()).toBe('');
    expect(await $(BOTAO_OK).isDisplayed()).toBe(true);
  });

  it('abrindo o detalhe pela URL, Ok leva à lista de pedidos e o modal some', async function () {
    this.timeout(180000);
    await entrarComoCliente();
    await abrirDetalhePelaUrl();

    await $(BOTAO_OK).click();

    await esperarListaSemModal();
  });

  it('abrindo o detalhe pela lista, Ok volta à lista e o modal some', async function () {
    this.timeout(180000);
    await entrarComoCliente();
    await browser.url(`${APP_URL}/ordersScreen`);
    const pedido = await $(`[data-testid="pedido-${ID_INEXISTENTE}"]`);
    await pedido.waitForDisplayed({ timeout: 60000 });
    await pedido.click();
    await $('[data-testid="alerta-titulo"]').waitForDisplayed({ timeout: 30000 });

    await $(BOTAO_OK).click();

    await esperarListaSemModal();
    expect(await $(`[data-testid="pedido-${ID_INEXISTENTE}"]`).isDisplayed()).toBe(true);
  });

  it('a tela chamou a rota do pedido na API falsa', async () => {
    expect(api.requisicoes('GET', `/v2/orders/${ID_INEXISTENTE}`).length).toBeGreaterThan(0);
    console.log('Rotas não simuladas:', api.naoSimuladas(), `(porta ${PORTA_API_FALSA})`);
  });
});

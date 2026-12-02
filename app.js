/**
 * Rateio da Conta de Água - Prédio Particular (6 Unidades)
 * Sanepar Curitiba (1 Hidrômetro Unificado) + Persistência via Google Sheets (Apps Script)
 */

// Opcional: caso publique em repositório privado e queira fixar a URL da sua Planilha no código,
// cole a URL /exec abaixo entre as aspas.
const DEFAULT_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbzv3QfsdIGcEvdx-uoXykoflwUM7DzKDVk9o_K5ugR6lgZKBvXRsI_mt1p5qkymrfLi/exec';

const STORAGE_KEYS = {
  CONFIG: 'agua_predio_config_v1',
  HISTORICO: 'agua_predio_historico_v1',
  API_URL: 'agua_predio_api_url_v1',
  API_PIN: 'agua_predio_api_pin_v1'
};

const CONFIG_PADRAO = {
  modoTaxaFixa: 'percentual', // 'percentual' | 'valor_total' | 'valor_unidade'
  taxaComumPercent: 0,
  taxaFixaValor: 0,
  unidades: [
    {
      id: 1,
      nome: 'Apartamento 01',
      local: '1º Andar',
      tipo: 'Residencial',
      descricao: '1 adulto',
      peso: 1.0,
      badgeClass: 'badge-residencial'
    },
    {
      id: 2,
      nome: 'Apartamento 02',
      local: '1º Andar',
      tipo: 'Comercial',
      descricao: 'Salão de Cabeleireiro',
      peso: 4.0,
      badgeClass: 'badge-comercial'
    },
    {
      id: 3,
      nome: 'Apartamento 03',
      local: '2º Andar',
      tipo: 'Residencial',
      descricao: '3 adultos',
      peso: 3.0,
      badgeClass: 'badge-residencial'
    },
    {
      id: 4,
      nome: 'Apartamento 04',
      local: '2º Andar',
      tipo: 'Comercial',
      descricao: 'Dentista Protético',
      peso: 2.5,
      badgeClass: 'badge-comercial'
    },
    {
      id: 5,
      nome: 'Apartamento 05',
      local: '3º Andar',
      tipo: 'Residencial',
      descricao: '4 adultos',
      peso: 4.0,
      badgeClass: 'badge-residencial'
    },
    {
      id: 6,
      nome: 'Apartamento 06',
      local: '3º Andar',
      tipo: 'Residencial',
      descricao: '3 adultos',
      peso: 3.0,
      badgeClass: 'badge-residencial'
    }
  ]
};

// Estado Global
let configAtual = carregarConfiguracaoLocal();
let historicoMensal = carregarHistoricoLocal();
let apiUrlAtual = carregarApiUrlLocal();
let apiPinAtual = carregarApiPinLocal();

let chartPizza = null;
let chartBarras = null;

// Estados temporários do modal de configurações
let modoTaxaModalTemp = 'percentual';
let unidadesModalTemp = [];

// -------------------------------------------------------------
// Utilitários de Formatação e Segurança
// -------------------------------------------------------------
const formatarMoeda = (valor) => {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  }).format(valor || 0);
};

const formatarNumero = (valor, decimais = 2) => {
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: decimais,
    maximumFractionDigits: decimais
  }).format(valor || 0);
};

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizarConfig(raw) {
  const base = JSON.parse(JSON.stringify(CONFIG_PADRAO));
  if (!raw || typeof raw !== 'object') return base;

  const modo = ['percentual', 'valor_total', 'valor_unidade'].includes(raw.modoTaxaFixa)
    ? raw.modoTaxaFixa
    : 'percentual';

  const unidades = Array.isArray(raw.unidades) && raw.unidades.length >= 2
    ? raw.unidades.map((u, idx) => {
        const tipo = String(u.tipo || 'Residencial');
        return {
          id: u.id || (idx + 1),
          nome: String(u.nome || `Apartamento ${String(idx + 1).padStart(2, '0')}`).trim(),
          local: String(u.local || 'Geral').trim(),
          tipo: tipo,
          descricao: String(u.descricao || '').trim(),
          peso: Math.max(0.1, parseFloat(u.peso) || 1.0),
          badgeClass: tipo === 'Comercial' ? 'badge-comercial' : 'badge-residencial'
        };
      })
    : base.unidades;

  return {
    modoTaxaFixa: modo,
    taxaComumPercent: Math.max(0, Math.min(50, parseInt(raw.taxaComumPercent, 10) || 0)),
    taxaFixaValor: Math.max(0, parseFloat(raw.taxaFixaValor) || 0),
    unidades: unidades
  };
}

// -------------------------------------------------------------
// Armazenamento Local (localStorage)
// -------------------------------------------------------------
function carregarConfiguracaoLocal() {
  try {
    const salvo = localStorage.getItem(STORAGE_KEYS.CONFIG);
    if (salvo) {
      return normalizarConfig(JSON.parse(salvo));
    }
  } catch (e) {
    console.warn('Erro ao ler configuração local:', e);
  }
  return normalizarConfig(CONFIG_PADRAO);
}

function salvarConfiguracaoLocal(novaConfig) {
  configAtual = normalizarConfig(novaConfig);
  try {
    localStorage.setItem(STORAGE_KEYS.CONFIG, JSON.stringify(configAtual));
  } catch (e) {
    console.error('Erro ao salvar configuração local:', e);
  }
}

function carregarHistoricoLocal() {
  try {
    const salvo = localStorage.getItem(STORAGE_KEYS.HISTORICO);
    if (salvo) {
      const parsed = JSON.parse(salvo);
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch (e) {
    console.warn('Erro ao ler histórico local:', e);
  }
  return [];
}

function salvarHistoricoLocal(lista) {
  historicoMensal = Array.isArray(lista) ? lista : [];
  try {
    localStorage.setItem(STORAGE_KEYS.HISTORICO, JSON.stringify(historicoMensal));
  } catch (e) {
    console.error('Erro ao salvar histórico local:', e);
  }
}

function carregarApiUrlLocal() {
  try {
    const url = localStorage.getItem(STORAGE_KEYS.API_URL);
    return (url || DEFAULT_SCRIPT_URL || '').trim();
  } catch (e) {
    return DEFAULT_SCRIPT_URL || '';
  }
}

function salvarApiUrlLocal(url) {
  apiUrlAtual = (url || '').trim();
  try {
    if (apiUrlAtual) {
      localStorage.setItem(STORAGE_KEYS.API_URL, apiUrlAtual);
    } else {
      localStorage.removeItem(STORAGE_KEYS.API_URL);
    }
  } catch (e) {
    console.warn('Erro ao salvar URL da planilha:', e);
  }
}

function carregarApiPinLocal() {
  try {
    return localStorage.getItem(STORAGE_KEYS.API_PIN) || '';
  } catch (e) {
    return '';
  }
}

function salvarApiPinLocal(pin) {
  apiPinAtual = pin || '';
  try {
    if (apiPinAtual) {
      localStorage.setItem(STORAGE_KEYS.API_PIN, apiPinAtual);
    } else {
      localStorage.removeItem(STORAGE_KEYS.API_PIN);
    }
  } catch (e) {
    console.warn('Erro ao salvar PIN:', e);
  }
}

// -------------------------------------------------------------
// Toast e Tooltips Flutuantes
// -------------------------------------------------------------
function mostrarToast(mensagem) {
  const toast = document.getElementById('toast-msg');
  if (!toast) return;
  toast.innerHTML = `<i class="fa-solid fa-circle-check"></i> ${escapeHtml(mensagem)}`;
  toast.classList.add('show');
  setTimeout(() => {
    toast.classList.remove('show');
  }, 3500);
}

function inicializarTooltips() {
  const tooltip = document.getElementById('floating-tooltip');
  if (!tooltip) return;

  document.addEventListener('mouseover', (e) => {
    const target = e.target.closest('[data-tooltip]');
    if (target) {
      const text = target.getAttribute('data-tooltip');
      if (text) {
        tooltip.textContent = text;
        tooltip.classList.add('visible');
        posicionarTooltip(e, tooltip);
      }
    }
  });

  document.addEventListener('mousemove', (e) => {
    if (tooltip.classList.contains('visible')) {
      posicionarTooltip(e, tooltip);
    }
  });

  document.addEventListener('mouseout', (e) => {
    const target = e.target.closest('[data-tooltip]');
    if (target) {
      tooltip.classList.remove('visible');
    }
  });
}

function posicionarTooltip(e, tooltip) {
  const padding = 12;
  let x = e.clientX + padding;
  let y = e.clientY + padding;

  if (x + tooltip.offsetWidth > window.innerWidth - 10) {
    x = e.clientX - tooltip.offsetWidth - padding;
  }
  if (y + tooltip.offsetHeight > window.innerHeight - 10) {
    y = e.clientY - tooltip.offsetHeight - padding;
  }

  tooltip.style.left = `${Math.max(10, x)}px`;
  tooltip.style.top = `${Math.max(10, y)}px`;
}

// -------------------------------------------------------------
// Regras Sanepar Curitiba e Algoritmo de Cálculo Exato
// -------------------------------------------------------------
function classificarFaixaSanepar(volumeTotal, numUnidades) {
  const n = numUnidades || 1;
  if (!volumeTotal || volumeTotal <= 0) {
    return {
      classe: 'faixa-neutra',
      texto: 'Informe os m³ para ver a faixa Sanepar'
    };
  }

  const media = volumeTotal / n;
  const mediaFmt = formatarNumero(media, 1);

  if (media <= 5) {
    return {
      classe: 'faixa-minima',
      texto: `Cota Mínima (${mediaFmt} m³/unid • até 5 m³)`
    };
  }
  if (media <= 10) {
    return {
      classe: 'faixa-economica',
      texto: `Faixa Econômica (${mediaFmt} m³/unid • R$ 3,15/m³)`
    };
  }
  if (media <= 15) {
    return {
      classe: 'faixa-alerta',
      texto: `Faixa de Alerta (${mediaFmt} m³/unid • R$ 17,56/m³)`
    };
  }
  return {
    classe: 'faixa-alta',
    texto: `Alto Consumo (${mediaFmt} m³/unid • acima de 15 m³)`
  };
}

function calcularRateio(valorTotal, volumeTotal = 0) {
  const modoTaxaFixa = configAtual.modoTaxaFixa || 'percentual';
  const taxaComumPct = (configAtual.taxaComumPercent || 0) / 100;
  const taxaFixaValor = Math.max(0, parseFloat(configAtual.taxaFixaValor) || 0);
  const numUnidades = configAtual.unidades.length || 1;

  let valorComumDesejado = 0;
  if (modoTaxaFixa === 'valor_total') {
    valorComumDesejado = Math.round(taxaFixaValor * 100) / 100;
  } else if (modoTaxaFixa === 'valor_unidade') {
    valorComumDesejado = Math.round(taxaFixaValor * numUnidades * 100) / 100;
  } else {
    valorComumDesejado = Math.round(valorTotal * taxaComumPct * 100) / 100;
  }

  const taxaLimitadaPelaFatura = valorTotal > 0 && valorComumDesejado > valorTotal;
  const valorTotalComum = Math.min(valorComumDesejado, valorTotal);
  const valorTotalConsumo = Math.max(0, Math.round((valorTotal - valorTotalComum) * 100) / 100);

  // Parcela Fixa dividida igualmente com ajuste de centavos
  const comumPorUnidadeBase = Math.floor((valorTotalComum / numUnidades) * 100) / 100;
  let centavosComumSobra = Math.round((valorTotalComum - (comumPorUnidadeBase * numUnidades)) * 100);

  const somaPesos = configAtual.unidades.reduce((acc, u) => acc + (parseFloat(u.peso) || 1), 0);
  const custoPorPonto = somaPesos > 0 ? (valorTotalConsumo / somaPesos) : 0;

  const resultados = configAtual.unidades.map((u) => {
    let parcelaComum = comumPorUnidadeBase;
    if (centavosComumSobra > 0) {
      parcelaComum += 0.01;
      centavosComumSobra--;
    }

    const p = parseFloat(u.peso) || 1;
    const consumoCalculado = p * custoPorPonto;
    const volumeEstimado = somaPesos > 0 ? ((p / somaPesos) * volumeTotal) : 0;

    return {
      ...u,
      peso: p,
      parcelaComum: Math.round(parcelaComum * 100) / 100,
      parcelaConsumoCrua: consumoCalculado,
      volumeEstimado: Math.round(volumeEstimado * 10) / 10
    };
  });

  // Ajuste fino de centavos na parcela de consumo (Largest Remainder Method)
  let somaConsumoArredondado = 0;
  resultados.forEach(item => {
    item.parcelaConsumo = Math.floor(item.parcelaConsumoCrua * 100) / 100;
    item.fracaoResidual = (item.parcelaConsumoCrua * 100) - Math.floor(item.parcelaConsumoCrua * 100);
    somaConsumoArredondado += item.parcelaConsumo;
  });

  const centavosConsumoSobra = Math.round((valorTotalConsumo - somaConsumoArredondado) * 100);
  const ordenadosPorSobra = [...resultados].sort((a, b) => b.fracaoResidual - a.fracaoResidual);
  for (let i = 0; i < centavosConsumoSobra; i++) {
    ordenadosPorSobra[i % ordenadosPorSobra.length].parcelaConsumo += 0.01;
  }

  resultados.forEach(item => {
    item.parcelaConsumo = Math.round(item.parcelaConsumo * 100) / 100;
    item.totalPagar = Math.round((item.parcelaComum + item.parcelaConsumo) * 100) / 100;
    item.percentual = valorTotal > 0 ? ((item.totalPagar / valorTotal) * 100) : (100 / numUnidades);
  });

  // Desdobramento Sanepar Curitiba (Esgoto = 85% da Água)
  const valorAgua = Math.round((valorTotal / 1.85) * 100) / 100;
  const valorEsgoto = Math.round((valorTotal - valorAgua) * 100) / 100;
  const faixaSanepar = classificarFaixaSanepar(volumeTotal, numUnidades);

  return {
    valorTotal,
    valorTotalComum,
    valorComumDesejado,
    valorTotalConsumo,
    taxaLimitadaPelaFatura,
    modoTaxaFixa,
    somaPesos,
    custoPorPonto,
    taxaComumPct,
    volumeTotal,
    valorAgua,
    valorEsgoto,
    faixaSanepar,
    resultados
  };
}

// -------------------------------------------------------------
// Sincronização com Google Sheets (Google Apps Script)
// -------------------------------------------------------------
function atualizarBadgeSincronizacao(estado, textoCustom = '') {
  const badge = document.getElementById('sync-status-badge');
  const btnSync = document.getElementById('btn-sync-now');
  const btnRecarregarHist = document.getElementById('btn-recarregar-historico');

  if (!badge) return;

  badge.classList.remove('sync-local', 'sync-loading', 'sync-ok', 'sync-error');

  const temApi = Boolean(apiUrlAtual);
  if (btnSync) btnSync.style.display = temApi ? 'inline-flex' : 'none';
  if (btnRecarregarHist) btnRecarregarHist.style.display = temApi ? 'inline-flex' : 'none';

  if (estado === 'loading') {
    badge.classList.add('sync-loading');
    badge.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> <span>${escapeHtml(textoCustom || 'Sincronizando...')}</span>`;
  } else if (estado === 'ok') {
    badge.classList.add('sync-ok');
    badge.innerHTML = `<i class="fa-solid fa-cloud-check"></i> <span>${escapeHtml(textoCustom || 'Planilha Conectada')}</span>`;
  } else if (estado === 'error') {
    badge.classList.add('sync-error');
    badge.innerHTML = `<i class="fa-solid fa-cloud-exclamation"></i> <span>${escapeHtml(textoCustom || 'Erro na Planilha')}</span>`;
  } else {
    badge.classList.add('sync-local');
    badge.innerHTML = `<i class="fa-solid fa-hard-drive"></i> <span>Modo Local</span>`;
  }
}

async function carregarDaPlanilha(silencioso = false) {
  if (!apiUrlAtual) {
    atualizarBadgeSincronizacao('local');
    return { ok: false, erro: 'URL da planilha não configurada.' };
  }

  atualizarBadgeSincronizacao('loading', 'Carregando...');
  try {
    const sep = apiUrlAtual.includes('?') ? '&' : '?';
    const resp = await fetch(`${apiUrlAtual}${sep}action=load`, {
      method: 'GET',
      redirect: 'follow'
    });
    const data = await resp.json();

    if (!data || !data.ok) {
      throw new Error((data && data.erro) || 'Resposta inválida da planilha.');
    }

    if (data.config) {
      salvarConfiguracaoLocal(data.config);
    }
    if (Array.isArray(data.historico)) {
      salvarHistoricoLocal(data.historico);
    }

    atualizarBadgeSincronizacao('ok', 'Sincronizado (Google Sheets)');
    atualizarTela();
    renderizarHistorico();

    if (!silencioso) {
      mostrarToast('Dados carregados da Planilha Google com sucesso!');
    }
    return { ok: true, data };
  } catch (err) {
    console.error('Erro ao carregar da planilha:', err);
    atualizarBadgeSincronizacao('error', 'Falha ao Sincronizar');
    if (!silencioso) {
      mostrarToast('Não foi possível conectar à Planilha Google. Verifique a URL.');
    }
    return { ok: false, erro: err.message || String(err) };
  }
}

async function enviarParaPlanilha(payload) {
  if (!apiUrlAtual) return { ok: false, localOnly: true };

  atualizarBadgeSincronizacao('loading', 'Salvando na Planilha...');
  try {
    const resp = await fetch(apiUrlAtual, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        ...payload,
        pin: apiPinAtual || ''
      })
    });
    const data = await resp.json();
    if (!data || !data.ok) {
      throw new Error((data && data.erro) || 'Erro ao gravar na planilha.');
    }

    atualizarBadgeSincronizacao('ok', 'Sincronizado (Google Sheets)');
    return { ok: true, data };
  } catch (err) {
    console.error('Erro ao enviar para planilha:', err);
    atualizarBadgeSincronizacao('error', 'Erro ao Gravar');
    return { ok: false, erro: err.message || String(err) };
  }
}

// -------------------------------------------------------------
// Renderização da Tela Principal
// -------------------------------------------------------------
function atualizarTela() {
  const inputValor = document.getElementById('input-valor');
  const inputMes = document.getElementById('input-mes');
  const inputVolume = document.getElementById('input-volume');
  const inputVencimento = document.getElementById('input-vencimento');

  const valorTotal = parseFloat(inputValor.value) || 0;
  const volumeTotal = parseFloat(inputVolume.value) || 0;
  const mesRef = inputMes.value.trim() || 'Mês Atual';
  const vencimento = inputVencimento.value;

  const dados = calcularRateio(valorTotal, volumeTotal);
  const numUnidades = configAtual.unidades.length || 1;
  const taxaValorCfg = parseFloat(configAtual.taxaFixaValor) || 0;

  // Painel Sanepar Curitiba
  document.getElementById('sanepar-valor-agua').textContent = formatarMoeda(dados.valorAgua);
  document.getElementById('sanepar-valor-esgoto').textContent = formatarMoeda(dados.valorEsgoto);
  const badgeFaixa = document.getElementById('badge-faixa-sanepar');
  if (badgeFaixa) {
    badgeFaixa.className = `badge tooltip-box ${dados.faixaSanepar.classe}`;
    badgeFaixa.textContent = dados.faixaSanepar.texto;
  }

  // Indicador de Parcela Fixa
  const lblTaxaComum = document.getElementById('lbl-taxa-comum');
  if (lblTaxaComum) {
    if (dados.modoTaxaFixa === 'valor_total') {
      lblTaxaComum.innerHTML = taxaValorCfg <= 0
        ? `<strong>R$ 0,00 (Desativada)</strong>`
        : `<strong>Fixo Total: ${formatarMoeda(dados.valorTotalComum)} (${formatarMoeda(dados.valorTotalComum / numUnidades)}/unid)</strong>`;
    } else if (dados.modoTaxaFixa === 'valor_unidade') {
      lblTaxaComum.innerHTML = taxaValorCfg <= 0
        ? `<strong>R$ 0,00/unid (Desativada)</strong>`
        : `<strong>${formatarMoeda(taxaValorCfg)}/unid (Total: ${formatarMoeda(dados.valorTotalComum)})</strong>`;
    } else {
      lblTaxaComum.innerHTML = (configAtual.taxaComumPercent || 0) === 0
        ? `<strong>0% (Desativada)</strong>`
        : `<strong>${configAtual.taxaComumPercent}% (${formatarMoeda(dados.valorTotalComum)})</strong>`;
    }
  }

  const alertaTeto = document.getElementById('alerta-taxa-teto');
  const txtAlertaTeto = document.getElementById('txt-alerta-taxa-teto');
  if (alertaTeto && txtAlertaTeto) {
    if (dados.taxaLimitadaPelaFatura) {
      txtAlertaTeto.textContent = `A taxa mínima configurada (${formatarMoeda(dados.valorComumDesejado)}) é maior que a fatura (${formatarMoeda(valorTotal)}). Todo o valor da conta foi dividido igualmente entre as ${numUnidades} unidades.`;
      alertaTeto.style.display = 'flex';
    } else {
      alertaTeto.style.display = 'none';
    }
  }

  // Cards de Resumo Superior
  document.getElementById('resumo-total').textContent = formatarMoeda(valorTotal);
  document.getElementById('resumo-pesos').textContent = `${formatarNumero(dados.somaPesos, 1)} pts`;
  document.getElementById('resumo-custo-ponto').textContent = formatarMoeda(dados.custoPorPonto);
  const comumMedia = dados.resultados.length > 0 ? (dados.valorTotalComum / dados.resultados.length) : 0;
  document.getElementById('resumo-comum-ap').textContent = formatarMoeda(comumMedia);

  // Tabela Desktop e Cards Mobile
  const tabelaCorpo = document.getElementById('tabela-corpo');
  const mobileContainer = document.getElementById('mobile-cards');
  tabelaCorpo.innerHTML = '';
  mobileContainer.innerHTML = '';

  let totalComumVerif = 0;
  let totalConsumoVerif = 0;
  let totalGeralVerif = 0;

  dados.resultados.forEach(item => {
    totalComumVerif += item.parcelaComum;
    totalConsumoVerif += item.parcelaConsumo;
    totalGeralVerif += item.totalPagar;

    const volumeTxt = volumeTotal > 0 ? `${formatarNumero(item.volumeEstimado, 1)} m³` : '-';

    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${escapeHtml(item.nome)}</strong></td>
      <td><span class="badge badge-andar">${escapeHtml(item.local || 'Geral')}</span></td>
      <td><span class="badge ${item.badgeClass}">${escapeHtml(item.tipo)}: ${escapeHtml(item.descricao)}</span></td>
      <td class="text-center"><strong>${formatarNumero(item.peso, 1)}</strong></td>
      <td class="text-right text-muted">${formatarMoeda(item.parcelaComum)}</td>
      <td class="text-right">${formatarMoeda(item.parcelaConsumo)}</td>
      <td class="text-right ap-total-destaque">${formatarMoeda(item.totalPagar)}</td>
      <td class="text-center"><strong>${formatarNumero(item.percentual, 1)}%</strong></td>
      <td class="text-center text-muted">${volumeTxt}</td>
    `;
    tabelaCorpo.appendChild(tr);

    const cardMob = document.createElement('div');
    cardMob.className = 'mobile-card-ap';
    cardMob.innerHTML = `
      <div class="mobile-card-top">
        <strong>${escapeHtml(item.nome)} (${escapeHtml(item.local || 'Geral')})</strong>
        <span class="badge ${item.badgeClass}">${escapeHtml(item.tipo)}</span>
      </div>
      <div class="mobile-card-desc">
        <i class="fa-solid fa-tag"></i> ${escapeHtml(item.descricao)} &bull; <strong>Peso: ${formatarNumero(item.peso, 1)} pts</strong>
      </div>
      <div class="mobile-card-line">
        <span class="text-muted">Parcela Fixa:</span>
        <span>${formatarMoeda(item.parcelaComum)}</span>
      </div>
      <div class="mobile-card-line">
        <span class="text-muted">Consumo Individual:</span>
        <span>${formatarMoeda(item.parcelaConsumo)}</span>
      </div>
      ${volumeTotal > 0 ? `
      <div class="mobile-card-line">
        <span class="text-muted">Consumo Estimado:</span>
        <span>${volumeTxt}</span>
      </div>` : ''}
      <div class="mobile-card-total">
        <span><strong>Total a Pagar:</strong></span>
        <span class="ap-total-destaque">${formatarMoeda(item.totalPagar)}</span>
      </div>
    `;
    mobileContainer.appendChild(cardMob);
  });

  document.getElementById('tfoot-peso-total').innerHTML = `<strong>${formatarNumero(dados.somaPesos, 1)} pts</strong>`;
  document.getElementById('tfoot-comum-total').innerHTML = `<strong>${formatarMoeda(totalComumVerif)}</strong>`;
  document.getElementById('tfoot-consumo-total').innerHTML = `<strong>${formatarMoeda(totalConsumoVerif)}</strong>`;
  document.getElementById('tfoot-geral-total').innerHTML = `<strong>${formatarMoeda(totalGeralVerif)}</strong>`;
  document.getElementById('tfoot-volume-total').innerHTML = volumeTotal > 0
    ? `<strong>${formatarNumero(volumeTotal, 1)} m³</strong>`
    : '<strong>-</strong>';

  // Cabeçalho de Impressão
  const printMeta = document.getElementById('print-meta-info');
  if (printMeta) {
    let vencTxt = '';
    if (vencimento) {
      const d = vencimento.split('-');
      if (d.length === 3) vencTxt = ` | Vencimento: ${d[2]}/${d[1]}/${d[0]}`;
    }
    const volStr = volumeTotal > 0 ? ` (${formatarNumero(volumeTotal, 1)} m³)` : '';
    printMeta.innerHTML = `
      <strong>Referência:</strong> ${escapeHtml(mesRef)}${vencTxt}<br>
      <strong>Valor Fatura:</strong> ${formatarMoeda(valorTotal)}${volStr}<br>
      <small>Água: ${formatarMoeda(dados.valorAgua)} | Esgoto (85%): ${formatarMoeda(dados.valorEsgoto)}</small>
    `;
  }

  atualizarGraficos(dados);
}

// -------------------------------------------------------------
// Gráficos Chart.js
// -------------------------------------------------------------
function atualizarGraficos(dados) {
  const nomes = dados.resultados.map(r => r.nome);
  const valores = dados.resultados.map(r => r.totalPagar);
  const percentuais = dados.resultados.map(r => r.percentual.toFixed(1));

  const paleta = ['#38bdf8', '#f97316', '#60a5fa', '#a855f7', '#3b82f6', '#0284c7', '#10b981', '#f59e0b'];
  const cores = dados.resultados.map((_, i) => paleta[i % paleta.length]);

  const ctxPizza = document.getElementById('chart-pizza')?.getContext('2d');
  if (ctxPizza) {
    if (chartPizza) chartPizza.destroy();
    chartPizza = new Chart(ctxPizza, {
      type: 'doughnut',
      data: {
        labels: nomes,
        datasets: [{
          data: valores,
          backgroundColor: cores,
          borderWidth: 2,
          borderColor: '#ffffff'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'bottom',
            labels: { boxWidth: 12, font: { family: 'Plus Jakarta Sans', size: 11 } }
          },
          tooltip: {
            callbacks: {
              label: (ctx) => ` ${ctx.label}: ${formatarMoeda(ctx.raw)} (${percentuais[ctx.dataIndex]}%)`
            }
          }
        }
      }
    });
  }

  const ctxBarras = document.getElementById('chart-barras')?.getContext('2d');
  if (ctxBarras) {
    if (chartBarras) chartBarras.destroy();
    chartBarras = new Chart(ctxBarras, {
      type: 'bar',
      data: {
        labels: nomes,
        datasets: [{
          label: 'Valor a Pagar (R$)',
          data: valores,
          backgroundColor: cores,
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => ` Total: ${formatarMoeda(ctx.raw)}`
            }
          }
        },
        scales: {
          y: {
            beginAtZero: true,
            ticks: { callback: (val) => `R$ ${val}` }
          }
        }
      }
    });
  }
}

// -------------------------------------------------------------
// Histórico de Contas Salvas
// -------------------------------------------------------------
function renderizarHistorico() {
  const vazioEl = document.getElementById('historico-vazio');
  const wrapEl = document.getElementById('historico-tabela-wrap');
  const corpoEl = document.getElementById('historico-corpo');
  const subtituloEl = document.getElementById('historico-subtitulo');

  if (!corpoEl) return;

  if (subtituloEl) {
    subtituloEl.textContent = apiUrlAtual
      ? 'Sincronizado com a aba Historico da sua Planilha Google'
      : 'Salvo localmente neste navegador (conecte a Planilha Google para salvar na nuvem)';
  }

  if (!historicoMensal || historicoMensal.length === 0) {
    vazioEl.style.display = 'block';
    wrapEl.style.display = 'none';
    corpoEl.innerHTML = '';
    return;
  }

  vazioEl.style.display = 'none';
  wrapEl.style.display = 'block';
  corpoEl.innerHTML = '';

  historicoMensal.forEach(reg => {
    let vencFmt = '-';
    if (reg.vencimento) {
      const p = String(reg.vencimento).split('-');
      vencFmt = p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : reg.vencimento;
    }

    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${escapeHtml(reg.mesRef || 'Sem ref.')}</strong></td>
      <td>${escapeHtml(vencFmt)}</td>
      <td class="text-right"><strong>${formatarMoeda(reg.valorTotal)}</strong></td>
      <td class="text-center">${reg.consumoM3 > 0 ? `${formatarNumero(reg.consumoM3, 0)} m³` : '-'}</td>
      <td class="text-right text-muted">${formatarMoeda(reg.valorFixoTotal)}</td>
      <td class="text-center">
        <div class="historico-acoes">
          <button type="button" class="btn-outline btn-action btn-carregar-hist tooltip-btn" data-id="${escapeHtml(reg.id)}" data-tooltip="Carregar os valores desta fatura na calculadora">
            <i class="fa-solid fa-upload"></i> Carregar
          </button>
          <button type="button" class="btn-danger-outline btn-excluir-hist tooltip-btn" data-id="${escapeHtml(reg.id)}" data-tooltip="Excluir este registro do histórico">
            <i class="fa-solid fa-trash-can"></i>
          </button>
        </div>
      </td>
    `;
    corpoEl.appendChild(tr);
  });

  corpoEl.querySelectorAll('.btn-carregar-hist').forEach(btn => {
    btn.onclick = () => {
      const id = btn.getAttribute('data-id');
      const reg = historicoMensal.find(item => String(item.id) === String(id));
      if (!reg) return;

      document.getElementById('input-mes').value = reg.mesRef || '';
      document.getElementById('input-valor').value = reg.valorTotal || '';
      document.getElementById('input-volume').value = reg.consumoM3 || '';
      document.getElementById('input-vencimento').value = reg.vencimento || '';
      atualizarTela();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      mostrarToast(`Fatura ${reg.mesRef} carregada na tela!`);
    };
  });

  corpoEl.querySelectorAll('.btn-excluir-hist').forEach(btn => {
    btn.onclick = () => {
      const id = btn.getAttribute('data-id');
      excluirRegistroHistorico(id);
    };
  });
}

async function salvarRegistroHistorico() {
  const inputValor = document.getElementById('input-valor');
  const inputMes = document.getElementById('input-mes');
  const inputVolume = document.getElementById('input-volume');
  const inputVencimento = document.getElementById('input-vencimento');

  const valorTotal = parseFloat(inputValor.value) || 0;
  if (valorTotal <= 0) {
    mostrarToast('Informe o valor total da conta antes de salvar no histórico.');
    inputValor.focus();
    return;
  }

  const volumeTotal = parseFloat(inputVolume.value) || 0;
  const mesRef = inputMes.value.trim() || 'Sem Referência';
  const vencimento = inputVencimento.value || '';
  const dados = calcularRateio(valorTotal, volumeTotal);

  const registro = {
    id: String(Date.now()),
    dataRegistro: new Date().toISOString(),
    mesRef,
    vencimento,
    valorTotal,
    consumoM3: volumeTotal,
    modoTaxa: dados.modoTaxaFixa,
    valorFixoTotal: dados.valorTotalComum,
    resultados: dados.resultados.map(r => ({
      id: r.id,
      nome: r.nome,
      peso: r.peso,
      totalPagar: r.totalPagar
    }))
  };

  const novaLista = [registro, ...historicoMensal];
  salvarHistoricoLocal(novaLista);
  renderizarHistorico();

  if (apiUrlAtual) {
    const res = await enviarParaPlanilha({ action: 'saveHistorico', registro });
    if (res.ok && res.data && Array.isArray(res.data.historico)) {
      salvarHistoricoLocal(res.data.historico);
      renderizarHistorico();
      mostrarToast(`Fatura "${mesRef}" salva na Planilha Google!`);
    } else {
      mostrarToast(`Salvo localmente. Erro ao enviar para planilha: ${res.erro || 'verifique a conexão'}`);
    }
  } else {
    mostrarToast(`Fatura "${mesRef}" salva no histórico local!`);
  }
}

async function excluirRegistroHistorico(id) {
  if (!confirm('Deseja excluir este registro do histórico?')) return;

  const novaLista = historicoMensal.filter(item => String(item.id) !== String(id));
  salvarHistoricoLocal(novaLista);
  renderizarHistorico();

  if (apiUrlAtual) {
    const res = await enviarParaPlanilha({ action: 'deleteHistorico', id });
    if (res.ok && res.data && Array.isArray(res.data.historico)) {
      salvarHistoricoLocal(res.data.historico);
      renderizarHistorico();
      mostrarToast('Registro removido da Planilha Google!');
    } else {
      mostrarToast(`Removido localmente. Erro na planilha: ${res.erro || 'verifique o PIN/URL'}`);
    }
  } else {
    mostrarToast('Registro removido do histórico.');
  }
}

// -------------------------------------------------------------
// WhatsApp e Compartilhamento de Link
// -------------------------------------------------------------
function copiarParaWhatsApp() {
  const inputValor = document.getElementById('input-valor');
  const inputMes = document.getElementById('input-mes');
  const inputVolume = document.getElementById('input-volume');
  const inputVencimento = document.getElementById('input-vencimento');

  const valorTotal = parseFloat(inputValor.value) || 0;
  const mesRef = inputMes.value.trim() || 'Mês Vigente';
  const volumeTotal = parseFloat(inputVolume.value) || 0;
  const vencimento = inputVencimento.value;

  if (valorTotal <= 0) {
    mostrarToast('Por favor, informe o valor da conta primeiro.');
    inputValor.focus();
    return;
  }

  const dados = calcularRateio(valorTotal, volumeTotal);

  let dataVencFormatada = '';
  if (vencimento) {
    const parts = vencimento.split('-');
    if (parts.length === 3) {
      dataVencFormatada = `📅 *Vencimento:* ${parts[2]}/${parts[1]}/${parts[0]}\n`;
    }
  }

  const volTxt = volumeTotal > 0 ? ` (${formatarNumero(volumeTotal, 0)} m³)` : '';

  let msg = `💧 *DEMONSTRATIVO DE RATEIO DA CONTA DE ÁGUA (SANEPAR)*\n`;
  msg += `🏢 *Prédio (6 Unidades) — Ref.:* ${mesRef}\n`;
  msg += `💰 *Valor Total:* ${formatarMoeda(valorTotal)}${volTxt}\n`;
  msg += `🚰 *Composição:* Água ${formatarMoeda(dados.valorAgua)} + Esgoto 85% ${formatarMoeda(dados.valorEsgoto)}\n`;
  if (dataVencFormatada) msg += dataVencFormatada;

  if (dados.valorTotalComum > 0) {
    if (dados.modoTaxaFixa === 'valor_total') {
      msg += `⚖️ *Critério:* Taxa Fixa de ${formatarMoeda(dados.valorTotalComum)} (dividida igual) + Consumo Ponderado\n`;
    } else if (dados.modoTaxaFixa === 'valor_unidade') {
      msg += `⚖️ *Critério:* Cota Mínima de ${formatarMoeda(parseFloat(configAtual.taxaFixaValor) || 0)}/unidade + Consumo Ponderado\n`;
    } else {
      msg += `⚖️ *Critério:* ${configAtual.taxaComumPercent}% Parcela Fixa + Consumo Ponderado\n`;
    }
  } else {
    msg += `⚖️ *Critério:* Rateio Ponderado por Ocupantes / Atividade Comercial\n`;
  }

  msg += `----------------------------------------\n`;
  msg += `*VALORES POR APARTAMENTO:*\n\n`;

  dados.resultados.forEach(item => {
    msg += `🔹 *${item.nome}* (${item.tipo} - ${item.descricao})\n`;
    msg += `   └ *Valor a pagar: ${formatarMoeda(item.totalPagar)}* (${formatarNumero(item.percentual, 1)}%)\n\n`;
  });

  msg += `----------------------------------------\n`;
  msg += `✅ *Total Conferido:* ${formatarMoeda(valorTotal)}\n`;
  msg += `🔗 *Conferir online:* ${window.location.href}\n`;
  msg += `_Favor realizar o pagamento até a data do vencimento._`;

  navigator.clipboard.writeText(msg).then(() => {
    mostrarToast('Demonstrativo copiado! Basta colar no WhatsApp.');
  }).catch(() => {
    const textarea = document.createElement('textarea');
    textarea.value = msg;
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
    mostrarToast('Demonstrativo copiado!');
  });
}

function compartilharLink() {
  const inputValor = document.getElementById('input-valor');
  const inputMes = document.getElementById('input-mes');
  const inputVolume = document.getElementById('input-volume');
  const inputVencimento = document.getElementById('input-vencimento');

  const params = new URLSearchParams();
  if (apiUrlAtual) params.set('api', apiUrlAtual);
  params.set('modoTaxa', configAtual.modoTaxaFixa || 'percentual');
  if ((configAtual.modoTaxaFixa || 'percentual') === 'percentual') {
    params.set('taxaPct', configAtual.taxaComumPercent || 0);
  } else {
    params.set('taxaVal', configAtual.taxaFixaValor || 0);
  }
  if (inputValor.value) params.set('valor', inputValor.value);
  if (inputMes.value) params.set('mes', inputMes.value);
  if (inputVolume.value) params.set('vol', inputVolume.value);
  if (inputVencimento.value) params.set('venc', inputVencimento.value);

  const urlFinal = `${window.location.origin}${window.location.pathname}?${params.toString()}`;

  navigator.clipboard.writeText(urlFinal).then(() => {
    mostrarToast('Link copiado! Ao abrir, ele já carrega estes valores e a planilha.');
  });
}

function carregarValoresDaUrl() {
  const params = new URLSearchParams(window.location.search);
  const apiParam = params.get('api');
  const modoTaxa = params.get('modoTaxa');
  const taxaPct = params.get('taxaPct');
  const taxaVal = params.get('taxaVal');
  const valor = params.get('valor');
  const mes = params.get('mes');
  const vol = params.get('vol');
  const venc = params.get('venc');

  if (apiParam && apiParam.startsWith('http')) {
    salvarApiUrlLocal(apiParam);
  }
  if (modoTaxa && ['percentual', 'valor_total', 'valor_unidade'].includes(modoTaxa)) {
    configAtual.modoTaxaFixa = modoTaxa;
  }
  if (taxaPct !== null && !isNaN(parseInt(taxaPct, 10))) {
    configAtual.taxaComumPercent = Math.max(0, Math.min(50, parseInt(taxaPct, 10)));
  }
  if (taxaVal !== null && !isNaN(parseFloat(taxaVal))) {
    configAtual.taxaFixaValor = Math.max(0, parseFloat(taxaVal));
  }

  if (valor) document.getElementById('input-valor').value = valor;
  if (mes) document.getElementById('input-mes').value = mes;
  if (vol) document.getElementById('input-volume').value = vol;
  if (venc) document.getElementById('input-vencimento').value = venc;

  // Padrão inicial baseado na conta real do prédio (661,82 / 46 m³)
  if (!valor && !document.getElementById('input-valor').value) {
    document.getElementById('input-valor').value = '661.82';
    document.getElementById('input-mes').value = '10/2026';
    document.getElementById('input-volume').value = '46';
    document.getElementById('input-vencimento').value = '2026-11-05';
  }
}

// -------------------------------------------------------------
// Modal de Configurações (com Clone Seguro das Unidades)
// -------------------------------------------------------------
function atualizarInterfaceModoTaxaModal() {
  const btnsModo = document.querySelectorAll('#taxa-modo-selector .taxa-modo-btn');
  const boxPercentual = document.getElementById('box-cfg-percentual');
  const boxValor = document.getElementById('box-cfg-valor');
  const lblValorTitulo = document.getElementById('lbl-cfg-valor-titulo');
  const inputTaxaValor = document.getElementById('cfg-taxa-valor');
  const preview = document.getElementById('cfg-taxa-valor-preview');

  btnsModo.forEach(btn => {
    if (btn.getAttribute('data-modo') === modoTaxaModalTemp) {
      btn.classList.add('active');
    } else {
      btn.classList.remove('active');
    }
  });

  if (modoTaxaModalTemp === 'percentual') {
    boxPercentual.style.display = 'block';
    boxValor.style.display = 'none';
  } else {
    boxPercentual.style.display = 'none';
    boxValor.style.display = 'block';

    const numUnidades = unidadesModalTemp.length || 1;
    const valDigitado = Math.max(0, parseFloat(inputTaxaValor.value) || 0);

    if (modoTaxaModalTemp === 'valor_total') {
      lblValorTitulo.textContent = 'Valor Total da Parcela Fixa na Fatura (R$)';
      preview.textContent = `Equivale a ${formatarMoeda(valDigitado / numUnidades)} por unidade (${numUnidades} unidades).`;
    } else {
      lblValorTitulo.textContent = 'Valor Fixo por Unidade (R$)';
      preview.textContent = `Total fixo somado na fatura: ${formatarMoeda(valDigitado * numUnidades)} (${numUnidades} unidades × ${formatarMoeda(valDigitado)}).`;
    }
  }
}

function abrirModalConfig() {
  const modal = document.getElementById('modal-config');
  const inputApiUrl = document.getElementById('cfg-api-url');
  const inputApiPin = document.getElementById('cfg-api-pin');
  const feedbackEl = document.getElementById('cfg-sync-feedback');
  const rangeTaxa = document.getElementById('cfg-taxa-comum');
  const lblTaxa = document.getElementById('cfg-taxa-comum-val');
  const inputTaxaValor = document.getElementById('cfg-taxa-valor');
  const btnsModo = document.querySelectorAll('#taxa-modo-selector .taxa-modo-btn');

  // Clona unidades para que fechar sem salvar não altere configAtual
  unidadesModalTemp = JSON.parse(JSON.stringify(configAtual.unidades));
  modoTaxaModalTemp = configAtual.modoTaxaFixa || 'percentual';

  inputApiUrl.value = apiUrlAtual || '';
  inputApiPin.value = apiPinAtual || '';
  if (feedbackEl) {
    feedbackEl.className = 'sync-feedback';
    feedbackEl.textContent = apiUrlAtual ? 'URL configurada.' : 'Nenhuma planilha conectada (salvando apenas neste navegador).';
  }

  rangeTaxa.value = configAtual.taxaComumPercent || 0;
  lblTaxa.textContent = rangeTaxa.value;
  inputTaxaValor.value = configAtual.taxaFixaValor || 0;

  rangeTaxa.oninput = () => {
    lblTaxa.textContent = rangeTaxa.value;
  };

  inputTaxaValor.oninput = () => {
    atualizarInterfaceModoTaxaModal();
  };

  btnsModo.forEach(btn => {
    btn.onclick = () => {
      modoTaxaModalTemp = btn.getAttribute('data-modo');
      atualizarInterfaceModoTaxaModal();
    };
  });

  renderizarTabelaConfig();
  atualizarInterfaceModoTaxaModal();
  modal.classList.add('open');
}

function renderizarTabelaConfig() {
  const corpoTabela = document.getElementById('config-tabela-corpo');
  corpoTabela.innerHTML = '';

  unidadesModalTemp.forEach((u, index) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>
        <input type="text" class="cfg-nome" data-index="${index}" value="${escapeHtml(u.nome)}" placeholder="Ex: Apartamento 01" />
      </td>
      <td>
        <input type="text" class="cfg-local" data-index="${index}" value="${escapeHtml(u.local || '')}" placeholder="Ex: 1º Andar" />
      </td>
      <td>
        <select class="cfg-tipo" data-index="${index}">
          <option value="Residencial" ${u.tipo === 'Residencial' ? 'selected' : ''}>Residencial</option>
          <option value="Comercial" ${u.tipo === 'Comercial' ? 'selected' : ''}>Comercial</option>
        </select>
      </td>
      <td>
        <input type="text" class="cfg-desc" data-index="${index}" value="${escapeHtml(u.descricao)}" placeholder="Ex: 3 adultos, Salão..." />
      </td>
      <td>
        <input type="number" step="0.5" min="0.5" class="cfg-peso" data-index="${index}" value="${u.peso}" />
      </td>
      <td class="text-center">
        <button type="button" class="btn-danger-outline btn-del-unidade tooltip-btn" data-index="${index}" data-tooltip="Remover esta unidade">
          <i class="fa-solid fa-trash-can"></i>
        </button>
      </td>
    `;
    corpoTabela.appendChild(tr);
  });

  corpoTabela.querySelectorAll('.btn-del-unidade').forEach(btn => {
    btn.onclick = (e) => {
      const idx = parseInt(e.currentTarget.getAttribute('data-index'), 10);
      if (unidadesModalTemp.length <= 2) {
        alert('O rateio precisa ter no mínimo 2 unidades.');
        return;
      }
      lerInputsModalTemp();
      unidadesModalTemp.splice(idx, 1);
      renderizarTabelaConfig();
      atualizarInterfaceModoTaxaModal();
    };
  });
}

function lerInputsModalTemp() {
  const inputsNome = document.querySelectorAll('.cfg-nome');
  const inputsLocal = document.querySelectorAll('.cfg-local');
  const inputsTipo = document.querySelectorAll('.cfg-tipo');
  const inputsDesc = document.querySelectorAll('.cfg-desc');
  const inputsPeso = document.querySelectorAll('.cfg-peso');

  inputsNome.forEach((inp, index) => {
    if (unidadesModalTemp[index]) {
      const tipo = inputsTipo[index].value;
      unidadesModalTemp[index].nome = inp.value.trim() || `Apartamento ${String(index + 1).padStart(2, '0')}`;
      unidadesModalTemp[index].local = inputsLocal[index].value.trim() || 'Geral';
      unidadesModalTemp[index].tipo = tipo;
      unidadesModalTemp[index].descricao = inputsDesc[index].value.trim() || 'Residencial';
      unidadesModalTemp[index].peso = Math.max(0.1, parseFloat(inputsPeso[index].value) || 1.0);
      unidadesModalTemp[index].badgeClass = tipo === 'Comercial' ? 'badge-comercial' : 'badge-residencial';
    }
  });
}

function adicionarNovaUnidade() {
  lerInputsModalTemp();
  const proximoNumero = unidadesModalTemp.length + 1;
  unidadesModalTemp.push({
    id: Date.now(),
    nome: `Apartamento ${String(proximoNumero).padStart(2, '0')}`,
    local: 'Geral',
    tipo: 'Residencial',
    descricao: '1 adulto',
    peso: 1.0,
    badgeClass: 'badge-residencial'
  });
  renderizarTabelaConfig();
  atualizarInterfaceModoTaxaModal();
}

function fecharModalConfig() {
  document.getElementById('modal-config').classList.remove('open');
}

async function testarECarregarPlanilha() {
  const url = document.getElementById('cfg-api-url').value.trim();
  const pin = document.getElementById('cfg-api-pin').value;
  const feedbackEl = document.getElementById('cfg-sync-feedback');

  if (!url) {
    feedbackEl.className = 'sync-feedback erro';
    feedbackEl.textContent = 'Cole a URL /exec do Apps Script antes de testar.';
    return;
  }

  salvarApiUrlLocal(url);
  salvarApiPinLocal(pin);
  feedbackEl.className = 'sync-feedback';
  feedbackEl.textContent = 'Conectando à planilha...';

  const res = await carregarDaPlanilha(true);
  if (res.ok) {
    unidadesModalTemp = JSON.parse(JSON.stringify(configAtual.unidades));
    modoTaxaModalTemp = configAtual.modoTaxaFixa || 'percentual';
    document.getElementById('cfg-taxa-comum').value = configAtual.taxaComumPercent || 0;
    document.getElementById('cfg-taxa-comum-val').textContent = configAtual.taxaComumPercent || 0;
    document.getElementById('cfg-taxa-valor').value = configAtual.taxaFixaValor || 0;
    renderizarTabelaConfig();
    atualizarInterfaceModoTaxaModal();

    feedbackEl.className = 'sync-feedback ok';
    feedbackEl.textContent = `Conectado! ${configAtual.unidades.length} unidades carregadas da planilha.`;
  } else {
    feedbackEl.className = 'sync-feedback erro';
    feedbackEl.textContent = `Falha na conexão: ${res.erro}`;
  }
}

async function salvarAlteracoesConfig() {
  lerInputsModalTemp();

  const url = document.getElementById('cfg-api-url').value.trim();
  const pin = document.getElementById('cfg-api-pin').value;
  const rangeTaxa = document.getElementById('cfg-taxa-comum');
  const inputTaxaValor = document.getElementById('cfg-taxa-valor');

  salvarApiUrlLocal(url);
  salvarApiPinLocal(pin);

  const novaConfig = {
    modoTaxaFixa: modoTaxaModalTemp || 'percentual',
    taxaComumPercent: parseInt(rangeTaxa.value, 10) || 0,
    taxaFixaValor: Math.max(0, parseFloat(inputTaxaValor.value) || 0),
    unidades: unidadesModalTemp
  };

  salvarConfiguracaoLocal(novaConfig);
  fecharModalConfig();
  atualizarTela();

  if (apiUrlAtual) {
    const res = await enviarParaPlanilha({ action: 'saveConfig', config: configAtual });
    if (res.ok) {
      mostrarToast('Configurações salvas localmente e na Planilha Google!');
    } else {
      mostrarToast(`Salvo localmente. Erro ao gravar na planilha: ${res.erro}`);
    }
  } else {
    atualizarBadgeSincronizacao('local');
    mostrarToast('Configurações salvas neste navegador!');
  }
}

// -------------------------------------------------------------
// Inicialização
// -------------------------------------------------------------
document.addEventListener('DOMContentLoaded', () => {
  inicializarTooltips();
  carregarValoresDaUrl();

  ['input-valor', 'input-mes', 'input-volume', 'input-vencimento'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', atualizarTela);
  });

  document.getElementById('btn-calcular')?.addEventListener('click', () => {
    atualizarTela();
    mostrarToast('Cálculo atualizado!');
  });

  document.getElementById('btn-salvar-historico')?.addEventListener('click', salvarRegistroHistorico);
  document.getElementById('btn-sync-now')?.addEventListener('click', () => carregarDaPlanilha(false));
  document.getElementById('btn-recarregar-historico')?.addEventListener('click', () => carregarDaPlanilha(false));

  document.getElementById('btn-copiar-whatsapp')?.addEventListener('click', copiarParaWhatsApp);
  document.getElementById('btn-compartilhar-link')?.addEventListener('click', compartilharLink);
  document.getElementById('btn-imprimir')?.addEventListener('click', () => window.print());

  document.getElementById('btn-config')?.addEventListener('click', abrirModalConfig);
  document.getElementById('btn-alterar-taxa')?.addEventListener('click', abrirModalConfig);
  document.getElementById('btn-close-config')?.addEventListener('click', fecharModalConfig);
  document.getElementById('btn-add-unidade')?.addEventListener('click', adicionarNovaUnidade);
  document.getElementById('btn-testar-planilha')?.addEventListener('click', testarECarregarPlanilha);
  document.getElementById('btn-salvar-config')?.addEventListener('click', salvarAlteracoesConfig);

  document.getElementById('btn-atalho-sanepar')?.addEventListener('click', () => {
    modoTaxaModalTemp = 'valor_unidade';
    document.getElementById('cfg-taxa-valor').value = '101.91';
    atualizarInterfaceModoTaxaModal();
  });

  document.getElementById('btn-reset-config')?.addEventListener('click', () => {
    if (confirm('Deseja restaurar os 6 apartamentos originais do prédio e zerar a taxa fixa?')) {
      const padrao = normalizarConfig(CONFIG_PADRAO);
      unidadesModalTemp = JSON.parse(JSON.stringify(padrao.unidades));
      modoTaxaModalTemp = padrao.modoTaxaFixa;
      document.getElementById('cfg-taxa-comum').value = 0;
      document.getElementById('cfg-taxa-comum-val').textContent = 0;
      document.getElementById('cfg-taxa-valor').value = 0;
      renderizarTabelaConfig();
      atualizarInterfaceModoTaxaModal();
      mostrarToast('Padrão do prédio restaurado no formulário. Clique em "Salvar e Aplicar" para confirmar.');
    }
  });

  const modalExplica = document.getElementById('modal-explica');
  document.getElementById('btn-explica')?.addEventListener('click', () => modalExplica.classList.add('open'));
  document.getElementById('btn-close-explica')?.addEventListener('click', () => modalExplica.classList.remove('open'));
  document.getElementById('btn-ok-explica')?.addEventListener('click', () => modalExplica.classList.remove('open'));

  window.addEventListener('click', (e) => {
    if (e.target.classList.contains('modal-backdrop')) {
      e.target.classList.remove('open');
    }
  });

  atualizarTela();
  renderizarHistorico();

  if (apiUrlAtual) {
    carregarDaPlanilha(true);
  } else {
    atualizarBadgeSincronizacao('local');
  }
});

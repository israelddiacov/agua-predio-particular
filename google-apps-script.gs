/**
 * Google Apps Script - Persistência da Calculadora de Água do Prédio (6 Unidades)
 * Cole este código em: Planilha Google -> Extensões -> Apps Script
 * Depois clique em: Implantar -> Nova implantação -> App da Web
 *   - Executar como: Eu
 *   - Quem pode acessar: Qualquer pessoa
 */

// Opcional: defina um PIN numérico/texto (ex: '1234') para exigir senha ao salvar/excluir.
// Deixe vazio ('') para permitir salvar sem senha.
const ADMIN_PIN = '';

const ABA_CONFIG = 'Configuracoes';
const ABA_HISTORICO = 'Historico';

const UNIDADES_PADRAO = [
  [1, 'Apartamento 01', '1º Andar', 'Residencial', '1 adulto', 1],
  [2, 'Apartamento 02', '1º Andar', 'Comercial', 'Salão de Cabeleireiro', 4],
  [3, 'Apartamento 03', '2º Andar', 'Residencial', '3 adultos', 3],
  [4, 'Apartamento 04', '2º Andar', 'Comercial', 'Dentista Protético', 2.5],
  [5, 'Apartamento 05', '3º Andar', 'Residencial', '4 adultos', 4],
  [6, 'Apartamento 06', '3º Andar', 'Residencial', '3 adultos', 3]
];

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function garantirEstrutura(ss) {
  let sheetConfig = ss.getSheetByName(ABA_CONFIG);
  if (!sheetConfig) {
    sheetConfig = ss.insertSheet(ABA_CONFIG);
  }

  if (sheetConfig.getLastRow() < 7) {
    sheetConfig.clear();
    sheetConfig.getRange(1, 1, 5, 2).setValues([
      ['Parametro', 'Valor'],
      ['modoTaxaFixa', 'percentual'],
      ['taxaComumPercent', 0],
      ['taxaFixaValor', 0],
      ['atualizadoEm', new Date().toISOString()]
    ]);
    sheetConfig.getRange(1, 1, 1, 2).setFontWeight('bold').setBackground('#e0f2fe');

    sheetConfig.getRange(7, 1, 1, 6).setValues([
      ['ID', 'Nome', 'Andar', 'Tipo', 'Descricao', 'Peso']
    ]);
    sheetConfig.getRange(7, 1, 1, 6).setFontWeight('bold').setBackground('#e0f2fe');

    sheetConfig.getRange(8, 1, UNIDADES_PADRAO.length, 6).setValues(UNIDADES_PADRAO);
    sheetConfig.autoResizeColumns(1, 6);
  }

  let sheetHist = ss.getSheetByName(ABA_HISTORICO);
  if (!sheetHist) {
    sheetHist = ss.insertSheet(ABA_HISTORICO);
  }

  if (sheetHist.getLastRow() < 1) {
    sheetHist.getRange(1, 1, 1, 15).setValues([[
      'ID', 'DataRegistro', 'MesRef', 'Vencimento', 'ValorTotal',
      'ConsumoM3', 'ModoTaxa', 'ValorFixoTotal',
      'Ap 01', 'Ap 02', 'Ap 03', 'Ap 04', 'Ap 05', 'Ap 06',
      'DetalhesJSON'
    ]]);
    sheetHist.getRange(1, 1, 1, 15).setFontWeight('bold').setBackground('#e0f2fe');
    sheetHist.autoResizeColumns(1, 14);
  }

  return { sheetConfig, sheetHist };
}

function lerConfiguracao(sheetConfig) {
  const params = sheetConfig.getRange(2, 1, 4, 2).getValues();
  const mapa = {};
  params.forEach(row => {
    mapa[String(row[0]).trim()] = row[1];
  });

  const lastRow = sheetConfig.getLastRow();
  const unidades = [];
  if (lastRow >= 8) {
    const rows = sheetConfig.getRange(8, 1, lastRow - 7, 6).getValues();
    rows.forEach((r, idx) => {
      const nome = String(r[1] || '').trim();
      if (!nome) return;
      const tipo = String(r[3] || 'Residencial').trim();
      unidades.push({
        id: Number(r[0]) || (idx + 1),
        nome: nome,
        local: String(r[2] || '').trim() || 'Geral',
        tipo: tipo,
        descricao: String(r[4] || '').trim(),
        peso: Number(r[5]) || 1,
        badgeClass: tipo === 'Comercial' ? 'badge-comercial' : 'badge-residencial'
      });
    });
  }

  return {
    modoTaxaFixa: String(mapa.modoTaxaFixa || 'percentual'),
    taxaComumPercent: Number(mapa.taxaComumPercent) || 0,
    taxaFixaValor: Number(mapa.taxaFixaValor) || 0,
    atualizadoEm: mapa.atualizadoEm ? String(mapa.atualizadoEm) : '',
    unidades: unidades
  };
}

function lerHistorico(sheetHist) {
  const lastRow = sheetHist.getLastRow();
  if (lastRow < 2) return [];

  const rows = sheetHist.getRange(2, 1, lastRow - 1, 15).getValues();
  const lista = [];

  rows.forEach(r => {
    const id = String(r[0] || '').trim();
    if (!id) return;

    let detalhes = [];
    try {
      if (r[14]) detalhes = JSON.parse(String(r[14]));
    } catch (err) {
      detalhes = [];
    }

    lista.push({
      id: id,
      dataRegistro: String(r[1] || ''),
      mesRef: String(r[2] || ''),
      vencimento: String(r[3] || ''),
      valorTotal: Number(r[4]) || 0,
      consumoM3: Number(r[5]) || 0,
      modoTaxa: String(r[6] || 'percentual'),
      valorFixoTotal: Number(r[7]) || 0,
      resultados: detalhes
    });
  });

  // Mais recentes primeiro
  return lista.reverse();
}

function doGet(e) {
  try {
    const action = (e && e.parameter && e.parameter.action) ? e.parameter.action : 'load';
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const { sheetConfig, sheetHist } = garantirEstrutura(ss);

    if (action === 'ping') {
      return jsonResponse({
        ok: true,
        mensagem: 'Conexão ativa com a Planilha Google.',
        requerPin: ADMIN_PIN !== ''
      });
    }

    const config = lerConfiguracao(sheetConfig);
    const historico = lerHistorico(sheetHist);

    return jsonResponse({
      ok: true,
      config: config,
      historico: historico,
      requerPin: ADMIN_PIN !== ''
    });
  } catch (err) {
    return jsonResponse({ ok: false, erro: String(err) });
  }
}

function doPost(e) {
  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const payload = JSON.parse(raw);

    if (ADMIN_PIN !== '' && String(payload.pin || '') !== ADMIN_PIN) {
      return jsonResponse({
        ok: false,
        erro: 'PIN de administrador inválido ou não informado.'
      });
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const { sheetConfig, sheetHist } = garantirEstrutura(ss);
    const action = payload.action;

    if (action === 'saveConfig') {
      const cfg = payload.config || {};
      const agora = new Date().toISOString();

      sheetConfig.getRange(2, 1, 4, 2).setValues([
        ['modoTaxaFixa', cfg.modoTaxaFixa || 'percentual'],
        ['taxaComumPercent', Number(cfg.taxaComumPercent) || 0],
        ['taxaFixaValor', Number(cfg.taxaFixaValor) || 0],
        ['atualizadoEm', agora]
      ]);

      const lastRow = sheetConfig.getLastRow();
      if (lastRow >= 8) {
        sheetConfig.getRange(8, 1, lastRow - 7, 6).clearContent();
      }

      const unidades = Array.isArray(cfg.unidades) ? cfg.unidades : [];
      if (unidades.length > 0) {
        const linhas = unidades.map((u, idx) => [
          u.id || (idx + 1),
          u.nome || ('Unidade ' + (idx + 1)),
          u.local || 'Geral',
          u.tipo || 'Residencial',
          u.descricao || '',
          Number(u.peso) || 1
        ]);
        sheetConfig.getRange(8, 1, linhas.length, 6).setValues(linhas);
      }

      return jsonResponse({
        ok: true,
        config: lerConfiguracao(sheetConfig)
      });
    }

    if (action === 'saveHistorico') {
      const reg = payload.registro || {};
      const id = String(reg.id || Date.now());
      const resultados = Array.isArray(reg.resultados) ? reg.resultados : [];

      const apValores = [0, 0, 0, 0, 0, 0];
      for (let i = 0; i < 6; i++) {
        if (resultados[i]) {
          apValores[i] = Number(resultados[i].totalPagar) || 0;
        }
      }

      const novaLinha = [
        id,
        reg.dataRegistro || new Date().toISOString(),
        reg.mesRef || '',
        reg.vencimento || '',
        Number(reg.valorTotal) || 0,
        Number(reg.consumoM3) || 0,
        reg.modoTaxa || 'percentual',
        Number(reg.valorFixoTotal) || 0,
        apValores[0], apValores[1], apValores[2], apValores[3], apValores[4], apValores[5],
        JSON.stringify(resultados)
      ];

      const lastRow = sheetHist.getLastRow();
      let rowIndex = -1;
      if (lastRow >= 2) {
        const ids = sheetHist.getRange(2, 1, lastRow - 1, 1).getValues();
        for (let i = 0; i < ids.length; i++) {
          if (String(ids[i][0]) === id) {
            rowIndex = i + 2;
            break;
          }
        }
      }

      if (rowIndex > 0) {
        sheetHist.getRange(rowIndex, 1, 1, 15).setValues([novaLinha]);
      } else {
        sheetHist.appendRow(novaLinha);
      }

      return jsonResponse({
        ok: true,
        historico: lerHistorico(sheetHist)
      });
    }

    if (action === 'deleteHistorico') {
      const id = String(payload.id || '');
      const lastRow = sheetHist.getLastRow();
      if (lastRow >= 2 && id) {
        const ids = sheetHist.getRange(2, 1, lastRow - 1, 1).getValues();
        for (let i = ids.length - 1; i >= 0; i--) {
          if (String(ids[i][0]) === id) {
            sheetHist.deleteRow(i + 2);
          }
        }
      }

      return jsonResponse({
        ok: true,
        historico: lerHistorico(sheetHist)
      });
    }

    return jsonResponse({ ok: false, erro: 'Ação desconhecida: ' + action });
  } catch (err) {
    return jsonResponse({ ok: false, erro: String(err) });
  }
}

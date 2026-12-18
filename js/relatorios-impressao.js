/* ==========================================================================
   SEDUC/CAM - MÓDULO EXCLUSIVO DE RELATÓRIOS PARA IMPRESSÃO (A4 RETRATO)
   Totalmente isolado do formulário de cadastro.
   Acionado exclusivamente pelos botões de impressão:
   - "🖨️ Imprimir Lista" (Relatório consolidado de escolas sincronizadas)
   - "📄 Imprimir" (Ficha individual de cada linha da tabela de escolas)
   ========================================================================== */

(function(window) {
  'use strict';

  // 1. Função para filtrar SOMENTE os registros sincronizados aos parâmetros ativos
  function obterEscolasSincronizadasParametros() {
    let lista = (window._escolasMunicipioCache && window._escolasMunicipioCache.length > 0)
      ? [...window._escolasMunicipioCache]
      : [];

    if (lista.length === 0) {
      const pools = [];
      if (typeof window._escolasCache !== 'undefined' && Array.isArray(window._escolasCache) && window._escolasCache.length > 0) {
        pools.push(window._escolasCache);
      }
      try {
        const locais = JSON.parse(localStorage.getItem('seduc_entidades_cadastradas_local') || '[]');
        if (Array.isArray(locais) && locais.length > 0) pools.push(locais);
      } catch(e) {}

      const mapa = new Map();
      pools.forEach(arr => {
        arr.forEach(esc => {
          const key = (esc.id || esc.nome || '') + '_' + (esc.municipio || '');
          if (!mapa.has(key)) mapa.set(key, esc);
        });
      });
      lista = Array.from(mapa.values());
    }

    // Parâmetros vinculados ativos
    const munAtual = window._municipioAtual || '';
    const catAtual = window._categoriaAtual || '';
    const compAtual = window._competenciaAtual || '';
    const superAtual = window._superAtual || '';

    const nMun = munAtual.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const nCat = catAtual.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const nComp = compAtual.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const nSuper = superAtual.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

    const isTodosMun = !nMun || nMun === 'todos' || nMun.includes('todos');
    const isTodosCat = !nCat || nCat === 'todos' || nCat.includes('todas');
    const isTodosComp = !nComp || nComp === 'todos' || nComp.includes('todas');
    const isTodosSuper = !nSuper || nSuper === 'todos' || nSuper.includes('todas');

    return lista.filter(esc => {
      const escMun = (esc.municipio || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const escCat = (esc.categoria || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const escComp = (esc.competencia || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const escSuper = (esc.super || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

      // Filtro Município
      if (!isTodosMun) {
        const bateMun = window._municipiosPermitidos && window._municipiosPermitidos.length > 0
          ? window._municipiosPermitidos.some(m => {
              const mClean = m.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
              return escMun === mClean || escMun.includes(mClean) || mClean.includes(escMun);
            })
          : (escMun.includes(nMun) || nMun.includes(escMun));
        if (!bateMun) return false;
      }

      // Filtro Categoria
      if (!isTodosCat) {
        if (nCat.includes('conselho')) {
          if (escCat && !escCat.includes('conselho') && !escCat.includes('escola')) return false;
        } else if (nCat.includes('prefeitura')) {
          if (!escCat.includes('prefeitura')) return false;
        } else if (nCat.includes('apae')) {
          if (!escCat.includes('apae')) return false;
        } else if (nCat.includes('efa') || nCat.includes('agricola') || nCat.includes('agrícola')) {
          if (!escCat.includes('efa') && !escCat.includes('agricola')) return false;
        }
      }

      // Filtro Competência
      if (!isTodosComp) {
        if (nComp.includes('municipal') && !escComp.includes('municipal')) return false;
        if (nComp.includes('estadual') && !escComp.includes('estadual')) return false;
        if (nComp.includes('federal') && !escComp.includes('federal')) return false;
        if (nComp.includes('privada') && !escComp.includes('privada')) return false;
      }

      // Filtro SUPER (normalizado sem conflito de hífen ou apóstrofo)
      if (!isTodosSuper) {
        const cleanSup = nSuper.replace(/^super\s*-?\s*/i, '').replace(/^cre\s*-?\s*/i, '').replace(/d['’]oeste/g, 'do oeste').replace(/[^a-z0-9]+/g, ' ').trim();
        const cleanEscSup = escSuper.replace(/^super\s*-?\s*/i, '').replace(/^cre\s*-?\s*/i, '').replace(/d['’]oeste/g, 'do oeste').replace(/[^a-z0-9]+/g, ' ').trim();
        if (cleanSup && cleanEscSup && !cleanEscSup.includes(cleanSup) && !cleanSup.includes(cleanEscSup)) return false;
      }

      return true;
    });
  }

  // 2. Atalho para impressão individual a partir do clique na linha da tabela
  function imprimirRelatorioLinha(jsonEncoded) {
    try {
      const esc = JSON.parse(decodeURIComponent(jsonEncoded));
      imprimirRelatorioRegistroAtual(esc);
    } catch(e) {
      console.error('Erro ao decodificar dados da escola para impressão:', e);
      if (typeof window.exibirMensagemSiSCAM === 'function') {
        window.exibirMensagemSiSCAM('Não foi possível processar os dados desta escola para impressão.', { tipo: 'erro' });
      } else {
        alert('Não foi possível processar os dados desta escola para impressão.');
      }
    }
  }

  // 3. Ficha Cadastral Individual Completa (A4 - 1 Folha)
  function calcularDigitosVerificadores8(base6) {
    const digits = String(base6).padStart(6, '0').slice(-6).split('').map(Number);
    const pesos = [7, 13, 19, 23, 29, 31];
    let soma = 0;
    for (let i = 0; i < 6; i++) soma += digits[i] * pesos[i];
    return String(((soma * 37) + 19) % 97).padStart(2, '0');
  }

  function gerarCodigoCriptografia8(inep, dataHoraStr, matricula) {
    const inepNum = parseInt(String(inep || '0').replace(/\D/g, '').slice(-8) || '0', 10) || 11000001;
    const matNum = parseInt(String(matricula || '0').replace(/\D/g, '').slice(-8) || '0', 10) || 100001;
    const tsDigits = String(dataHoraStr || '').replace(/\D/g, '');
    const tsNum = parseInt(tsDigits.slice(-9) || String(Date.now()).slice(-9), 10) || (Date.now() % 1000000);
    let nonce = Math.floor(Math.random() * 90000) + 10000;
    if (window.crypto && window.crypto.getRandomValues) {
      const arr = new Uint32Array(1);
      window.crypto.getRandomValues(arr);
      nonce = (arr[0] % 90000) + 10000;
    }
    const mix = Math.abs((inepNum * 7919) + (tsNum * 104729) + (matNum * 3571) + (nonce * 9973)) % 1000000;
    const base6 = String(mix).padStart(6, '0');
    const dv2 = calcularDigitosVerificadores8(base6);
    return base6 + dv2;
  }

  async function registrarChaveValidacaoNoServidor(payload) {
    try {
      const baseApi = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
        ? ''
        : 'https://seduc-backend.onrender.com';
      await fetch(baseApi + '/api/validacoes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        mode: 'cors'
      });
    } catch (e) {
      console.warn('[Validacao] Falha ao registrar chave remota:', e);
    }
  }

  async function buscarServidorValidadorNaPlanilha() {
    let uLocal = null;
    try {
      if (typeof window.getSessaoAtual === 'function') uLocal = window.getSessaoAtual();
      if (!uLocal) {
        const rawU = sessionStorage.getItem('sap_user_data') || localStorage.getItem('sap_user_data');
        if (rawU) uLocal = JSON.parse(rawU);
      }
    } catch (e) {}

    const wa = uLocal && uLocal.whatsapp ? String(uLocal.whatsapp).replace(/\D/g, '') : '';
    const nome = uLocal && (uLocal.nomeSimples || uLocal.nome) ? String(uLocal.nomeSimples || uLocal.nome).trim() : '';
    const token = sessionStorage.getItem('sap_session_token') || localStorage.getItem('sap_session_token') || '';

    // 1. Consulta ao vivo no backend (/api/auth/me -> aba Acessos da planilha 1m5ft9l56LbdkBuIJp44H1YWKSevuZsP2ucIG7RQxz2E)
    if (wa || nome || token) {
      try {
        const baseApi = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
          ? ''
          : 'https://seduc-backend.onrender.com';
        const qs = new URLSearchParams();
        if (wa) qs.set('whatsapp', wa);
        if (nome) qs.set('nome', nome);
        const headers = token ? { 'Authorization': 'Bearer ' + token } : {};
        const controller = new AbortController();
        const tid = setTimeout(() => controller.abort(), 5000);
        const resp = await fetch(baseApi + '/api/auth/me?' + qs.toString(), { headers, mode: 'cors', signal: controller.signal });
        clearTimeout(tid);
        if (resp.ok) {
          const data = await resp.json();
          if (data && data.sucesso) {
            const atualizado = Object.assign({}, uLocal || {}, {
              nome: data.nomeSimples || data.nome || nome,
              nomeSimples: data.nomeSimples || data.nome || nome,
              nomeCompleto: data.nomeCompleto || data.nomeSimples || nome,
              cargo: data.cargo || '',
              matricula: data.matricula || '',
              setor: data.setor || (uLocal && uLocal.setor) || '',
              nivel: data.nivel || (uLocal && uLocal.nivel) || '',
              whatsapp: data.whatsapp || (uLocal && uLocal.whatsapp) || ''
            });
            try {
              localStorage.setItem('sap_user_data', JSON.stringify(atualizado));
              if (sessionStorage.getItem('sap_user_data')) {
                sessionStorage.setItem('sap_user_data', JSON.stringify(atualizado));
              }
            } catch (e) {}
            return atualizado;
          }
        }
      } catch (e) {
        console.warn('[Relatorio] Fallback consulta direta planilha Acessos:', e);
      }

      // 2. Fallback direto via GVIZ CSV da planilha Acessos (gid=1440894864)
      try {
        const gvizUrl = 'https://docs.google.com/spreadsheets/d/1m5ft9l56LbdkBuIJp44H1YWKSevuZsP2ucIG7RQxz2E/gviz/tq?tqx=out:csv&gid=1440894864';
        const respCsv = await fetch(gvizUrl);
        if (respCsv.ok) {
          const txt = await respCsv.text();
          const parseCsvLine = (line) => {
            const cols = [];
            let cur = '', inQ = false;
            for (let i = 0; i < line.length; i++) {
              const ch = line[i];
              if (ch === '"') {
                if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
                else inQ = !inQ;
              } else if (ch === ',' && !inQ) {
                cols.push(cur.trim()); cur = '';
              } else {
                cur += ch;
              }
            }
            cols.push(cur.trim());
            return cols;
          };
          const lines = txt.split(/\r?\n/).filter(Boolean);
          if (lines.length >= 2) {
            const hdr = parseCsvLine(lines[0]).map(h => h.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
            const iNC = hdr.findIndex(h => h.includes('nome completo'));
            const iNS = hdr.findIndex(h => h.includes('nome simples') || h === 'nome');
            const iCg = hdr.findIndex(h => h.includes('cargo') || h.includes('funcao'));
            const iMt = hdr.findIndex(h => h.includes('matricula'));
            const iWa = hdr.findIndex(h => h.includes('whatsapp') || h.includes('telefone'));
            for (let r = 1; r < lines.length; r++) {
              const cols = parseCsvLine(lines[r]);
              const rowWa = (cols[iWa >= 0 ? iWa : 4] || '').replace(/\D/g, '');
              const rowNs = (cols[iNS >= 0 ? iNS : 1] || '').trim().toLowerCase();
              const rowNc = (cols[iNC >= 0 ? iNC : 0] || '').trim().toLowerCase();
              if ((wa && rowWa === wa) || (!wa && nome && (rowNs === nome.toLowerCase() || rowNc === nome.toLowerCase()))) {
                const nc = (cols[iNC >= 0 ? iNC : 0] || '').trim();
                const ns = (cols[iNS >= 0 ? iNS : 1] || '').trim();
                const cg = (cols[iCg >= 0 ? iCg : 2] || '').trim();
                const mt = (cols[iMt >= 0 ? iMt : 3] || '').trim();
                const atualizado = Object.assign({}, uLocal || {}, {
                  nome: ns || nc || nome,
                  nomeSimples: ns || nome,
                  nomeCompleto: nc || ns || nome,
                  cargo: cg,
                  matricula: mt
                });
                try { localStorage.setItem('sap_user_data', JSON.stringify(atualizado)); } catch(e) {}
                return atualizado;
              }
            }
          }
        }
      } catch (e) {}
    }

    return uLocal;
  }

  async function imprimirRelatorioRegistroAtual(escolaObj) {
    const esc = escolaObj || (typeof window.obterDadosEscolaAtual === 'function' ? window.obterDadosEscolaAtual() : null);
    if (!esc || !esc.nome) {
      const msg = 'Nenhuma escola selecionada ou preenchida no formulário.\nPreencha os dados da escola ou clique em ✏️ Editar na tabela para emitir a Ficha Cadastral Individual.';
      if (typeof window.exibirMensagemSiSCAM === 'function') {
        window.exibirMensagemSiSCAM(msg, { tipo: 'aviso', subtitulo: 'Ficha Cadastral Individual' });
      } else {
        alert(msg);
      }
      return;
    }

    const agora = new Date();
    const pad = n => String(n).padStart(2, '0');
    const dataHoraStr = `${pad(agora.getDate())}/${pad(agora.getMonth() + 1)}/${agora.getFullYear()} às ${pad(agora.getHours())}:${pad(agora.getMinutes())}:${pad(agora.getSeconds())}`;
    const bannerUrl = new URL('img/logo-cam-relatorio.png?v=1.183', window.location.href).href;

    const win = window.open('', '_blank');
    if (!win) {
      alert('Permita pop-ups para visualizar e imprimir a Ficha Cadastral.');
      return;
    }
    win.document.write('<html><body style="background:#0f172a;color:#38bdf8;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;"><h3>⏳ Carregando dados do servidor validador e gerando Ficha Cadastral...</h3></body></html>');

    // Busca dados completos e atualizados do servidor logado direto na planilha Acessos
    const _uVal = await buscarServidorValidadorNaPlanilha();
    const validadorNomeCompleto = (_uVal && (_uVal.nomeCompleto || _uVal.nome)) ? String(_uVal.nomeCompleto || _uVal.nome).trim() : 'Servidor validador da informação';
    const validadorCargo = (_uVal && _uVal.cargo) ? String(_uVal.cargo).trim() : 'Não informado';
    const validadorMat = (_uVal && _uVal.matricula) ? String(_uVal.matricula).trim() : 'Não informada';
    const dataHoraEmissaoAgora = new Date().toLocaleString('pt-BR', { timeZone: 'America/Porto_Velho', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const inepVal = String(esc.codigoInep || esc.inep || '').replace(/\D/g, '');
    const codigoCripto8 = gerarCodigoCriptografia8(inepVal, dataHoraEmissaoAgora, validadorMat);
    const urlValidacao = `https://www.cam2627.com.br/valida/?chave=${codigoCripto8}`;
    // Registra a emissão na base oficial de validações em paralelo
    registrarChaveValidacaoNoServidor({
      chave: codigoCripto8,
      dataHoraEmissao: dataHoraEmissaoAgora,
      nomeEmissor: validadorNomeCompleto,
      cargoEmissor: validadorCargo,
      matriculaEmissor: validadorMat,
      inep: inepVal,
      nomeEntidade: esc.nome || '',
      municipio: esc.municipio || ''
    });

    const pCodeLink = esc.plusCode
      ? `<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(esc.plusCode)}" target="_blank" style="color:#0284c7; text-decoration:underline; font-weight:700;">${esc.plusCode} ↗ (Google Maps)</a>`
      : '-';



    const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <title>SEDUC/CAM - Ficha Cadastral - ${esc.nome}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Segoe UI', Arial, -apple-system, sans-serif;
      color: #0f172a;
      background: #f1f5f9;
      line-height: 1.25;
      font-size: 8.5pt;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .no-print-bar {
      position: sticky;
      top: 0;
      z-index: 99999;
      background: #090e17;
      color: #ffffff;
      padding: 8px 18px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 2px solid #0284c7;
      box-shadow: 0 4px 15px rgba(0,0,0,0.4);
    }
    .btn-print {
      background: #10b981;
      color: #ffffff;
      border: none;
      padding: 7px 16px;
      border-radius: 6px;
      font-weight: 800;
      font-size: 12px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: all 0.2s;
    }
    .btn-print:hover { background: #059669; }
    .btn-fechar {
      background: rgba(239, 68, 68, 0.2);
      border: 1px solid #ef4444;
      color: #fca5a5;
      padding: 6px 12px;
      border-radius: 6px;
      font-weight: 700;
      font-size: 11.5px;
      cursor: pointer;
    }
    .btn-fechar:hover { background: #ef4444; color: #fff; }

    /* CABEÇALHO OFICIAL: LOGO CAM 10cm COM PROPORÇÃO DE ALTURA (PNG SEM FUNDO PRETO) */
    .report-paper {
      width: 210mm;
      min-height: 297mm;
      max-width: 96vw;
      margin: 15px auto 30px auto;
      background: #ffffff;
      padding: 10mm 12mm 12mm 12mm;
      box-sizing: border-box;
      box-shadow: 0 4px 25px rgba(0,0,0,0.3);
      border-radius: 4px;
    }
    .report-banner-wrap {
      width: 100%;
      margin: 0 auto 6px auto;
      text-align: center;
      background: transparent;
    }
    .report-banner-img {
      width: 10cm !important;
      max-width: 100% !important;
      height: auto !important;
      display: block !important;
      margin: 0 auto !important;
      object-fit: contain !important;
      background: transparent !important;
    }

    /* CARD DE TÍTULO SÓBRIO E PROFISSIONAL (SEM FUNDO PRETO) */
    .report-title-card {
      border-top: 2px solid #0284c7;
      border-bottom: 1.5px solid #cbd5e1;
      background: #f8fafc;
      padding: 5px 8px;
      margin-bottom: 6px;
      text-align: center;
    }
    .report-title-main {
      font-size: 10.5pt;
      font-weight: 900;
      letter-spacing: 0.3px;
      color: #0f172a;
      text-transform: uppercase;
      margin-bottom: 2px;
    }
    .report-meta-text {
      font-size: 7.6pt;
      color: #334155;
      display: flex;
      justify-content: center;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .report-meta-text .sep {
      color: #94a3b8;
    }

    .section-block {
      margin-bottom: 5px;
      border: 1px solid #cbd5e1;
      border-radius: 3px;
      overflow: hidden;
      page-break-inside: avoid;
    }
    .section-header {
      background: #f1f5f9;
      color: #0f172a;
      padding: 3px 8px;
      font-size: 7.5pt;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.3px;
      border-bottom: 1.5px solid #cbd5e1;
      border-left: 4px solid #0284c7;
      display: flex;
      align-items: center;
    }
    .data-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 1px;
      background: #cbd5e1;
      padding: 0;
    }
    .data-cell {
      background: #ffffff;
      padding: 2.5px 6px;
    }
    .data-cell.span-2 { grid-column: span 2; }
    .data-cell.span-3 { grid-column: span 3; }
    .data-cell.span-all { grid-column: 1 / -1; }
    .cell-label {
      font-size: 6pt;
      font-weight: 700;
      color: #64748b;
      text-transform: uppercase;
      margin-bottom: 1px;
      display: block;
      line-height: 1.1;
    }
    .cell-val {
      font-size: 7.5pt;
      font-weight: 600;
      color: #0f172a;
      word-break: break-word;
      line-height: 1.2;
    }
    .cell-val.destaque {
      color: #0284c7;
      font-weight: 800;
      font-size: 8pt;
    }

    .signatures-block {
      display: flex;
      justify-content: space-around;
      align-items: flex-end;
      margin-top: 32px;
      margin-bottom: 10px;
      page-break-inside: avoid;
      gap: 30px;
    }
    .sig-box {
      flex: 1;
      max-width: 44%;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
    }
    .sig-space {
      height: 55px;
      width: 100%;
    }
    .sig-line {
      width: 100%;
      border-top: 1.5px solid #334155;
      padding-top: 5px;
      text-align: center;
    }
    .sig-name {
      font-size: 8.2pt;
      color: #0f172a;
      font-weight: 800;
      line-height: 1.2;
    }
    .sig-role {
      font-size: 7pt;
      color: #475569;
      font-weight: 600;
      margin-top: 2px;
    }

    /* RODAPÉ PADRÃO SEDUC / CAM */
    .report-footer {
      border-top: 1.5px solid #cbd5e1;
      padding-top: 4px;
      margin-top: 10px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 7pt;
      color: #475569;
      font-weight: 600;
    }

    @media print {
      .no-print-bar { display: none !important; }
      body {
        background: #ffffff !important;
        font-size: 7.5pt;
        line-height: 1.18;
      }
      html, body {
        background: #ffffff !important;
        font-size: 7.2pt;
        line-height: 1.15;
        padding: 0 !important;
        margin: 0 !important;
        width: 100% !important;
      }
      .report-paper {
        width: 100% !important;
        max-width: 100% !important;
        min-height: auto !important;
        margin: 0 !important;
        padding: 0 !important;
        box-shadow: none !important;
        border: none !important;
        border-radius: 0 !important;
      }
      .report-banner-wrap {
        width: 100% !important;
        margin: 0 auto 5px auto !important;
        text-align: center !important;
        background: transparent !important;
      }
      .report-banner-img {
        width: auto !important;
        max-width: 7.5cm !important;
        max-height: 2.1cm !important;
        height: auto !important;
        object-fit: contain !important;
        background: transparent !important;
      }
      .section-block {
        margin-bottom: 4px !important;
        page-break-inside: avoid !important;
      }
      .data-cell {
        padding: 2.2px 5px !important;
      }
      .cell-label {
        font-size: 5.8pt !important;
      }
      .cell-val {
        font-size: 7.3pt !important;
      }
      .signatures-block {
        margin-top: 14px !important;
        margin-bottom: 8px !important;
        gap: 25px !important;
        align-items: flex-start !important;
      }
      .validador-box-selo {
        border: 1.5px solid #000000 !important;
        padding: 7px 10px !important;
        margin-top: 0 !important;
      }
      .sig-space {
        height: 52px !important;
      }
      .sig-line {
        padding-top: 4px !important;
      }
      .sig-name {
        font-size: 8pt !important;
      }
      .sig-role {
        font-size: 6.8pt !important;
      }
      .report-footer {
        margin-top: 10px !important;
        padding-top: 3px !important;
      }
      @page {
        size: A4 portrait;
        margin: 8mm 10mm 10mm 10mm;
      }
    }
  </style>
</head>
<body>

  <!-- BARRA DE AÇÕES (NÃO IMPRIME) -->
  <div class="no-print-bar">
    <div style="display:flex; align-items:center; gap:8px;">
      <span style="font-size:15px;">🏛️</span>
      <span style="font-weight:800; font-size:12px; color:#38bdf8;">SEDUC / CAM — FICHA DE CREDENCIAMENTO DE ENTIDADE (A4 - 1 FOLHA)</span>
    </div>
    <div style="display:flex; align-items:center; gap:10px;">
      <button type="button" class="btn-print" onclick="window.print()">🖨️ Imprimir / Salvar PDF</button>
      <button type="button" class="btn-fechar" onclick="window.close()">✕ Fechar</button>
    </div>
  </div>

  <div class="report-paper">

    <!-- CABEÇALHO OFICIAL: LOGO CAM CENTRALIZADO + CÓDIGO INEP EM DESTAQUE NO TOPO DIREITO -->
    <div class="report-banner-wrap" style="position:relative; display:flex; align-items:center; justify-content:center; min-height:66px;">
      <img src="${bannerUrl}" alt="CAM SEDUC/RO - Coordenadoria de Articulação com os Municípios" class="report-banner-img">
      <div style="position:absolute; right:0; top:50%; transform:translateY(-50%); border:2px solid #0284c7; border-radius:6px; padding:5px 12px; text-align:center; background:#f0f9ff; min-width:130px;">
        <div style="font-size:6.8pt; font-weight:800; color:#0369a1; letter-spacing:0.6px; text-transform:uppercase; line-height:1.1;">CÓDIGO INEP</div>
        <div style="font-family:monospace; font-size:16pt; font-weight:900; color:#0f172a; letter-spacing:1.2px; line-height:1.15; margin-top:2px;">${esc.codigoInep || esc.inep || '-'}</div>
      </div>
    </div>

    <!-- TÍTULO INSTITUCIONAL E PARÂMETROS ESCRITOS -->
    <div class="report-title-card">
      <h1 class="report-title-main">FICHA DE CREDENCIAMENTO DE ENTIDADE</h1>
      <div class="report-meta-text">
        <span><strong>MUNICÍPIO:</strong> ${(esc.municipio || 'RONDÔNIA').toUpperCase()}</span>
        <span class="sep">•</span>
        <span><strong>CATEGORIA:</strong> ${esc.categoria || 'Conselho Escolar'}</span>
        <span class="sep">•</span>
        <span><strong>COMPETÊNCIA:</strong> ${esc.competencia || 'Municipal'}</span>
        <span class="sep">•</span>
        <span><strong>SUPER:</strong> ${esc.super || window._superAtual || 'Regional'}</span>
      </div>
    </div>

    <!-- 1. IDENTIFICAÇÃO DA ESCOLA / ENTIDADE -->
    <div class="section-block">
      <div class="section-header">🏫 1. Identificação da Entidade / Escola</div>
      <div class="data-grid">
        <div class="data-cell span-2">
          <span class="cell-label">1.1 - Nome da Escola / Entidade</span>
          <span class="cell-val destaque">${esc.nome || 'Não informado'}</span>
        </div>
        <div class="data-cell">
          <span class="cell-label">1.2 - Município / Distrito</span>
          <span class="cell-val">${esc.municipio || 'Não informado'}</span>
        </div>
        <div class="data-cell">
          <span class="cell-label">1.4 - Código INEP</span>
          <span class="cell-val" style="font-family:monospace; font-weight:800; color:#0284c7;">${esc.codigoInep || esc.inep || 'Não informado'}</span>
        </div>
        <div class="data-cell">
          <span class="cell-label">1.3 - CNPJ Oficial</span>
          <span class="cell-val" style="font-family:monospace; font-weight:700;">${esc.cnpj || 'Não informado'}</span>
        </div>
        <div class="data-cell">
          <span class="cell-label">1.6 - Nº de Alunos (Matrículas)</span>
          <span class="cell-val" style="font-weight:800; color:#059669;">${(esc.totalMatricula !== undefined && esc.totalMatricula !== '') ? esc.totalMatricula : (esc.alunos || '0')}</span>
        </div>
        <div class="data-cell">
          <span class="cell-label">Atendimento Especial</span>
          <span class="cell-val" style="font-weight:800; color:#059669;">${(esc.atendimentoEspecial !== undefined && esc.atendimentoEspecial !== '') ? esc.atendimentoEspecial : ((esc.alunosLaudados !== undefined && esc.alunosLaudados !== '') ? esc.alunosLaudados : (esc.laudados || '0'))}</span>
        </div>
        <div class="data-cell">
          <span class="cell-label">PCD</span>
          <span class="cell-val" style="font-weight:800; color:#b45309;">${(esc.alunosPcd !== undefined && esc.alunosPcd !== '') ? esc.alunosPcd : (esc.pcd || '0')}</span>
        </div>
        <div class="data-cell">
          <span class="cell-label">1.7 - Competência / Esfera</span>
          <span class="cell-val">${esc.competencia || 'Não informado'}</span>
        </div>
        <div class="data-cell span-2">
          <span class="cell-label">1.5 - Modalidades & Quantidades de Alunos</span>
          <span class="cell-val">${esc.modalidades || esc.modalidade || 'Não informado'}</span>
        </div>
        <div class="data-cell">
          <span class="cell-label">1.8 - Superintendência (SUPER)</span>
          <span class="cell-val">${esc.super || 'Não informado'}</span>
        </div>
        <div class="data-cell">
          <span class="cell-label">Categoria da Entidade</span>
          <span class="cell-val">${esc.categoria || 'Conselho Escolar'}</span>
        </div>
        <div class="data-cell span-all">
          <span class="cell-label">Tipo de Parceria / Vinculação</span>
          <span class="cell-val">${esc.parceria || 'Fomento (Termo de Fomento - F)'}</span>
        </div>
      </div>
    </div>

    <!-- 2. GESTÃO & CONTATOS -->
    <div class="section-block">
      <div class="section-header">👥 2. Gestão, Direção & Contatos</div>
      <div class="data-grid">
        <div class="data-cell span-2">
          <span class="cell-label">2.1 - Diretor(a) / Presidente</span>
          <span class="cell-val">${esc.diretor || 'Não informado'}</span>
        </div>
        <div class="data-cell">
          <span class="cell-label">2.2 - Contato Diretor / WhatsApp</span>
          <span class="cell-val">${esc.contatoDiretor || 'Não informado'}</span>
        </div>
        <div class="data-cell">
          <span class="cell-label">2.3 - Telefone da Unidade / Sede</span>
          <span class="cell-val">${esc.telefone || 'Não informado'}</span>
        </div>
        <div class="data-cell span-2">
          <span class="cell-label">2.4 - E-mail Institucional</span>
          <span class="cell-val">${esc.email || 'Não informado'}</span>
        </div>
        <div class="data-cell">
          <span class="cell-label">2.5 - Secretário(a) / SEMED</span>
          <span class="cell-val">${esc.secretario || 'Não informado'}</span>
        </div>
        <div class="data-cell">
          <span class="cell-label">2.6 - Contato do Secretário(a)</span>
          <span class="cell-val">${esc.contatoSecretario || 'Não informado'}</span>
        </div>
        <div class="data-cell span-all">
          <span class="cell-label">2.7 - Redes Sociais Institucionais</span>
          <span class="cell-val">${esc.redesSociais || esc.redes || [esc.instagram, esc.facebook, esc.youtube, esc.outroSite].filter(Boolean).join(' | ') || (esc.semRedeSocial === 'Sim' ? 'Não possui' : 'Não informado')}</span>
        </div>
      </div>
    </div>

    <!-- 3. ENDEREÇO & LOCALIZAÇÃO -->
    <div class="section-block">
      <div class="section-header">📍 3. Endereço & Localização Geográfica</div>
      <div class="data-grid">
        <div class="data-cell">
          <span class="cell-label">3.1 - Localidade</span>
          <span class="cell-val" style="font-weight:700;">${esc.localidade || esc.localizacao || 'Não informado'}</span>
        </div>
        <div class="data-cell span-2">
          <span class="cell-label">3.2 - Logradouro / Endereço</span>
          <span class="cell-val">${esc.endereco || 'Não informado'}</span>
        </div>
        <div class="data-cell">
          <span class="cell-label">3.3 - Bairro / Distrito / Linha</span>
          <span class="cell-val">${esc.bairro || 'Não informado'}</span>
        </div>
        <div class="data-cell span-2">
          <span class="cell-label">3.4 - Complemento / Ponto de Referência</span>
          <span class="cell-val">${esc.complemento || 'Não informado'}</span>
        </div>
        <div class="data-cell">
          <span class="cell-label">3.5 - CEP</span>
          <span class="cell-val">${esc.cep || 'Não informado'}</span>
        </div>
        <div class="data-cell">
          <span class="cell-label">3.6 - Linha / Estrada</span>
          <span class="cell-val">${esc.linha || '-'}</span>
        </div>
        <div class="data-cell">
          <span class="cell-label">3.7 - Rodovia / BR / KM</span>
          <span class="cell-val">${esc.rodoviaKm || '-'}</span>
        </div>
        <div class="data-cell">
          <span class="cell-label">3.8 - Sítio / Fazenda / Gleba / Rio</span>
          <span class="cell-val">${esc.sitioRio || '-'}</span>
        </div>
        <div class="data-cell span-2">
          <span class="cell-label">3.9 - Código Plus Code / Localização Georreferenciada</span>
          <span class="cell-val">${pCodeLink}</span>
        </div>
      </div>
    </div>

    <!-- 4. INFRAESTRUTURA & ESTRUTURA FÍSICA (TODOS OS 29 CAMPOS + OBSERVAÇÕES) -->
    <div class="section-block">
      <div class="section-header">🏗️ 4. Infraestrutura & Sistemas Construtivos (29 Itens)</div>
      <div class="data-grid">
        <div class="data-cell"><span class="cell-label">4.1 - Salas de Aula (Qtde)</span><span class="cell-val">${(esc.salasAula !== undefined && esc.salasAula !== '') ? esc.salasAula : (esc.salas || 'Não informado')}</span></div>
        <div class="data-cell"><span class="cell-label">4.2 - Salas Adm. (Qtde)</span><span class="cell-val">${(esc.salasAdm !== undefined && esc.salasAdm !== '') ? esc.salasAdm : 'Não informado'}</span></div>
        <div class="data-cell"><span class="cell-label">4.3 - Banheiros (Qtde)</span><span class="cell-val">${(esc.banheiros !== undefined && esc.banheiros !== '') ? esc.banheiros : 'Não informado'}</span></div>
        <div class="data-cell"><span class="cell-label">4.4 - Acessibilidade</span><span class="cell-val">${esc.acessibilidade || 'Não informado'}</span></div>
        <div class="data-cell"><span class="cell-label">4.5 - Sala do AEE</span><span class="cell-val">${esc.salaAEE || 'Não informado'}</span></div>
        <div class="data-cell"><span class="cell-label">4.6 - Auditório</span><span class="cell-val">${esc.auditorio || 'Não informado'}</span></div>
        <div class="data-cell"><span class="cell-label">4.7 - Biblioteca</span><span class="cell-val">${esc.biblioteca || 'Não informado'}</span></div>
        <div class="data-cell"><span class="cell-label">4.8 - Lab. de Informática</span><span class="cell-val">${esc.labInfo || 'Não informado'}</span></div>
        <div class="data-cell"><span class="cell-label">4.9 - Hall de Acolhimento</span><span class="cell-val">${esc.hall || 'Não informado'}</span></div>
        <div class="data-cell"><span class="cell-label">4.10 - Pátio Coberto</span><span class="cell-val">${esc.patioCoberto || esc.patio || 'Não informado'}</span></div>
        <div class="data-cell"><span class="cell-label">4.11 - Refeitório</span><span class="cell-val">${esc.refeitorio || 'Não informado'}</span></div>
        <div class="data-cell"><span class="cell-label">4.12 - Cozinha (Cocção)</span><span class="cell-val">${esc.cozinha || esc.areaCoccao || 'Não informado'}</span></div>
        <div class="data-cell"><span class="cell-label">4.13 - Depósito Seco</span><span class="cell-val">${esc.depositoSeco || 'Não informado'}</span></div>
        <div class="data-cell"><span class="cell-label">4.14 - Depósito Perecíveis</span><span class="cell-val">${esc.depositoPereciveis || 'Não informado'}</span></div>
        <div class="data-cell"><span class="cell-label">4.15 - Almoxarifado Adm.</span><span class="cell-val">${esc.almoxarifadoAdm || 'Não informado'}</span></div>
        <div class="data-cell"><span class="cell-label">4.16 - Depósito Geral</span><span class="cell-val">${esc.depositoGeral || esc.deposito || 'Não informado'}</span></div>
        <div class="data-cell"><span class="cell-label">4.17 - DML (Mat. Limpeza)</span><span class="cell-val">${esc.dml || 'Não informado'}</span></div>
        <div class="data-cell"><span class="cell-label">4.18 - Quadra Poliesportiva</span><span class="cell-val">${esc.quadra || 'Não informado'}</span></div>
        <div class="data-cell"><span class="cell-label">4.19 - Quadra Coberta</span><span class="cell-val">${esc.quadraCoberta || 'Não se aplica'}</span></div>
        <div class="data-cell"><span class="cell-label">4.20 - Piso da Quadra</span><span class="cell-val">${esc.quadraPiso || 'Não se aplica'}</span></div>
        <div class="data-cell"><span class="cell-label">4.21 - Fechamento Perímetro</span><span class="cell-val">${esc.fechamentoPerimetro || esc.muradaGradeada || 'Não informado'}</span></div>
        <div class="data-cell"><span class="cell-label">4.22 - PPCI (Incêndio)</span><span class="cell-val">${esc.ppci || 'Não informado'}</span></div>
        <div class="data-cell"><span class="cell-label">4.23 - SPDA (Para-raios)</span><span class="cell-val">${esc.spda || 'Não informado'}</span></div>
        <div class="data-cell"><span class="cell-label">4.24 - Energia Solar</span><span class="cell-val">${esc.energiaSolar || 'Não informado'}</span></div>
        <div class="data-cell"><span class="cell-label">4.25 - Fonte de Água</span><span class="cell-val">${esc.fonteAgua || 'Não informado'}</span></div>
        <div class="data-cell"><span class="cell-label">4.26 - Tipo de Abertura</span><span class="cell-val">${esc.tipoAbertura || 'Não informado'}</span></div>
        <div class="data-cell"><span class="cell-label">4.27 - Tipo de Forro</span><span class="cell-val">${esc.tipoForro || 'Não informado'}</span></div>
        <div class="data-cell"><span class="cell-label">4.28 - Tipo de Piso</span><span class="cell-val">${esc.tipoPiso || 'Não informado'}</span></div>
        <div class="data-cell span-all"><span class="cell-label">4.29 - Tipo de Telhado (Cobertura)</span><span class="cell-val">${esc.tipoTelhado || 'Não informado'}</span></div>
        <div class="data-cell span-all">
          <span class="cell-label">Observações Gerais da Infraestrutura</span>
          <span class="cell-val">${esc.observacoes || esc.obs || 'Nenhuma observação registrada.'}</span>
        </div>
      </div>
    </div>

    <!-- 5. DADOS DO REGISTRADOR -->
    <div class="section-block">
      <div class="section-header">👤 5. Dados do Responsável pelo Preenchimento (Registrador)</div>
      <div class="data-grid">
        <div class="data-cell span-2">
          <span class="cell-label">1.9 - Nome do Registrador</span>
          <span class="cell-val">${esc.registradorNome || 'Não informado'}</span>
        </div>
        <div class="data-cell">
          <span class="cell-label">1.10 - Telefone Celular</span>
          <span class="cell-val">${esc.registradorTelefone || 'Não informado'}</span>
        </div>
        <div class="data-cell">
          <span class="cell-label">1.12 - Cargo / Função</span>
          <span class="cell-val">${esc.registradorCargo || 'Não informado'}</span>
        </div>
        <div class="data-cell span-2">
          <span class="cell-label">1.11 - E-mail do Registrador</span>
          <span class="cell-val">${esc.registradorEmail || 'Não informado'}</span>
        </div>
        <div class="data-cell">
          <span class="cell-label">Data / Hora do Registro</span>
          <span class="cell-val">${esc.dataHoraRegistro || esc.dataHora || '-'}</span>
        </div>
        <div class="data-cell">
          <span class="cell-label">Última Atualização (CAM)</span>
          <span class="cell-val" style="font-weight:700; color:#0369a1;">${esc.ultimaAtualizacao || '-'}</span>
        </div>
      </div>
    </div>

    <!-- FUNDAMENTAÇÃO LEGAL & VALIDAÇÃO EM LARGURA TOTAL A4 -->
    <div style="margin-top:8px; margin-bottom:6px; width:100%;">
      <p style="font-size:7.4pt; color:#1e293b; line-height:1.38; margin:0 0 8px 0; text-align:justify; font-style:italic;">
        As informações contidas acima fundamentam-se no art. 30, inciso VI, da Lei nº 13.019/2014, alterada pela Lei nº 13.204, de 14/12/2015, que prevê o credenciamento prévio das organizações da sociedade civil pelo órgão gestor da respectiva política pública.
      </p>
      <div class="validador-box-selo" style="width:100%; box-sizing:border-box; border:1.8px solid #000000; border-radius:4px; background:#ffffff; display:grid; grid-template-columns:1fr 1fr; overflow:hidden;">
        <!-- METADE ESQUERDA (LARANJA): EMITIDO POR + NOME, CARGO/FUNÇÃO, MATRÍCULA -->
        <div style="padding:8px 12px; border-right:1.5px solid #000000; text-align:left; display:flex; flex-direction:column; justify-content:center; line-height:1.35;">
          <div style="font-size:6.8pt; font-weight:800; color:#475569; text-transform:uppercase; letter-spacing:0.4px; margin-bottom:3px;">
            Validação do Credenciamento — Emitido por:
          </div>
          <div class="sig-name" style="text-align:left; font-size:9.2pt; font-weight:900; color:#0f172a;">${validadorNomeCompleto}</div>
          <div class="sig-role" style="text-align:left; font-size:7.6pt; font-weight:700; color:#1e293b; margin-top:2px;">Cargo/Função: ${validadorCargo}</div>
          <div class="sig-role" style="text-align:left; font-size:7.6pt; font-weight:700; color:#1e293b; margin-top:1px;">Matrícula: ${validadorMat}</div>
        </div>
        <!-- METADE DIREITA (SELO AZUL + CHAVE + LINK + DATA/HORA EMISSÃO) -->
        <div style="padding:8px 12px; text-align:left; display:flex; align-items:center; gap:11px; line-height:1.35;">
          <div style="flex-shrink:0; display:flex; align-items:center; justify-content:center;">
            <svg width="46" height="46" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" aria-label="Selo de Validação SEDUC/CAM">
              <path d="M32 3 L37.2 7.4 L43.8 6.2 L46.8 12.2 L53.4 13.6 L53.8 20.3 L59.2 24.4 L57 30.8 L60.4 36.6 L55.8 41.6 L56.6 48.3 L50.4 50.9 L48.6 57.4 L41.9 57.4 L37.6 62.4 L32 59.8 L26.4 62.4 L22.1 57.4 L15.4 57.4 L13.6 50.9 L7.4 48.3 L8.2 41.6 L3.6 36.6 L7 30.8 L4.8 24.4 L10.2 20.3 L10.6 13.6 L17.2 12.2 L20.2 6.2 L26.8 7.4 Z" fill="#0284c7"/>
              <circle cx="32" cy="32" r="20.5" fill="none" stroke="#ffffff" stroke-width="2.6"/>
              <path d="M22.5 32.5 L29.2 39.2 L43 25.2" fill="none" stroke="#ffffff" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </div>
          <div style="flex:1; min-width:0; text-align:left;">
            <div style="font-size:7.6pt; font-weight:700; color:#0f172a;">
              Validar em: <a href="${urlValidacao}" target="_blank" style="color:#0284c7; font-weight:800; text-decoration:underline;">cam2627.com.br/valida</a>
            </div>
            <div style="font-family:monospace; font-size:9pt; font-weight:900; color:#0284c7; letter-spacing:1.2px; margin-top:2px;">
              Chave de Validação: ${codigoCripto8}
            </div>
            <div style="font-size:7.4pt; font-weight:700; color:#334155; margin-top:2px;">
              Emitido em: ${dataHoraEmissaoAgora}
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- RODAPÉ OFICIAL -->
    <div class="report-footer">
      <div>SEDUC / CAM - COORDENADORIA DE ARTICULAÇÃO COM OS MUNICIPIOS</div>
      <div>Página 1 de 1</div>
    </div>

  </div>

</body>
</html>`;

    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(function() {
      try {
        win.focus();
        win.print();
      } catch(e) {
        console.error('Erro ao acionar impressao automatica:', e);
      }
    }, 400);
  }

  // 4. Relatório Consolidado de Escolas Sincronizadas (A4 Retrato - Agrupado por Município) (IMAGEM 4 E IMAGEM 5)
  function imprimirRelatorioLista() {
    let lista = [];

    // 1. Coleta escolas prioritariamente a partir do checklist da tabela exibida (IMAGEM 4 / IMAGEM 5)
    const checkboxesLinha = document.querySelectorAll('#tbody-escolas .chk-escola-linha');
    if (checkboxesLinha && checkboxesLinha.length > 0) {
      const chksMarcados = document.querySelectorAll('#tbody-escolas .chk-escola-linha:checked');
      if (chksMarcados.length === 0) {
        const msgAviso = 'Nenhuma escola selecionada no checklist da tabela.\n\nPor favor, marque pelo menos uma escola na lista antes de imprimir.';
        if (typeof window.exibirMensagemSiSCAM === 'function') {
          window.exibirMensagemSiSCAM(msgAviso, { tipo: 'aviso', subtitulo: 'Checklist de Impressão' });
        } else {
          alert(msgAviso);
        }
        return;
      }
      chksMarcados.forEach(cb => {
        try {
          if (cb.dataset.escolaJson) {
            lista.push(JSON.parse(decodeURIComponent(cb.dataset.escolaJson)));
          }
        } catch (e) {
          console.error('Erro ao ler escola do checkbox:', e);
        }
      });
    }

    // 2. Se a tabela não tiver checkboxes ou lista vazia, recorre a obterEscolasSincronizadasParametros()
    if (lista.length === 0) {
      lista = obterEscolasSincronizadasParametros();
    }

    if (lista.length === 0) {
      const munTxt = window._municipioAtual || 'Todos';
      const catTxt = window._categoriaAtual || 'Conselho Escolar';
      const compTxt = window._competenciaAtual || 'Municipal';
      const superTxt = window._superAtual || 'Geral';

      const msgHtml = `
        <div style="margin-bottom:12px;">
          <div style="font-size:14px; font-weight:800; color:#38bdf8; margin-bottom:8px;">
            📋 Emissão de Relatório de Escolas
          </div>
          <div style="color:#cbd5e1; font-size:13px; line-height:1.5;">
            Nenhum registro cadastrado e sincronizado foi localizado para os parâmetros vinculados selecionados:
          </div>
        </div>
        <div style="background:rgba(15,23,42,0.85); border:1px solid rgba(56,189,248,0.3); border-radius:8px; padding:10px 14px; margin-bottom:12px; font-size:12.5px; line-height:1.8;">
          <div>• <strong style="color:#f8fafc;">Município:</strong> <span style="color:#fef08a; font-weight:700;">${munTxt}</span></div>
          <div>• <strong style="color:#f8fafc;">Categoria:</strong> <span style="color:#38bdf8; font-weight:700;">${catTxt}</span></div>
          <div>• <strong style="color:#f8fafc;">Competência:</strong> <span style="color:#34d399; font-weight:700;">${compTxt}</span></div>
          <div>• <strong style="color:#f8fafc;">Superintendência:</strong> <span style="color:#cbd5e1; font-weight:700;">${superTxt}</span></div>
        </div>
        <div style="color:#94a3b8; font-size:12px;">
          Cadastre as unidades vinculadas ou ajuste os parâmetros antes de emitir o relatório.
        </div>
      `;

      if (typeof window.exibirMensagemSiSCAM === 'function') {
        window.exibirMensagemSiSCAM(msgHtml, {
          titulo: '∴ SiSCAM ∴',
          subtitulo: 'Consulta de Registros Sincronizados',
          tipo: 'aviso'
        });
      } else {
        alert(
          'Nenhum registro cadastrado e sincronizado foi localizado para os parâmetros vinculados selecionados:\n\n' +
          `• Município: ${munTxt}\n` +
          `• Categoria: ${catTxt}\n` +
          `• Competência: ${compTxt}\n` +
          `• Superintendência: ${superTxt}\n\n` +
          'Cadastre as unidades vinculadas ou ajuste os parâmetros antes de emitir o relatório.'
        );
      }
      return;
    }

    const agora = new Date();
    const pad = n => String(n).padStart(2, '0');
    const dataHoraStr = `${pad(agora.getDate())}/${pad(agora.getMonth() + 1)}/${agora.getFullYear()} às ${pad(agora.getHours())}:${pad(agora.getMinutes())}:${pad(agora.getSeconds())}`;
    const bannerUrl = new URL('img/logo-cam-relatorio.png?v=1.183', window.location.href).href;

    // Agrupa por Município (ACOMODE E INFORME MUNICÍPIO COMO GRUPO)
    const agrupadoPorMunicipio = {};
    lista.forEach(esc => {
      const mun = (esc.municipio || window._municipioAtual || 'RONDÔNIA').trim();
      if (!agrupadoPorMunicipio[mun]) agrupadoPorMunicipio[mun] = [];
      agrupadoPorMunicipio[mun].push(esc);
    });

    const munsNomes = Object.keys(agrupadoPorMunicipio).sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const totalGeralAlunos = lista.reduce((acc, esc) => {
      const raw = esc.totalMatricula || esc.alunos || esc.matriculas || 0;
      const n = parseInt(String(raw).replace(/\D/g, ''), 10);
      return acc + (isNaN(n) ? 0 : n);
    }, 0);

    const win = window.open('', '_blank');
    if (!win) {
      const msgPop = 'O navegador bloqueou a abertura da janela de impressão. Por favor, permita pop-ups para este site.';
      if (typeof window.exibirMensagemSiSCAM === 'function') {
        window.exibirMensagemSiSCAM(msgPop, { tipo: 'aviso', subtitulo: 'Bloqueio de Impressão' });
      } else {
        alert(msgPop);
      }
      return;
    }

    // Constrói os grupos de municípios sequenciais (sem quebra de página, um abaixo do outro)
    let tabelaCorpoHtml = '';

    munsNomes.forEach((munNome) => {
      const mEscolas = agrupadoPorMunicipio[munNome];
      mEscolas.sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'));

      const totalAlunosMun = mEscolas.reduce((acc, esc) => {
        const raw = esc.totalMatricula || esc.alunos || esc.matriculas || 0;
        const n = parseInt(String(raw).replace(/\D/g, ''), 10);
        return acc + (isNaN(n) ? 0 : n);
      }, 0);

      const linhasEscolas = mEscolas.map((esc, sIdx) => {
        const seqMun = sIdx + 1;
        const inep = esc.codigoInep || esc.inep || '-';
        const diretor = esc.diretor || 'Não informado';
        const tel = esc.contatoDiretor || esc.telefone || '-';
        const loc = esc.localizacao || esc.localidade || 'Urbana';
        const alunos = esc.totalMatricula || esc.alunos || '0';
        const cnpjLinha = esc.cnpj ? `<span style="font-size:7pt; color:#64748b; font-family:monospace;">• CNPJ: ${esc.cnpj}</span>` : '';
        const endLinha = (esc.endereco || esc.linha)
          ? `<div style="font-size:7.2pt; color:#475569; margin-top:1px;">${esc.endereco || ('Linha: ' + esc.linha + (esc.rodoviaKm ? ' Km ' + esc.rodoviaKm : ''))}</div>`
          : '';

        return `
          <tr>
            <td style="text-align:center; font-weight:800; color:#64748b; font-size:8pt;">${seqMun}</td>
            <td>
              <div style="font-weight:800; color:#0f172a; font-size:8.5pt;">${esc.nome}</div>
              <div style="display:flex; gap:5px; align-items:center; flex-wrap:wrap; margin-top:1px;">
                <span style="font-size:7pt; color:#0284c7; font-family:monospace; font-weight:700;">INEP: ${inep}</span>
                ${cnpjLinha}
              </div>
            </td>
            <td style="font-size:7.2pt; vertical-align:middle;">
              <span class="badge-tag-loc">${loc}</span>
              ${endLinha}
            </td>
            <td style="font-size:7.2pt; vertical-align:middle;">
              <div style="font-weight:700; color:#1e293b;">${diretor}</div>
              <div style="font-size:7pt; color:#334155; font-family:monospace;">${tel}</div>
            </td>
            <td style="text-align:center; font-weight:800; color:#0f172a; font-size:8pt;">${alunos}</td>
          </tr>
        `;
      }).join('');

      // Grupo de Município Sequencial (sem quebra de página)
      tabelaCorpoHtml += `
        <div class="bloco-municipio">
          <div class="header-quebra-municipio">
            <div class="header-mun-title">
              MUNICÍPIO: ${munNome.toUpperCase()}
            </div>
            <div class="header-mun-info">
              ${mEscolas.length} ${mEscolas.length === 1 ? 'Unidade' : 'Unidades'} &nbsp;|&nbsp; ${totalAlunosMun.toLocaleString('pt-BR')} Matrículas
            </div>
          </div>

          <table class="tabela-escolas-todos">
            <thead>
              <tr>
                <th style="width:28px; text-align:center;">#</th>
                <th>Entidade / Unidade Escolar</th>
                <th style="width:145px;">Localidade / Endereço</th>
                <th style="width:150px;">Gestão & Contato</th>
                <th style="width:65px; text-align:center;">Alunos</th>
              </tr>
            </thead>
            <tbody>
              ${linhasEscolas}
            </tbody>
            <tfoot>
              <tr class="linha-subtotal">
                <td colspan="4" style="text-align:right; font-weight:800; padding:4px 8px; color:#1e293b; font-size:7.5pt;">
                  Subtotal (${munNome}): <span style="color:#64748b; font-weight:600;">${mEscolas.length} ${mEscolas.length === 1 ? 'unidade' : 'unidades'}</span>
                </td>
                <td style="text-align:center; font-weight:900; color:#0f172a; background:#f1f5f9; padding:4px; font-size:8pt;">
                  ${totalAlunosMun.toLocaleString('pt-BR')}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      `;
    });

    const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <title>SEDUC/CAM - Relação Geral Consolidada por Município (A4 Retrato)</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Segoe UI', Arial, -apple-system, sans-serif;
      color: #0f172a;
      background: #f1f5f9;
      line-height: 1.25;
      font-size: 8.5pt;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .no-print-bar {
      position: sticky;
      top: 0;
      z-index: 99999;
      background: #090e17;
      color: #ffffff;
      padding: 8px 18px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 2px solid #0284c7;
      box-shadow: 0 4px 15px rgba(0,0,0,0.4);
    }
    .btn-print {
      background: #10b981;
      color: #ffffff;
      border: none;
      padding: 7px 16px;
      border-radius: 6px;
      font-weight: 800;
      font-size: 12px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: all 0.2s;
    }
    .btn-print:hover { background: #059669; }
    .btn-fechar {
      background: rgba(239, 68, 68, 0.2);
      border: 1px solid #ef4444;
      color: #fca5a5;
      padding: 6px 12px;
      border-radius: 6px;
      font-weight: 700;
      font-size: 11.5px;
      cursor: pointer;
    }
    .btn-fechar:hover { background: #ef4444; color: #fff; }

    /* CABEÇALHO OFICIAL: LOGO CAM 10cm COM PROPORÇÃO DE ALTURA (PNG SEM FUNDO PRETO) */
    .report-paper {
      width: 210mm;
      min-height: 297mm;
      max-width: 96vw;
      margin: 15px auto 30px auto;
      background: #ffffff;
      padding: 10mm 12mm 12mm 12mm;
      box-sizing: border-box;
      box-shadow: 0 4px 25px rgba(0,0,0,0.3);
      border-radius: 4px;
    }
    .report-banner-wrap {
      width: 100%;
      margin: 0 auto 6px auto;
      text-align: center;
      background: transparent;
    }
    .report-banner-img {
      width: 10cm !important;
      max-width: 100% !important;
      height: auto !important;
      display: block !important;
      margin: 0 auto !important;
      object-fit: contain !important;
      background: transparent !important;
    }

    /* CARD DE TÍTULO SÓBRIO E PROFISSIONAL (SEM FUNDO PRETO) */
    .report-title-card {
      border-top: 2px solid #0284c7;
      border-bottom: 1.5px solid #cbd5e1;
      background: #f8fafc;
      padding: 5px 8px;
      margin-bottom: 6px;
      text-align: center;
    }
    .report-title-main {
      font-size: 10.5pt;
      font-weight: 900;
      letter-spacing: 0.3px;
      color: #0f172a;
      text-transform: uppercase;
      margin-bottom: 2px;
    }
    .report-meta-text {
      font-size: 7.6pt;
      color: #334155;
      display: flex;
      justify-content: center;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .report-meta-text .sep {
      color: #94a3b8;
    }

    /* QUADRO RESUMO GERAL */
    .quadro-resumo-parametros {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 1px;
      background: #cbd5e1;
      border: 1px solid #cbd5e1;
      margin-bottom: 8px;
      page-break-inside: avoid;
    }
    .resumo-card {
      background: #ffffff;
      padding: 4px 6px;
      text-align: center;
    }
    .resumo-num {
      font-size: 10pt;
      font-weight: 900;
      color: #0284c7;
      line-height: 1.1;
    }
    .resumo-label {
      font-size: 5.8pt;
      font-weight: 700;
      color: #64748b;
      text-transform: uppercase;
      letter-spacing: 0.3px;
      margin-top: 1px;
    }

    /* BLOCOS DE MUNICÍPIO: SEQUENCIAIS, SEM QUEBRA DE PÁGINA */
    .bloco-municipio {
      margin-bottom: 8px;
      page-break-inside: avoid;
      border: 1px solid #cbd5e1;
      border-radius: 3px;
      overflow: hidden;
    }
    .header-quebra-municipio {
      background: #f1f5f9;
      color: #0f172a;
      padding: 3.5px 8px;
      font-size: 7.8pt;
      font-weight: 900;
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 1.5px solid #cbd5e1;
      border-left: 4.5px solid #0284c7;
      letter-spacing: 0.3px;
    }
    .header-mun-title {
      font-weight: 900;
      color: #0f172a;
    }
    .header-mun-info {
      font-size: 7pt;
      color: #475569;
      font-weight: 700;
    }

    /* TABELA DE ESCOLAS */
    .tabela-escolas-todos {
      width: 100%;
      border-collapse: collapse;
      font-size: 7.5pt;
      background: #ffffff;
    }
    .tabela-escolas-todos th {
      background: #f8fafc;
      color: #334155;
      font-size: 6.5pt;
      font-weight: 800;
      text-transform: uppercase;
      padding: 3px 6px;
      border-bottom: 1px solid #cbd5e1;
      letter-spacing: 0.2px;
      text-align: left;
    }
    .tabela-escolas-todos td {
      padding: 3px 6px;
      border-bottom: 1px solid #e2e8f0;
      color: #1e293b;
      vertical-align: top;
      line-height: 1.2;
    }
    .tabela-escolas-todos tr:nth-child(even) td {
      background: #fcfdfe;
    }
    .badge-tag-loc {
      display: inline-block;
      padding: 1px 4px;
      border-radius: 3px;
      font-size: 6.3pt;
      font-weight: 700;
      background: #e0f2fe;
      color: #0369a1;
      border: 1px solid #bae6fd;
    }

    /* ASSINATURAS EXPANDIDAS (AUMENTO DO LOCAL DE ASSINATURA - IMAGEM 3) */
    .signatures-block {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      margin-top: 32px;
      margin-bottom: 10px;
      page-break-inside: avoid;
      gap: 16px;
    }
    .sig-box {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
    }
    .sig-space {
      height: 55px;
      width: 100%;
    }
    .sig-line {
      width: 100%;
      border-top: 1.5px solid #334155;
      padding-top: 5px;
      text-align: center;
    }
    .sig-name {
      font-size: 7.8pt;
      color: #0f172a;
      font-weight: 800;
      line-height: 1.2;
    }
    .sig-role {
      font-size: 6.6pt;
      color: #475569;
      font-weight: 600;
      margin-top: 2px;
    }

    /* RODAPÉ PADRÃO SEDUC / CAM */
    .report-footer {
      border-top: 1.5px solid #cbd5e1;
      padding-top: 4px;
      margin-top: 10px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 7pt;
      color: #475569;
      font-weight: 600;
    }

    @media print {
      .no-print-bar { display: none !important; }
      body {
        background: #ffffff !important;
        font-size: 7.5pt;
        line-height: 1.18;
      }
      html, body {
        background: #ffffff !important;
        font-size: 7.2pt;
        line-height: 1.15;
        padding: 0 !important;
        margin: 0 !important;
        width: 100% !important;
      }
      .report-paper {
        width: 100% !important;
        max-width: 100% !important;
        min-height: auto !important;
        margin: 0 !important;
        padding: 0 !important;
        box-shadow: none !important;
        border: none !important;
        border-radius: 0 !important;
      }
      .report-banner-wrap {
        width: 100% !important;
        margin: 0 auto 5px auto !important;
        text-align: center !important;
        background: transparent !important;
      }
      .report-banner-img {
        width: 10cm !important;
        max-width: 10cm !important;
        height: auto !important;
        object-fit: contain !important;
        background: transparent !important;
      }
      .bloco-municipio {
        margin-bottom: 5px !important;
        page-break-inside: auto !important;
        border: 1px solid #cbd5e1 !important;
      }
      .header-quebra-municipio {
        padding: 3px 6px !important;
        page-break-after: avoid !important;
      }
      .tabela-escolas-todos thead {
        display: table-header-group !important;
      }
      .tabela-escolas-todos tr {
        page-break-inside: avoid !important;
      }
      .tabela-escolas-todos th {
        padding: 2.2px 4.5px !important;
        font-size: 6.4pt !important;
      }
      .tabela-escolas-todos td {
        padding: 2px 4.5px !important;
        font-size: 6.9pt !important;
        line-height: 1.15 !important;
      }
      .header-quebra-municipio {
        padding: 3px 6px !important;
      }
      .tabela-escolas-todos th {
        padding: 2.5px 5px !important;
      }
      .tabela-escolas-todos td {
        padding: 2.5px 5px !important;
      }
      .signatures-block {
        margin-top: 26px !important;
        margin-bottom: 8px !important;
        gap: 12px !important;
      }
      .sig-space {
        height: 52px !important;
      }
      .sig-line {
        padding-top: 4px !important;
      }
      .sig-name {
        font-size: 7.5pt !important;
      }
      .sig-role {
        font-size: 6.5pt !important;
      }
      .report-footer {
        margin-top: 10px !important;
        padding-top: 3px !important;
      }
      @page {
        size: A4 portrait;
        margin: 8mm 10mm 10mm 10mm;
      }
    }
  </style>
</head>
<body>

  <!-- BARRA DE AÇÕES (NÃO IMPRIME) -->
  <div class="no-print-bar">
    <div style="display:flex; align-items:center; gap:8px;">
      <span style="font-size:15px;">🏛️</span>
      <span style="font-weight:800; font-size:12px; color:#38bdf8;">SEDUC / CAM — RELATÓRIO OFICIAL CONSOLIDADO (A4 RETRATO)</span>
    </div>
    <div style="display:flex; align-items:center; gap:10px;">
      <button type="button" class="btn-print" onclick="window.print()">🖨️ Imprimir / Salvar PDF</button>
      <button type="button" class="btn-fechar" onclick="window.close()">✕ Fechar</button>
    </div>
  </div>

  <div class="report-paper">

    <!-- CABEÇALHO OFICIAL: BANNER 170mm COM PROPORÇÃO REAL (IMAGEM 3) -->
    <div class="report-banner-wrap">
      <img src="${bannerUrl}" alt="CAM SEDUC/RO - Coordenadoria de Articulação com os Municípios" class="report-banner-img">
    </div>

    <!-- TÍTULO INSTITUCIONAL E PARÂMETROS ESCRITOS -->
    <div class="report-title-card">
      <h1 class="report-title-main">RELAÇÃO GERAL DE ESCOLAS / ENTIDADES EDUCACIONAIS</h1>
      <div class="report-meta-text">
        <span><strong>MUNICÍPIO(S):</strong> ${(window._municipioAtual || 'TODOS OS MUNICÍPIOS').toUpperCase()}</span>
        <span class="sep">•</span>
        <span><strong>CATEGORIA:</strong> ${window._categoriaAtual || 'Conselho Escolar'}</span>
        <span class="sep">•</span>
        <span><strong>COMPETÊNCIA:</strong> ${window._competenciaAtual || 'Municipal'}</span>
        <span class="sep">•</span>
        <span><strong>SUPER:</strong> ${window._superAtual || 'Regional'}</span>
      </div>
    </div>

    <!-- QUADRO RESUMO GERAL -->
    <div class="quadro-resumo-parametros">
      <div class="resumo-card">
        <div class="resumo-num">${munsNomes.length}</div>
        <div class="resumo-label">Municípios</div>
      </div>
      <div class="resumo-card">
        <div class="resumo-num">${lista.length}</div>
        <div class="resumo-label">Unidades Sincronizadas</div>
      </div>
      <div class="resumo-card">
        <div class="resumo-num">${totalGeralAlunos.toLocaleString('pt-BR')}</div>
        <div class="resumo-label">Matrículas Totais</div>
      </div>
      <div class="resumo-card">
        <div class="resumo-num" style="font-size:8pt; line-height:1.4; color:#334155;">${window._superAtual || 'Regional'}</div>
        <div class="resumo-label">Superintendência</div>
      </div>
    </div>

    <!-- CORPO: GRUPOS DE MUNICÍPIOS SEQUENCIAIS -->
    ${tabelaCorpoHtml}



    <!-- RODAPÉ OFICIAL -->
    <div class="report-footer">
      <div>SEDUC / CAM - COORDENADORIA DE ARTICULAÇÃO COM OS MUNICIPIOS</div>
      <div>${dataHoraStr}</div>
      <div>Documento Oficial • Padrão A4 Retrato • SEDUC/RO</div>
    </div>

  </div>

</body>
</html>`;

    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(function() {
      try {
        win.focus();
        win.print();
      } catch(e) {
        console.error('Erro ao acionar impressao automatica:', e);
      }
    }, 400);
  }

  // Exporta para o escopo global
  window.imprimirRelatorioLinha = imprimirRelatorioLinha;
  window.imprimirRelatorioRegistroAtual = imprimirRelatorioRegistroAtual;
  window.imprimirRelatorioTodosRegistros = imprimirRelatorioLista;
  window.imprimirRelatorioLista = imprimirRelatorioLista;

})(window);


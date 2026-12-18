
function normalizarMunicipioRO(mun) {
  if (!mun) return '';
  const s = String(mun).trim();
  if (!s) return '';
  const list = window.MUNICIPIOS_RO_PADRAO || [];
  const clean = s.toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/d['\u2019]oeste/g, 'do oeste')
    .replace(/d['\u2019]este/g, 'do oeste')
    .replace(/doeste/g, 'do oeste')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (clean.includes('surpresa')) return 'Guajará-Mirim';
  if (clean.includes('abuna') || clean.includes('nova california') || clean.includes('vista alegre')) return 'Porto Velho';

  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    const cClean = c.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
    if (clean === cClean) return c;
  }
  return s;
}
window.normalizarMunicipioRO = normalizarMunicipioRO;

function formatarDigitoInteiro(val) {
  if (val === null || val === undefined) return '';
  let s = String(val).trim();
  if (!s) return '';
  // Se for valor vindo com formatação decimal pura de planilha (ex: 2,00 ou 2.00)
  s = s.replace(/[,.]0+$/, '');
  return s.trim();
}

// ============================================================
// SEDUC - Módulo de Dados e Estado Global
// ============================================================

const DB_KEY = 'seduc_processos_v1';

var API_BASE = 'https://seduc-backend.onrender.com';


// Helper para incluir cabeçalho de autenticação
function getHeaders(extraHeaders = {}) {
  const token = typeof getSessionToken === 'function' ? getSessionToken() : sessionStorage.getItem('sap_session_token');
  return {
    ...extraHeaders,
    ...(token ? { 'Authorization': 'Bearer ' + token } : {})
  };
}


let STATUS_LIST = [
  '.', 'AGUARD. AUT.', 'AUTORIZADO', 'CANCELADO', 'DUPLICADO',
  'N/ AUTORIZADO', 'N/ ENCAM. Á CAM', 'NOTIF. FINAL',
  'NOTIFICADO', 'NOTIFICAR', 'P/ AUTORIZO', 'PAGO', 'REG. DEMANDA'
];

let LOCALIZACAO_LIST = [
  '.', 'CAM | GDSM | GMAC', 'CASA CIVIL', 'CCTE', 'COINFRA',
  'CONVENENTE', 'GAB | SEDUC', 'GCF', 'PGE | SEDUC'
];

function normalizarStatus(status) {
  if (!status) return '.';
  const s = status.trim().toUpperCase();
  return (s === '' || s === '.') ? '.' : status.trim();
}

function normalizarLocalizacao(loc) {
  if (!loc) return '.';
  const l = loc.trim().toUpperCase();
  return (l === '' || l === '.') ? '.' : loc.trim();
}

const OBJETO_LIST = [
  'AQUISIÇÃO DE MATERIAL PERMANENTE',
  'PINTURA INTERNA E EXTERNA',
  'REFORMA',
  'CONSTRUÇÃO',
  'AMPLIAÇÃO',
  'EQUIPAMENTOS',
  'MOBILIÁRIO',
  'OUTRO'
];

// Gerador de ID único
function gerarId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// ----- CRUD REMOTO (Google Sheets) -----
window.processosCache = [];

const AGRUPAMENTOS_REGIONAIS = {
  "ROLIM DE MOURA": "Zona da Mata",
  "Rolim de Moura": "Zona da Mata",
  "ALTA FLORESTA DO OESTE": "Zona da Mata",
  "Alta Floresta D'Oeste": "Zona da Mata",
  "ALTO ALEGRE DOS PARECIS": "Zona da Mata",
  "Alto Alegre dos Parecis": "Zona da Mata",
  "CASTANHEIRAS": "Zona da Mata",
  "Castanheiras": "Zona da Mata",
  "NOVA BRASILÂNDIA DO OESTE": "Zona da Mata",
  "Nova Brasilândia D'Oeste": "Zona da Mata",
  "NOVO HORIZONTE DO OESTE": "Zona da Mata",
  "Novo Horizonte do Oeste": "Zona da Mata",
  "SANTA LUZIA DO OESTE": "Zona da Mata",
  "Santa Luzia D'Oeste": "Zona da Mata",
  "SÃO MIGUEL DO GUAPORÉ": "Região da 429",
  "São Miguel do Guaporé": "Região da 429",
  "ALVORADA DO OESTE": "Região da 429",
  "Alvorada D'Oeste": "Região da 429",
  "SERINGUEIRAS": "Região da 429",
  "Seringueiras": "Região da 429",
  "SÃO FRANCISCO DO GUAPORÉ": "Região da 429",
  "São Francisco do Guaporé": "Região da 429",
  "COSTA MARQUES": "Região da 429",
  "Costa Marques": "Região da 429",
  "CACOAL": "Região do Café",
  "Cacoal": "Região do Café",
  "ESPIGÃO DO OESTE": "Região do Café",
  "Espigão D'Oeste": "Região do Café",
  "MINISTRO ANDREAZZA": "Região do Café",
  "Ministro Andreazza": "Região do Café",
  "PIMENTA BUENO": "Região do Café",
  "Pimenta Bueno": "Região do Café",
  "PRIMAVERA DE RONDÔNIA": "Região do Café",
  "Primavera de Rondônia": "Região do Café",
  "JARU": "Bacia Leiteira",
  "Jaru": "Bacia Leiteira",
  "GOVERNADOR JORGE TEIXEIRA": "Bacia Leiteira",
  "Governador Jorge Teixeira": "Bacia Leiteira",
  "MACHADINHO D’OESTE": "Bacia Leiteira",
  "Machadinho D'Oeste": "Bacia Leiteira",
  "THEOBROMA": "Bacia Leiteira",
  "Theobroma": "Bacia Leiteira",
  "VALE DO ANARI": "Bacia Leiteira",
  "Vale do Anari": "Bacia Leiteira",
  "ARIQUEMES": "Vale do Jamari",
  "Ariquemes": "Vale do Jamari",
  "ALTO PARAISO": "Vale do Jamari",
  "Alto Paraíso": "Vale do Jamari",
  "BURITIS": "Vale do Jamari",
  "Buritis": "Vale do Jamari",
  "CACAULÂNDIA": "Vale do Jamari",
  "Cacaulândia": "Vale do Jamari",
  "CAMPO NOVO DE RONDÔNIA": "Vale do Jamari",
  "Campo Novo de Rondônia": "Vale do Jamari",
  "CUJUBIM": "Vale do Jamari",
  "Cujubim": "Vale do Jamari",
  "MONTE NEGRO": "Vale do Jamari",
  "Monte Negro": "Vale do Jamari",
  "RIO CRESPO": "Vale do Jamari",
  "Rio Crespo": "Vale do Jamari",
  "GUAJARÁ MIRIM": "Pérola do Mamoré",
  "Guajará-Mirim": "Pérola do Mamoré",
  "NOVA MAMORÉ": "Pérola do Mamoré",
  "Nova Mamoré": "Pérola do Mamoré"
};

const mapToApp = (row) => {
  let contatosStr = '';
  let alertaStr = '';
  let apontamentoStr = '';
  for (const key in row) {
    const lower = key.toLowerCase().trim();
    if (lower.includes('contato')) contatosStr = row[key];
    if (lower === 'alerta') alertaStr = row[key];
    if (lower === 'apontamento' || lower === 'apontamentos') apontamentoStr = row[key];
  }

  let contatosParsed = [];
  if (contatosStr) {
    contatosStr.split(';').forEach(c => {
      c = c.trim();
      if (!c) return;
      let matchIdx = c.lastIndexOf(' - ');
      if (matchIdx !== -1) {
        let detalhes = c.substring(0, matchIdx).trim();
        let whatsapp = c.substring(matchIdx + 3).trim();
        contatosParsed.push({ detalhes, whatsapp });
      } else {
        const hasLetters = /[a-zA-Z]/.test(c);
        if (hasLetters) {
          let hyphenIdx = c.lastIndexOf('-');
          let targetHyphen = hyphenIdx;
          if (hyphenIdx === c.length - 5 || hyphenIdx === c.length - 6) {
            targetHyphen = c.substring(0, hyphenIdx).lastIndexOf('-');
          }
          if (targetHyphen !== -1) {
            let detalhes = c.substring(0, targetHyphen).trim();
            let whatsapp = c.substring(targetHyphen + 1).trim();
            contatosParsed.push({ detalhes, whatsapp });
          } else {
            contatosParsed.push({ detalhes: '', whatsapp: c });
          }
        } else {
          contatosParsed.push({ detalhes: '', whatsapp: c });
        }
      }
    });
  }

  const parseMoney = (val) => {
    if (!val) return 0;
    if (typeof val === 'number') return val;
    const cleaned = String(val).replace(/[^\d,\.-]/g, '');
    return parseFloat(cleaned.replace(/\./g, '').replace(',', '.')) || 0;
  };
  
  let mun = normalizarMunicipioRO((row['MUNICIPIO'] || row['Município'] || row.municipio || row['Municipio'] || '').trim());
  let agrupamentoCalculado = AGRUPAMENTOS_REGIONAIS[mun] || mun;
  
function formatarDataParaApp(raw) {
  if (!raw) return '';
  const s = String(raw).trim();
  if (!s || s === '-') return '';
  
  const gvizMatch = s.match(/Date\((\d{4}),\s*(\d+),\s*(\d+)/i);
  if (gvizMatch) {
    const d = String(gvizMatch[3]).padStart(2, '0');
    const m = String(Number(gvizMatch[2]) + 1).padStart(2, '0');
    return `${d}/${m}/${gvizMatch[1]}`;
  }

  const brMatch = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (brMatch) {
    const d = brMatch[1].padStart(2, '0');
    const m = brMatch[2].padStart(2, '0');
    return `${d}/${m}/${brMatch[3]}`;
  }

  const isoMatch = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    const d = isoMatch[3].padStart(2, '0');
    const m = isoMatch[2].padStart(2, '0');
    return `${d}/${m}/${isoMatch[1]}`;
  }

  return s;
}
window.formatarDataParaApp = formatarDataParaApp;

  return {
    id: `${row._tabName}__${row._rowNumber}`,
    _rowNumber: row._rowNumber,
    _tabName: row._tabName,
    seqId: row._rowNumber ? (row._rowNumber - 1) : null,
    prefixo: (row['PREFIXO'] || row['Prefixo'] || row['Prefixo (codigo de prioridade)'] || (row._tabName && !row._tabName.toLowerCase().includes('todo') ? row._tabName : '') || '').trim(),
    digito: formatarDigitoInteiro(row['DIGITO'] || row['DÍGITO'] || row.digito || row.Digito || ''),
    DIGITO: formatarDigitoInteiro(row['DIGITO'] || row['DÍGITO'] || row.digito || row.Digito || ''),
    municipio: mun,
    numero: row['PROCESSOS'] || row['Processo'] || row['Nº Processo'] || row.numero || '',
    interessado: row['INTERESSADO'] || row['Interessado'] || row.interessado || '',
    objeto: row['OBJETO'] || row['Objeto'] || row.objeto || '',
    valorOf: parseMoney(row['VALOR OF'] || row['Valor Of.'] || row['Valor Of'] || row.valorOf),
    valorPlan: parseMoney(row['VLR PLANILHA'] || row['Valor/Planilha'] || row['Valor Planilha'] || row.valorPlan),
    diferenca: parseMoney(row['VLR DIFERENCA'] || row['Diferença'] || row['Diferenca'] || row.diferenca),
    _statusOriginal: row['STATUS'] || row['Status'] || '',
    _localizacaoOriginal: row['LOCALIZACAO'] || row['Localização'] || '',
    status: normalizarStatus(row['STATUS'] || row['Status'] || ''),
    localizacao: normalizarLocalizacao(row['LOCALIZACAO'] || row['Localização'] || ''),
    obs: row['OBSERVACAO'] || row['Observação'] || row['Obs.:'] || row['Obs'] || row.obs || '',
    data: formatarDataParaApp(row['DATA'] || row['Data'] || row.data || ''),
    anotacao: row['ANOTACAO'] || row['Anotação'] || row.anotacao || '',
    categoria: (() => {
      const raw = String(row['CATEGORIA'] || row['categoria'] || '').trim().toUpperCase();
      if (!raw) return '';
      if (raw === 'F' || raw.startsWith('FOM')) return 'F';
      if (raw === 'C' || raw.startsWith('CONV')) return 'C';
      if (raw === 'T' || raw.startsWith('TERM')) return 'T';
      if (raw === 'O' || raw.startsWith('OUT')) return 'T';
      return raw;
    })(),
    tipo: (() => {
      const raw = String(row['TIPO'] || row['tipo'] || '').trim().toUpperCase();
      if (!raw) return '';
      if (raw === 'OB' || raw.startsWith('OBR')) return 'OB';
      if (raw === 'MP' || raw.includes('PERM')) return 'MP';
      if (raw === 'MC' || raw.includes('CONS')) return 'MC';
      if (raw === 'SI' || raw.startsWith('SIST')) return 'SI';
      if (raw === 'TR' || raw.startsWith('TREIN')) return 'TR';
      if (raw === 'OUT' || raw.startsWith('OUT')) return 'OUT';
      return raw;
    })(),
    marca: String(row['MARCA'] || row['Marca'] || row.marca || row['Marcado'] || '').trim(),
    CAM: (row['CAM'] === '1' || row['CAM'] === 1 || row['CAM'] === true || String(row['CAM']).toLowerCase() === 'sim') ? '1' : '0',
    GAB: (row['GAB-SEDUC'] === '1' || row['GAB-SEDUC'] === 1 || row['GAB'] === '1' || row['GAB'] === 1 || String(row['GAB-SEDUC']).toLowerCase() === 'sim') ? '1' : '0',
    CC: (row['CASA CIVIL'] === '1' || row['CASA CIVIL'] === 1 || row['CC'] === '1' || row['CC'] === 1 || String(row['CASA CIVIL']).toLowerCase() === 'sim') ? '1' : '0',
    ano: row['ANO'] || row['ano'] || '',
    agrupamento: row['AGRUPAMENTO'] || row['Agrupamento'] || row.agrupamento || agrupamentoCalculado,
    executivo: String(row['EXECUTIVO'] || row['Executivo'] || row['executivo'] || row.executivo || '').trim(),
    tipoAuditorio: row['TIPO AUDITORIO'] || row['tipo auditorio'] || row.tipoAuditorio || '',
    quadra: row['QUADRA'] || row['quadra'] || row.quadra || '',
    patio: row['PATIO'] || row['patio'] || row.patio || '',
    refeitorio: row['REFEITORIO'] || row['refeitorio'] || row.refeitorio || '',
    banheiros: row['BANHEIROS'] || row['banheiros'] || row.banheiros || '',
    oficio: row['OFICIO'] || row['oficio'] || row.oficio || '',
    metragem: row['METRAGEM (M²)'] || row['metragem'] || row.metragem || '',
    cnpj: row['CNPJ'] || row['cnpj'] || row['Cnpj'] || '',
    detalhamentoItens: row['DETALHAMENTO ITENS'] || row['detalhamento itens'] || row.detalhamentoItens || '',
    demaisObservacoes: row['DEMAIS OBSERVACOES'] || row['demais observacoes'] || row.demaisObservacoes || '',
    escala: row['ESCALA'] !== undefined && row['ESCALA'] !== null ? String(row['ESCALA']).trim() : (row.escala !== undefined ? String(row.escala).trim() : (row['escola'] !== undefined && row['escola'] !== null ? String(row['escola']).trim() : (row.ESCOLA !== undefined ? String(row.ESCOLA).trim() : ''))),
    analista: String(row['ANALISTA'] || row['Analista'] || row.analista || '').trim(),
    inadimplente: (row['CONTAS'] === '1' || row['CONTAS'] === 1 || String(row['CONTAS']).trim() === '1' || row['INADIMPLENTE'] === '1' || row['INADIMPLENTE'] === 1 || row.inadimplente === '1' || row.inadimplente === 1) ? '1' : '0',
    CONTAS: (row['CONTAS'] === '1' || row['CONTAS'] === 1 || String(row['CONTAS']).trim() === '1' || row['INADIMPLENTE'] === '1' || row['INADIMPLENTE'] === 1 || row.inadimplente === '1' || row.inadimplente === 1) ? '1' : '0',
    INADIMPLENTE: (row['CONTAS'] === '1' || row['CONTAS'] === 1 || String(row['CONTAS']).trim() === '1' || row['INADIMPLENTE'] === '1' || row['INADIMPLENTE'] === 1 || row.inadimplente === '1' || row.inadimplente === 1) ? '1' : '0',
    ultimaEdicao: row['ULTIMA EDICAO LOGIN'] || row['ULTIMA EDICAO'] || row['ultima edicao'] || row['Última edição'] || '',
    dataHoraEdicao: row['DATA/HORA EDICAO'] || row['data/hora edicao'] || row['data/hora edição'] || '',
    alerta: String(alertaStr || '').trim(),
    apontamento: apontamentoStr || '',
    contatos: contatosParsed
  };
};

const mapToSheet = (dados) => {
  const formatMoney = (val) => {
    if (val === undefined || val === null || val === "") return "";
    return Number(val).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };
  return {
    'PREFIXO': dados.prefixo || '',
    'DIGITO': formatarDigitoInteiro(dados.digito || dados.DIGITO || ''),
    'MUNICIPIO': dados.municipio || '',
    'PROCESSOS': dados.numero || '',
    'INTERESSADO': dados.interessado || '',
    'CNPJ': dados.cnpj || '',
    'OBJETO': dados.objeto || '',
    'VALOR OF': formatMoney(dados.valorOf),
    'VLR PLANILHA': formatMoney(dados.valorPlan),
    'VLR DIFERENCA': formatMoney(dados.diferenca),
    'STATUS': dados.status || '',
    'LOCALIZACAO': dados.localizacao || '',
    'OBSERVACAO': dados.obs || '',
    'DATA': (() => {
      const d = String(dados.data || '').trim();
      if (!d) return '';
      const isoMatch = d.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
      if (isoMatch) return `${isoMatch[3].padStart(2, '0')}/${isoMatch[2].padStart(2, '0')}/${isoMatch[1]}`;
      const brMatch = d.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
      if (brMatch) return `${brMatch[1].padStart(2, '0')}/${brMatch[2].padStart(2, '0')}/${brMatch[3]}`;
      return d;
    })(),
    'ANOTACAO': dados.anotacao || '',
    'CONTATO': Array.isArray(dados.contatos) ? dados.contatos.map(c => (c.detalhes && c.whatsapp) ? `${c.detalhes.trim()} - ${c.whatsapp.trim()}` : (c.detalhes || c.whatsapp || '').trim()).filter(Boolean).join('; ') : (dados.contato || ''),
    'APONTAMENTO': dados.apontamento || '',
    'ALERTA': dados.alerta || '',
    'ANALISTA': dados.analista || '',
    'ULTIMA EDICAO LOGIN': dados.ultimaEdicao || '',
    'DATA/HORA EDICAO': dados.dataHoraEdicao || '',
    'MARCA': dados.marca || '',
    'CATEGORIA': dados.categoria || '',
    'TIPO': dados.tipo || '',
    'CAM': (dados.CAM === '1' || dados.CAM === 1) ? '1' : '0',
    'GAB-SEDUC': (dados.GAB === '1' || dados.GAB === 1) ? '1' : '0',
    'CASA CIVIL': (dados.CC === '1' || dados.CC === 1) ? '1' : '0',
    'ANO': dados.ano || '',
    'AGRUPAMENTO': dados.agrupamento || '',
    'EXECUTIVO': String(dados.executivo || '').trim(),
    'TIPO AUDITORIO': dados.tipoAuditorio || '',
    'QUADRA': dados.quadra || '',
    'PATIO': dados.patio || '',
    'REFEITORIO': dados.refeitorio || '',
    'BANHEIROS': dados.banheiros || '',
    'OFICIO': dados.oficio || '',
    'METRAGEM (M²)': dados.metragem || '',
    'DETALHAMENTO ITENS': dados.detalhamentoItens || '',
    'DEMAIS OBSERVACOES': dados.demaisObservacoes || '',
    'ESCALA': (dados.escala !== undefined && dados.escala !== null && dados.escala !== '') ? String(dados.escala).trim() : ((dados.ESCALA !== undefined && dados.ESCALA !== null && dados.ESCALA !== '') ? String(dados.ESCALA).trim() : '0'),
    'CONTAS': (dados.inadimplente === '1' || dados.inadimplente === 1 || dados.inadimplente === true || dados.CONTAS === '1') ? '1' : '0',
    'INADIMPLENTE': (dados.inadimplente === '1' || dados.inadimplente === 1 || dados.inadimplente === true || dados.CONTAS === '1') ? '1' : '0'
  };
};

async function inicializarDados() {
  try {
    const res = await fetch(API_BASE + '/api/registros', { headers: getHeaders() });

    if (res.status === 401 || res.status === 403) {
      fazerLogout();
      return;
    }
    const data = await res.json();
    if (data.rows) {
      window.processosCache = data.rows.filter(r => r._tabName && !r._tabName.toLowerCase().includes('parametro')).map(mapToApp);
      
      // Update global STATUS_LIST and LOCALIZACAO_LIST dynamically, ignoring the hardcoded ones completely
      STATUS_LIST = ['.', ...new Set(window.processosCache.map(p => p.status))].filter((item, i, ar) => ar.indexOf(item) === i && item && item.trim() !== '');
      LOCALIZACAO_LIST = ['.', ...new Set(window.processosCache.map(p => p.localizacao))].filter((item, i, ar) => ar.indexOf(item) === i && item && item.trim() !== '');
      
      // Ensure 'Todos' isn't added here, but keep '.' as placeholder if needed. Or just sort them
      
      STATUS_LIST.sort((a,b) => a.localeCompare(b));
      LOCALIZACAO_LIST.sort((a,b) => a.localeCompare(b));

      if (typeof window.popularFiltrosProcessos === 'function') {
         window.popularFiltrosProcessos();
      }


      
      if (typeof checkAlertasADM === 'function') {
         checkAlertasADM(window.processosCache);
      }

      if (typeof window.renderProcessos === 'function') {
         window.renderProcessos();
      }

      // Sincronização direta de ANALISTA com a planilha Google Oficial
      sincronizarAnalistasDaPlanilha();
    }
  } catch (err) {
    console.error('Erro ao carregar do backend:', err);
  }
}

// Carrega a coluna ANALISTA diretamente da planilha oficial Google Sheets (aba todos - gid 168431103)
async function sincronizarAnalistasDaPlanilha() {
  const SHEET_ID = '1m5ft9l56LbdkBuIJp44H1YWKSevuZsP2ucIG7RQxz2E';
  const GID = '168431103';
  try {
    const url = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:json&gid=${GID}&nocache=${Date.now()}`;
    const res = await fetch(url);
    if (!res.ok) return;
    const txt = await res.text();
    const jsonStr = txt.replace(/^\/\*O_o\*\/\s*google\.visualization\.Query\.setResponse\(/, '').replace(/\);?\s*$/, '');
    const data = JSON.parse(jsonStr);
    if (!data.table || !data.table.cols || !data.table.rows) return;

    let idxAnalista = -1;
    let idxEscala = -1;
    let idxProcesso = -1;
    data.table.cols.forEach((col, idx) => {
      const lbl = String(col.label || '').toUpperCase().trim();
      if (lbl === 'ANALISTA') idxAnalista = idx;
      if (lbl === 'ESCALA' || lbl === 'ESCOLA') idxEscala = idx;
      if (lbl === 'PROCESSOS' || lbl === 'PROCESSO' || lbl === 'Nº PROCESSO') idxProcesso = idx;
    });

    if (idxAnalista === -1) return;

    let houveAtualizacao = false;
    data.table.rows.forEach((r, rowIdx) => {
      const valAnalista = (idxAnalista !== -1 && r.c && r.c[idxAnalista] && r.c[idxAnalista].v) ? String(r.c[idxAnalista].v).trim() : '';
      const valEscala = (idxEscala !== -1 && r.c && r.c[idxEscala] && r.c[idxEscala].v !== undefined) ? String(r.c[idxEscala].v).trim() : '';
      const valProc = (idxProcesso !== -1 && r.c && r.c[idxProcesso] && r.c[idxProcesso].v) ? String(r.c[idxProcesso].v).trim() : '';
      const rowNum = rowIdx + 2;

      if (window.processosCache && window.processosCache.length > 0) {
        const proc = window.processosCache.find(p => (valProc && p.numero === valProc) || p._rowNumber === rowNum);
        if (proc) {
          if (valAnalista && proc.analista !== valAnalista) {
            proc.analista = valAnalista;
            houveAtualizacao = true;
          }
          if (valEscala !== '' && proc.escala !== valEscala) {
            proc.escala = valEscala;
            houveAtualizacao = true;
          }
        }
      }
    });

    if (houveAtualizacao) {
      if (typeof window.popularFiltrosProcessos === 'function') window.popularFiltrosProcessos();
      if (typeof window.renderProcessos === 'function') window.renderProcessos();
    }
  } catch (err) {
    console.warn('sincronizarAnalistasDaPlanilha:', err);
  }
}
window.sincronizarAnalistasDaPlanilha = sincronizarAnalistasDaPlanilha;

function carregarProcessos() {
  return window.processosCache || [];
}

function salvarProcessos(lista) {
  window.processosCache = lista;
}

async function adicionarProcesso(dados) {
  const payload = mapToSheet(dados);
  
  // Update locally for instant feedback
  const tempId = 'temp-' + Date.now();
  const novo = { ...dados, _tabName: 'todos', id: tempId, createdAt: new Date().toISOString() };
  window.processosCache.push(novo);
  
  try {
    const res = await fetch(API_BASE + '/api/registros', {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ 
        ...dados, 
        tabName: 'todos',
        cnpj: dados.cnpj || '',
        CNPJ: dados.cnpj || '',
        analista: dados.analista || '',
        ANALISTA: dados.analista || '',
        escala: dados.escala !== undefined ? String(dados.escala).trim() : '',
        ESCALA: dados.escala !== undefined ? String(dados.escala).trim() : '',
        inadimplente: (dados.inadimplente === '1' || dados.inadimplente === 1 || dados.inadimplente === true || dados.CONTAS === '1') ? '1' : '0',
        CONTAS: (dados.inadimplente === '1' || dados.inadimplente === 1 || dados.inadimplente === true || dados.CONTAS === '1') ? '1' : '0',
        DIGITO: dados.digito || dados.DIGITO || '', 
        'DÍGITO': dados.digito || dados.DIGITO || '' 
      })
    });
    if (res.ok) {
      const respData = await res.json();
      if (respData && respData.id) {
        novo.id = respData.id;
        novo._rowNumber = respData._rowNumber;
        novo._tabName = respData._tabName || 'todos';
        novo.seqId = respData._rowNumber ? (respData._rowNumber - 1) : (window.processosCache.length);
      }
      if (typeof window.renderProcessos === 'function') {
        window.renderProcessos();
      }
    }
  } catch(err) {
    console.error(err);
  }
  return novo;
}

async function atualizarProcesso(id, dados) {
  // Backup do estado anterior para reverter caso o envio à planilha falhe
  const idx = window.processosCache.findIndex(p => p.id === id);
  const backupAnterior = idx !== -1 ? { ...window.processosCache[idx] } : null;

  // Mescla dados parciais com o registro completo em cache para nunca zerar campos não enviados (ex: CNPJ, CONTAS, analista, escala)
  const dadosCompletos = backupAnterior ? { ...backupAnterior, ...dados } : { ...dados };

  // Determina o status de inadimplência priorizando o valor explicitamente enviado; caso contrário preserva o anterior
  const rawInad = (dados.inadimplente !== undefined) ? dados.inadimplente
    : (dados.CONTAS !== undefined) ? dados.CONTAS
    : (dados.INADIMPLENTE !== undefined) ? dados.INADIMPLENTE
    : (backupAnterior ? (backupAnterior.inadimplente !== undefined ? backupAnterior.inadimplente : (backupAnterior.CONTAS !== undefined ? backupAnterior.CONTAS : '0')) : '0');
  const inadStr = (rawInad === '1' || rawInad === 1 || rawInad === true || String(rawInad).trim() === '1') ? '1' : '0';

  dadosCompletos.inadimplente = inadStr;
  dadosCompletos.CONTAS = inadStr;
  dadosCompletos.INADIMPLENTE = inadStr;

  const payload = mapToSheet(dadosCompletos);

  // Atualização otimista na memória para feedback instantâneo
  if (idx !== -1) {
    const cacheObj = { ...dadosCompletos };
    delete cacheObj._limparExecutivo;
    window.processosCache[idx] = cacheObj;
  }

  try {
    const res = await fetch(API_BASE + `/api/registros/${id}`, {
      method: 'PUT',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        ...dadosCompletos,
        executivo: dadosCompletos.executivo !== undefined ? String(dadosCompletos.executivo).trim() : '',
        EXECUTIVO: dadosCompletos.executivo !== undefined ? String(dadosCompletos.executivo).trim() : '',
        _limparExecutivo: Boolean(dados._limparExecutivo),
        cnpj: dadosCompletos.cnpj || '',
        CNPJ: dadosCompletos.cnpj || '',
        analista: dadosCompletos.analista || '',
        ANALISTA: dadosCompletos.analista || '',
        escala: dadosCompletos.escala !== undefined ? String(dadosCompletos.escala).trim() : '',
        ESCALA: dadosCompletos.escala !== undefined ? String(dadosCompletos.escala).trim() : '',
        inadimplente: inadStr,
        CONTAS: inadStr,
        INADIMPLENTE: inadStr,
        DIGITO: dadosCompletos.digito || dadosCompletos.DIGITO || '',
        'DÍGITO': dadosCompletos.digito || dadosCompletos.DIGITO || ''
      })
    });
    if (!res.ok) {
      // Reverte estado na memória para não desincronizar com a planilha
      if (idx !== -1 && backupAnterior) window.processosCache[idx] = backupAnterior;
      if (typeof window.renderProcessos === 'function') window.renderProcessos();
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson.erro || ('HTTP ' + res.status));
    }
    const respData = await res.json();
    if (respData && respData.id && idx !== -1) {
      window.processosCache[idx].id = respData.id;
      window.processosCache[idx]._rowNumber = respData._rowNumber;
    }
    if (typeof window.renderProcessos === 'function') {
      window.renderProcessos();
    }
    return { sucesso: true, ...respData };
  } catch(err) {
    // Reverte em caso de falha de conexão/timeout
    if (idx !== -1 && backupAnterior) window.processosCache[idx] = backupAnterior;
    if (typeof window.renderProcessos === 'function') window.renderProcessos();
    console.error('[atualizarProcesso] Erro:', err);
    throw err;
  }
}

async function excluirProcesso(id) {
  window.processosCache = (window.processosCache || []).filter(p => String(p.id) !== String(id));
  if (String(id).startsWith('temp-')) return { sucesso: true };
  try {
    const res = await fetch(API_BASE + `/api/registros/${id}`, {
      method: 'DELETE',
      headers: getHeaders()
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.erro || `HTTP ${res.status} ao excluir da planilha`);
    }
    return await res.json().catch(() => ({ sucesso: true }));
  } catch(err) {
    console.error('Falha ao excluir processo no backend:', err);
    throw err;
  }
}

function buscarProcessoPorId(id) {
  return carregarProcessos().find(p => p.id === id) || null;
}

// ----- IMPORTAÇÃO EXCEL -----
async function importarExcel(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result);
        const wb = XLSX.read(data, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });

        if (rows.length < 2) { resolve([]); return; }

        const defaultHeaders = [
          "Município",
          "Processo",
          "Interessado",
          "Objeto",
          "Valor Of.",
          "Valor/Planilha",
          "Diferença",
          "Status",
          "Localização",
          "Observação",
          "Data",
          "Anotação",
          "contatos",
          "Apontamento",
          "ALERTA",
          "ULTIMA EDICAO LOGIN",
          "DATA/HORA EDIÇÃO",
          "marca",
          "CATEGORIA",
          "TIPO",
          "EXECUTIVO"
        ];

        // Mapear colunas pelo cabeçalho
        const headers = rows[0].map((h, colIndex) => {
          const val = String(h || '').trim();
          return val ? val : (defaultHeaders[colIndex] || `Coluna_${colIndex}`);
        });
        const getIdx = (nome) => headers.findIndex(h => h.toLowerCase().includes(nome.toLowerCase()));

        const idxMunicipio   = getIdx('munic');
        const idxProcesso    = getIdx('process');
        const idxInteressado = getIdx('interess');
        const idxObjeto      = getIdx('objeto');
        const idxValorOf     = getIdx('valor of');
        const idxValorPlan   = getIdx('valor/plan');
        const idxDiferenca   = getIdx('difer');
        const idxStatus      = getIdx('status');
        const idxLocalizacao = getIdx('localiz');
        const idxObs        = getIdx('obs');
        const idxData        = getIdx('data');
        const idxAnotacao    = getIdx('anota');
        const idxPrefixo     = getIdx('prefix');
        const idxExecutivo   = getIdx('executiv');

        const existentes = carregarProcessos();
        const numerosExistentes = new Set(existentes.map(p => p.numero).filter(Boolean));

        const novos = [];
        const duplicados = [];

        for (let r = 1; r < rows.length; r++) {
          const row = rows[r];
          if (row.every(c => c === '' || c === null || c === undefined)) continue;

          const numero = idxProcesso >= 0 ? String(row[idxProcesso] || '').trim() : '';

          // Converter data serial do Excel
          let data = '';
          if (idxData >= 0 && row[idxData]) {
            const serial = Number(row[idxData]);
            if (!isNaN(serial) && serial > 40000) {
              const d = XLSX.SSF.parse_date_code(serial);
              data = `${d.y}-${String(d.m).padStart(2,'0')}-${String(d.d).padStart(2,'0')}`;
            } else if (typeof row[idxData] === 'string' && row[idxData].includes('/')) {
              // Tentar parsear DD/MM/YYYY
              const parts = row[idxData].split('/');
              if (parts.length === 3) {
                data = `${parts[2]}-${parts[1].padStart(2,'0')}-${parts[0].padStart(2,'0')}`;
              }
            }
          }

          const processo = {
            id:          gerarId(),
            prefixo:     idxPrefixo >= 0 ? String(row[idxPrefixo] || '').trim().toUpperCase() : '',
            municipio:   idxMunicipio   >= 0 ? normalizarMunicipioRO(String(row[idxMunicipio]   || '').trim()) : '',
            numero:      numero,
            interessado: idxInteressado >= 0 ? String(row[idxInteressado] || '').trim() : '',
            objeto:      idxObjeto      >= 0 ? String(row[idxObjeto]      || '').trim() : '',
            executivo:   idxExecutivo   >= 0 ? String(row[idxExecutivo]   || '').trim() : '',
            valorOf:     idxValorOf     >= 0 ? Number(row[idxValorOf])   || 0 : 0,
            valorPlan:   idxValorPlan   >= 0 ? Number(row[idxValorPlan]) || 0 : 0,
            diferenca:   idxDiferenca   >= 0 ? Number(row[idxDiferenca]) || 0 : 0,
            status:      idxStatus      >= 0 ? String(row[idxStatus]      || '').trim() : '',
            localizacao: idxLocalizacao >= 0 ? String(row[idxLocalizacao] || '').trim() : '',
            obs:         idxObs         >= 0 ? String(row[idxObs]         || '').trim() : '',
            data:        data,
            anotacao:    idxAnotacao    >= 0 ? String(row[idxAnotacao]    || '').trim() : '',
            createdAt:   new Date().toISOString(),
            updatedAt:   new Date().toISOString(),
          };

          if (numero && numerosExistentes.has(numero)) {
            duplicados.push(numero);
          } else {
            novos.push(processo);
            if (numero) numerosExistentes.add(numero);
          }
        }

        // Salvar novos no banco
        const listaAtual = carregarProcessos();
        salvarProcessos([...listaAtual, ...novos]);

        resolve({ novos: novos.length, duplicados: duplicados.length, total: rows.length - 1 });
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = reject;
    reader.readAsArrayBuffer(file);
  });
}

// ----- IMPORTAÇÃO GOOGLE SHEETS -----
async function importarGoogleSheets(url) {
  const match = url.match(/\/d\/([a-zA-Z0-9-_]+)/);
  if (!match) throw new Error('URL da planilha inválida. Use o link completo do Google Sheets.');
  
  const id = match[1];
  const exportUrl = `https://docs.google.com/spreadsheets/d/${id}/export?format=xlsx`;
  const proxyUrl = `https://corsproxy.io/?` + encodeURIComponent(exportUrl);

  const response = await fetch(proxyUrl);
  if (!response.ok) {
     throw new Error(`Acesso negado ou erro ao baixar (Status: ${response.status}). Certifique-se de que a planilha está configurada como "Qualquer pessoa com o link pode ver".`);
  }
  
  const arrayBuffer = await response.arrayBuffer();
  const file = new File([arrayBuffer], "google_sheet.xlsx", { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  return importarExcel(file);
}

// ----- EXPORTAÇÃO EXCEL -----
function exportarExcel(filtrados) {
  const isAdmin = typeof window.isUsuarioAdmin === 'function' && window.isUsuarioAdmin();
  const data = filtrados.map(p => {
    const item = {
      'Prefixo':         p.prefixo      || '',
      'Categoria':       p.categoria    || '',
      'Tipo':            p.tipo         || '',
      'Município':       p.municipio,
      'Processo':        p.numero,
      'Interessado':     p.interessado,
      'Objeto':          p.objeto,
      'Valor Oficial':   p.valorOf,
      'Valor Planilha':  p.valorPlan,
      'Diferença':       p.diferenca,
      'Status':          p.status,
      'Localização':     p.localizacao,
      'Observações':     p.obs,
      'Data':            p.data,
    };
    if (isAdmin) {
      item['Executivo'] = p.executivo || '';
      item['Agrupamento'] = p.agrupamento || '';
      item['Dígito'] = p.digito || p.DIGITO || '';
      item['Anotação'] = p.anotacao || '';
    }
    return item;
  });

  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Processos');
  XLSX.writeFile(wb, `seduc_processos_${new Date().toISOString().slice(0,10)}.xlsx`);
}

// ----- UTILITÁRIOS -----
function formatCurrency(val) {
  if (!val || isNaN(val)) return 'R$ 0,00';
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val);
}

function formatDate(str) {
  if (!str) return '-';
  const d = new Date(str + 'T00:00:00');
  if (isNaN(d)) return str;
  return d.toLocaleDateString('pt-BR');
}

function normalizar(str) {
  return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function getStatusBadgeClass(status) {
  const s = String(status || '').toUpperCase().replace(/[^A-Z]/g, '');
  const map = {
    'AUTORIZADO':     'AUTORIZADO',
    'PAGO':           'PAGO',
    'PENDENTE':       'PENDENTE',
    'CONCLUIDO':      'CONCLUIDO',
    'CANCELADO':      'CANCELADO',
    'ENCERRADO':      'ENCERRADO',
    'NOTIFICADO':     'NOTIFICADO',
    'NOTIFICAR':      'NOTIFICAR',
    'PRIORIDADE':     'PRIORIDADE',
    'REABERTO':       'REABERTO',
    'DUPLICADO':      'DUPLICADO',
  };
  return 'badge-' + (map[s] || 'DEFAULT');
}





// Função global para recarregar todos os dados do sistema
window.recarregarDadosGlobais = async function() {
  const btns = document.querySelectorAll('button[onclick*="recarregarDadosGlobais"]');
  btns.forEach(b => {
    b.disabled = true;
    b.dataset.origHtml = b.innerHTML;
    b.innerHTML = '🔄 Recarregando...';
  });

  try {
    if (typeof inicializarDados === 'function') await inicializarDados();
    if (typeof carregarAcessos === 'function') await carregarAcessos();
    if (typeof carregarPainelSistemaInfo === 'function') await carregarPainelSistemaInfo();
    if (typeof recarregarEscolas === 'function') recarregarEscolas();
    if (typeof carregarOrcamentoData === 'function') carregarOrcamentoData();
    if (typeof carregarDiariasData === 'function') carregarDiariasData();
    if (typeof window.renderProcessos === 'function') window.renderProcessos();
    if (typeof window.popularFiltrosProcessos === 'function') window.popularFiltrosProcessos();
    if (typeof toast === 'function') toast('Dados atualizados com sucesso!', 'success');
  } catch(e) {
    console.error('Erro ao recarregar dados globais:', e);
    if (typeof toast === 'function') toast('Erro ao sincronizar dados.', 'error');
  } finally {
    btns.forEach(b => {
      b.disabled = false;
      b.innerHTML = b.dataset.origHtml || '🔄 Recarregar';
    });
  }
};
